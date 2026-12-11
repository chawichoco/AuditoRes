import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, AvailabilityStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { parseFutureDate, parseDate, validateTimes, overlaps, formatDateOnly } from '../common/time';
import { CreateBlockDto } from './dto/create-block.dto';
import { UpdateBlockDto } from './dto/update-block.dto';

@Injectable()
export class BlockedSchedulesService {
  constructor(private prisma: PrismaService) {}
  private output<T extends any>(value: T): T {
    if (Array.isArray(value)) return value.map(item => this.output(item)) as T;
    if (value && typeof value === 'object' && 'block_date' in (value as any)) return { ...(value as any), block_date: formatDateOnly((value as any).block_date) } as T;
    return value;
  }
  async list() { return this.output(await this.prisma.blockedSchedule.findMany({ orderBy: [{ block_date: 'asc' }, { start_time: 'asc' }] })); }
  async create(dto: CreateBlockDto) {
    const date = parseFutureDate(dto.block_date); const t = validateTimes(dto.start_time, dto.end_time);
    try {
      return await this.prisma.$transaction(async tx => {
        const entries = await tx.availability.findMany({ where: { availability_date: date } });
        if (entries.some(x => overlaps(t.start, t.end, x.start_time, x.end_time))) throw new ConflictException('This time overlaps an approved reservation or another block.');
        const block = await tx.blockedSchedule.create({ data: { block_date: date, start_time: t.start, end_time: t.end, purpose: dto.purpose.trim() } });
        await tx.availability.create({ data: { blocked_id: block.blocked_id, availability_date: date, start_time: t.start, end_time: t.end, status: AvailabilityStatus.BLOCKED } });
        return this.output(block);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (e: any) {
      if (e instanceof ConflictException) throw e;
      if (e.code === 'P2002' || e.code === 'P2034') throw new ConflictException('Availability changed. Refresh and try again.');
      throw e;
    }
  }
  async update(id: number, dto: UpdateBlockDto) {
    const old = await this.prisma.blockedSchedule.findUnique({ where: { blocked_id: id } });
    if (!old) throw new NotFoundException('Blocked schedule not found.');
    const date = dto.block_date ? parseFutureDate(dto.block_date) : old.block_date;
    const t = validateTimes(dto.start_time || old.start_time, dto.end_time || old.end_time);
    try {
      return await this.prisma.$transaction(async tx => {
        const entries = await tx.availability.findMany({ where: { availability_date: date, NOT: { blocked_id: id } } });
        if (entries.some(x => overlaps(t.start, t.end, x.start_time, x.end_time))) throw new ConflictException('This time overlaps an approved reservation or another block.');
        await tx.availability.deleteMany({ where: { blocked_id: id } });
        const updated = await tx.blockedSchedule.update({ where: { blocked_id: id }, data: { block_date: date, start_time: t.start, end_time: t.end, purpose: dto.purpose?.trim() || old.purpose } });
        await tx.availability.create({ data: { blocked_id: id, availability_date: date, start_time: t.start, end_time: t.end, status: AvailabilityStatus.BLOCKED } });
        return this.output(updated);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (e: any) {
      if (e instanceof ConflictException) throw e;
      if (e.code === 'P2034') throw new ConflictException('Availability changed. Refresh and try again.');
      throw e;
    }
  }
  async remove(id: number) {
    if (!(await this.prisma.blockedSchedule.findUnique({ where: { blocked_id: id } }))) throw new NotFoundException('Blocked schedule not found.');
    await this.prisma.blockedSchedule.delete({ where: { blocked_id: id } });
    return { message: 'Blocked schedule removed.' };
  }
}
