import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { parseDate, validateTimes, overlaps } from '../common/time';

@Injectable()
export class AvailabilityService {
  constructor(private prisma: PrismaService) {}
  async calendar(from: string, to: string) {
    const start = parseDate(from); const end = parseDate(to);
    if (end < start) throw new BadRequestException('to must be on or after from.');
    const [entries, reservations, blocks] = await Promise.all([
      this.prisma.availability.findMany({ where: { availability_date: { gte: start, lte: end } }, orderBy: [{ availability_date: 'asc' }, { start_time: 'asc' }] }),
      this.prisma.reservation.findMany({ where: { status: 'APPROVED', reservation_date: { gte: start, lte: end } }, select: { reservation_id: true, event_name: true, user: { select: { first_name: true, last_name: true } } } }),
      this.prisma.blockedSchedule.findMany({ where: { block_date: { gte: start, lte: end } }, select: { blocked_id: true, purpose: true } }),
    ]);
    return entries.map(e => ({
      ...e,
      availability_date: e.availability_date.toISOString().slice(0, 10),
      reservation: reservations.find(r => r.reservation_id === e.reservation_id) || null,
      blocked: blocks.find(b => b.blocked_id === e.blocked_id) || null,
    }));
  }
  async check(dateText: string, startText: string, endText: string) {
    const date = parseDate(dateText); const t = validateTimes(startText, endText);
    const conflicts = await this.prisma.availability.findMany({ where: { availability_date: date } });
    const found = conflicts.filter(c => overlaps(t.start, t.end, c.start_time, c.end_time));
    return { available: found.length === 0, conflicts: found };
  }
}
