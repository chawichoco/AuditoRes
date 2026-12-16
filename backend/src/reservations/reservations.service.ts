import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AvailabilityStatus, Prisma, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { parseFutureDate, validateTimes, overlaps, formatDateOnly } from '../common/time';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';

const include = {
  user: {
    select: {
      user_id: true,
      first_name: true,
      last_name: true,
      email: true,
      cancellation_warnings: true,
      booking_ban_until: true,
    },
  },
  reviewer: { select: { user_id: true, first_name: true, last_name: true } },
};

const ACTIVE_STATUSES = [ReservationStatus.PENDING, ReservationStatus.APPROVED];
const CANCEL_WINDOW_MS = 60 * 60 * 1000;
const BAN_LENGTH_MONTHS = 5;

function addCalendarMonths(date: Date, months: number) {
  const result = new Date(date);
  const originalDay = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(originalDay, lastDay));
  return result;
}

@Injectable()
export class ReservationsService {
  constructor(private prisma: PrismaService) {}

  private output<T extends any>(value: T): T {
    if (Array.isArray(value)) return value.map((item) => this.output(item)) as T;
    if (value && typeof value === 'object' && 'reservation_date' in (value as any)) {
      return {
        ...(value as any),
        reservation_date: formatDateOnly((value as any).reservation_date),
      } as T;
    }
    return value;
  }

  private async owned(id: number, actor: any) {
    const reservation = await this.prisma.reservation.findUnique({ where: { reservation_id: id }, include });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    if (actor.role !== 'admin' && reservation.user_id !== actor.user_id) {
      throw new ForbiddenException('You may only access your own reservation.');
    }
    return reservation;
  }

  private async assertNoBookingConflict(tx: Prisma.TransactionClient, date: Date, start: string, end: string, excludeId?: number) {
    const [reservations, blocks, blockedAvailability] = await Promise.all([
      tx.reservation.findMany({
        where: {
          reservation_date: date,
          status: { in: ACTIVE_STATUSES },
          ...(excludeId ? { reservation_id: { not: excludeId } } : {}),
        },
        select: { reservation_id: true, event_name: true, start_time: true, end_time: true },
      }),
      tx.blockedSchedule.findMany({
        where: { block_date: date },
        select: { purpose: true, start_time: true, end_time: true },
      }),
      tx.availability.findMany({
        where: { availability_date: date, status: AvailabilityStatus.BLOCKED },
        select: { start_time: true, end_time: true },
      }),
    ]);

    const conflict = reservations.find((item) => overlaps(start, end, item.start_time, item.end_time));
    if (conflict) {
      throw new ConflictException(`This time overlaps an existing ${conflict.event_name ? 'reservation' : 'booking request'}. Please choose another time.`);
    }
    const blocked = blocks.some((item) => overlaps(start, end, item.start_time, item.end_time));
    const blockedSlot = blockedAvailability.some((item) => overlaps(start, end, item.start_time, item.end_time));
    if (blocked || blockedSlot) throw new ConflictException('This time slot is blocked by the administrator. Please choose another time.');
  }

