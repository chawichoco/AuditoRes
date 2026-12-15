import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReservationStatus, AvailabilityStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { parseFutureDate, parseDate, validateTimes, overlaps, formatDateOnly } from '../common/time';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';

const include = { user: { select: { user_id: true, first_name: true, last_name: true, email: true } }, reviewer: { select: { user_id: true, first_name: true, last_name: true } } };
@Injectable()
export class ReservationsService {
  constructor(private prisma: PrismaService) {}
  private output<T extends any>(value: T): T {
    if (Array.isArray(value)) return value.map(item => this.output(item)) as T;
    if (value && typeof value === 'object' && 'reservation_date' in (value as any)) {
      return { ...(value as any), reservation_date: formatDateOnly((value as any).reservation_date) } as T;
    }
    return value;
  }
  private async owned(id: number, actor: any) {
    const r = await this.prisma.reservation.findUnique({ where: { reservation_id: id }, include });
    if (!r) throw new NotFoundException('Reservation not found.');
    if (actor.role !== 'admin' && r.user_id !== actor.user_id) throw new ForbiddenException('You may only access your own reservation.');
    return r;
  }
  
  async create(dto: CreateReservationDto, actor: any) {
    const date = parseFutureDate(dto.reservation_date);
    const times = validateTimes(dto.start_time, dto.end_time);

    const organization =
      dto.requester_role === 'Organization'
        ? dto.organization?.trim()
        : null;

    if (
      dto.requester_role === 'Organization' &&
      !organization
    ) {
      throw new BadRequestException(
        'Organization name is required.',
      );
    }

    const result = await this.prisma.reservation.create({
      data: {
        user_id: actor.user_id,
        event_name: dto.event_name.trim(),
        reason: dto.reason?.trim(),
        requester_role: dto.requester_role,
        organization,
        reservation_date: date,
        start_time: times.start,
        end_time: times.end,
      },
      include,
    });

    return this.output(result);
  }

  async mine(actor: any) { return this.output(await this.prisma.reservation.findMany({ where: { user_id: actor.user_id }, include, orderBy: [{ reservation_date: 'desc' }, { created_at: 'desc' }] })); }
  async list(status?: string) {
    let where: any = {};
    if (status) {
      const normalized = status.toUpperCase();
      if (!Object.values(ReservationStatus).includes(normalized as ReservationStatus)) throw new BadRequestException('Invalid reservation status.');
      where.status = normalized;
    }
    return this.output(await this.prisma.reservation.findMany({ where, include, orderBy: [{ reservation_date: 'asc' }, { start_time: 'asc' }] }));
  }
  async get(id: number, actor: any) { return this.output(await this.owned(id, actor)); }
  async update(id: number, dto: UpdateReservationDto, actor: any) {
    const existing = await this.owned(id, actor);
    if (existing.status !== 'PENDING') throw new BadRequestException('Only pending reservations can be edited.');
    const date = dto.reservation_date ? parseFutureDate(dto.reservation_date) : existing.reservation_date;
    const times = validateTimes(dto.start_time || existing.start_time, dto.end_time || existing.end_time);
    return this.output(await this.prisma.reservation.update({ where: { reservation_id: id }, data: { ...dto, reservation_date: date, start_time: times.start, end_time: times.end }, include }));
  }
  async approve(id: number, actor: any) {
    const reservation = await this.prisma.reservation.findUnique({ where: { reservation_id: id } });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    if (reservation.status !== 'PENDING') throw new BadRequestException('Only pending reservations can be approved.');
    try {
      return await this.prisma.$transaction(async tx => {
        const conflicts = await tx.availability.findMany({ where: { availability_date: reservation.reservation_date } });
        if (conflicts.some(c => overlaps(reservation.start_time, reservation.end_time, c.start_time, c.end_time))) throw new ConflictException('The auditorium is already reserved during part of that time.');
        await tx.availability.create({ data: { reservation_id: id, availability_date: reservation.reservation_date, start_time: reservation.start_time, end_time: reservation.end_time, status: AvailabilityStatus.RESERVED } });
        return this.output(await tx.reservation.update({ where: { reservation_id: id }, data: { status: ReservationStatus.APPROVED, reviewed_by: actor.user_id, rejection_reason: null }, include }));
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (e: any) {
      if (e instanceof ConflictException) throw e;
      if (e.code === 'P2002' || e.code === 'P2034') throw new ConflictException('The auditorium availability changed. Refresh and try again.');
      throw e;
    }
  }
  async reject(id: number, reason: string | undefined, actor: any) {
    const r = await this.prisma.reservation.findUnique({ where: { reservation_id: id } });
    if (!r) throw new NotFoundException('Reservation not found.');
    if (r.status !== 'PENDING') throw new BadRequestException('Only pending reservations can be rejected.');
    return this.output(await this.prisma.reservation.update({ where: { reservation_id: id }, data: { status: 'REJECTED', reviewed_by: actor.user_id, rejection_reason: reason?.trim() || null }, include }));
  }
  async cancel(id: number, reason: string | undefined, actor: any) {
    const r = await this.owned(id, actor);
    if (!['PENDING', 'APPROVED'].includes(r.status)) throw new BadRequestException('Only pending or approved reservations can be cancelled.');
    return this.prisma.$transaction(async tx => {
      await tx.availability.deleteMany({ where: { reservation_id: id } });
      return this.output(await tx.reservation.update({ where: { reservation_id: id }, data: { status: 'CANCELLED', reviewed_by: actor.role === 'admin' ? actor.user_id : undefined, cancellation_reason: reason?.trim() || null }, include }));
    });
  }
}