  async create(dto: CreateReservationDto, actor: any) {
    const date = parseFutureDate(dto.reservation_date);
    const times = validateTimes(dto.start_time, dto.end_time);
    const organization = dto.requester_role === 'Organization' ? dto.organization?.trim() : null;
    if (dto.requester_role === 'Organization' && !organization) {
      throw new BadRequestException('Organization name is required.');
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const account = await tx.user.findUnique({
          where: { user_id: actor.user_id },
          select: { booking_ban_until: true },
        });
        if (!account) throw new NotFoundException('User account not found.');
        if (account.booking_ban_until && account.booking_ban_until > new Date()) {
          throw new ForbiddenException(`Your account is restricted from making reservations until ${account.booking_ban_until.toLocaleDateString()}.`);
        }

        await this.assertNoBookingConflict(tx, date, times.start, times.end);
        return tx.reservation.create({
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
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return this.output(result);
    } catch (error: any) {
      if (error instanceof ConflictException || error instanceof ForbiddenException || error instanceof BadRequestException || error instanceof NotFoundException) throw error;
      if (error?.code === 'P2034' || error?.code === 'P2002') {
        throw new ConflictException('Availability changed while you were submitting. Refresh the calendar and choose another time.');
      }
      throw error;
    }
  }

  async mine(actor: any) {
    return this.output(await this.prisma.reservation.findMany({
      where: { user_id: actor.user_id },
      include,
      orderBy: [{ reservation_date: 'desc' }, { created_at: 'desc' }],
    }));
  }

  async list(status?: string) {
    const where: any = {};
    if (status) {
      const normalized = status.toUpperCase();
      if (!Object.values(ReservationStatus).includes(normalized as ReservationStatus)) {
        throw new BadRequestException('Invalid reservation status.');
      }
      where.status = normalized;
    }
    return this.output(await this.prisma.reservation.findMany({
      where,
      include,
      orderBy: [{ reservation_date: 'asc' }, { start_time: 'asc' }],
    }));
  }

  async get(id: number, actor: any) {
    return this.output(await this.owned(id, actor));
  }

  async update(id: number, dto: UpdateReservationDto, actor: any) {
    const existing = await this.owned(id, actor);
    if (existing.status !== ReservationStatus.PENDING) throw new BadRequestException('Only pending reservations can be edited.');
    const date = dto.reservation_date ? parseFutureDate(dto.reservation_date) : existing.reservation_date;
    const times = validateTimes(dto.start_time || existing.start_time, dto.end_time || existing.end_time);
    return this.prisma.$transaction(async (tx) => {
      await this.assertNoBookingConflict(tx, date, times.start, times.end, id);
      return this.output(await tx.reservation.update({
        where: { reservation_id: id },
        data: { ...dto, reservation_date: date, start_time: times.start, end_time: times.end },
        include,
      }));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async approve(id: number, actor: any) {
    const reservation = await this.prisma.reservation.findUnique({ where: { reservation_id: id } });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    if (reservation.status !== ReservationStatus.PENDING) throw new BadRequestException('Only pending reservations can be approved.');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const approved = await tx.reservation.findMany({
          where: { reservation_date: reservation.reservation_date, status: ReservationStatus.APPROVED, reservation_id: { not: id } },
          select: { start_time: true, end_time: true },
        });
        const blocks = await tx.blockedSchedule.findMany({
          where: { block_date: reservation.reservation_date },
          select: { start_time: true, end_time: true },
        });
        if (approved.some((item) => overlaps(reservation.start_time, reservation.end_time, item.start_time, item.end_time)) ||
            blocks.some((item) => overlaps(reservation.start_time, reservation.end_time, item.start_time, item.end_time))) {
          throw new ConflictException('The auditorium is already reserved or blocked during part of that time.');
        }
        await tx.availability.create({
          data: {
            reservation_id: id,
            availability_date: reservation.reservation_date,
            start_time: reservation.start_time,
            end_time: reservation.end_time,
            status: AvailabilityStatus.RESERVED,
          },
        });
        return this.output(await tx.reservation.update({
          where: { reservation_id: id },
          data: { status: ReservationStatus.APPROVED, reviewed_by: actor.user_id, rejection_reason: null },
          include,
        }));
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error: any) {
      if (error instanceof ConflictException) throw error;
      if (error?.code === 'P2002' || error?.code === 'P2034') {
        throw new ConflictException('The auditorium availability changed. Refresh and try again.');
      }
      throw error;
    }
  }

  async reject(id: number, reason: string | undefined, actor: any) {
    const reservation = await this.prisma.reservation.findUnique({ where: { reservation_id: id } });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    if (reservation.status !== ReservationStatus.PENDING) throw new BadRequestException('Only pending reservations can be rejected.');
    return this.output(await this.prisma.reservation.update({
      where: { reservation_id: id },
      data: { status: ReservationStatus.REJECTED, reviewed_by: actor.user_id, rejection_reason: reason?.trim() || null },
      include,
    }));
  }

  async cancel(id: number, reason: string, actor: any) {
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) throw new BadRequestException('Please provide a cancellation reason (at least 3 characters).');

    return this.prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({ where: { reservation_id: id } });
      if (!reservation) throw new NotFoundException('Reservation not found.');
      const isAdmin = actor.role === 'admin';
      if (!isAdmin && reservation.user_id !== actor.user_id) {
        throw new ForbiddenException('You may only cancel your own reservation.');
      }
      
      if (
        reservation.status !== ReservationStatus.PENDING &&
        reservation.status !== ReservationStatus.APPROVED
      ) {
        throw new BadRequestException(
          'Only pending or approved reservations can be cancelled.',
        );
      }


      const now = new Date();
      if (!isAdmin && now.getTime() - reservation.created_at.getTime() > CANCEL_WINDOW_MS) {
        throw new ForbiddenException('The 60-minute cancellation window has ended. Please contact the administrator for assistance.');
      }

      await tx.availability.deleteMany({ where: { reservation_id: id } });
      const updatedReservation = await tx.reservation.update({
        where: { reservation_id: id },
        data: {
          status: ReservationStatus.CANCELLED,
          reviewed_by: isAdmin ? actor.user_id : undefined,
          cancellation_reason: cleanReason,
        },
        include,
      });

      if (!isAdmin) {
        const updatedUser = await tx.user.update({
          where: { user_id: reservation.user_id },
          data: { cancellation_warnings: { increment: 1 } },
          select: { cancellation_warnings: true, booking_ban_until: true },
        });

        const banStillActive = updatedUser.booking_ban_until && updatedUser.booking_ban_until > now;
        if (updatedUser.cancellation_warnings >= 2 && !banStillActive) {
          const banUntil = addCalendarMonths(now, BAN_LENGTH_MONTHS);
          await tx.user.update({
            where: { user_id: reservation.user_id },
            data: { booking_ban_until: banUntil },
          });
        }
      }

      const result = await tx.reservation.findUnique({ where: { reservation_id: id }, include });
      return this.output(result || updatedReservation);
    });
  }
}
