import { BadRequestException, Injectable } from '@nestjs/common';
import { AvailabilityStatus, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { parseDate, validateTimes, overlaps, formatDateOnly } from '../common/time';

const ACTIVE_RESERVATION_STATUSES = [ReservationStatus.PENDING, ReservationStatus.APPROVED];

@Injectable()
export class AvailabilityService {
  constructor(private prisma: PrismaService) {}

  async calendar(from: string, to: string) {
    const start = parseDate(from);
    const end = parseDate(to);
    if (end < start) throw new BadRequestException('to must be on or after from.');

    const [entries, reservations, blocks] = await Promise.all([
      this.prisma.availability.findMany({
        where: { availability_date: { gte: start, lte: end } },
        orderBy: [{ availability_date: 'asc' }, { start_time: 'asc' }],
      }),
      this.prisma.reservation.findMany({
        where: { status: ReservationStatus.APPROVED, reservation_date: { gte: start, lte: end } },
        select: { reservation_id: true, event_name: true, user: { select: { first_name: true, last_name: true } } },
      }),
      this.prisma.blockedSchedule.findMany({
        where: { block_date: { gte: start, lte: end } },
        select: { blocked_id: true, purpose: true },
      }),
    ]);

    return entries.map((entry) => ({
      ...entry,
      availability_date: formatDateOnly(entry.availability_date),
      reservation: reservations.find((item) => item.reservation_id === entry.reservation_id) || null,
      blocked: blocks.find((item) => item.blocked_id === entry.blocked_id) || null,
    }));
  }

  // Used by the user calendar and booking form. Pending requests are included,
  // because a submitted request temporarily occupies its requested time slot.
  async occupied(from: string, to: string) {
    const start = parseDate(from);
    const end = parseDate(to);
    if (end < start) throw new BadRequestException('to must be on or after from.');

    const [reservations, blockedSchedules, blockedAvailability] = await Promise.all([
      this.prisma.reservation.findMany({
        where: {
          reservation_date: { gte: start, lte: end },
          status: { in: ACTIVE_RESERVATION_STATUSES },
        },
        select: {
          reservation_id: true,
          reservation_date: true,
          start_time: true,
          end_time: true,
          status: true,
        },
        orderBy: [{ reservation_date: 'asc' }, { start_time: 'asc' }],
      }),
      this.prisma.blockedSchedule.findMany({
        where: { block_date: { gte: start, lte: end } },
        select: { blocked_id: true, block_date: true, start_time: true, end_time: true, purpose: true },
        orderBy: [{ block_date: 'asc' }, { start_time: 'asc' }],
      }),
      this.prisma.availability.findMany({
        where: {
          availability_date: { gte: start, lte: end },
          status: AvailabilityStatus.BLOCKED,
        },
        select: { availability_id: true, availability_date: true, start_time: true, end_time: true },
      }),
    ]);

    const blocks = [
      ...blockedSchedules.map((item) => ({
        id: item.blocked_id,
        date: formatDateOnly(item.block_date),
        start_time: item.start_time,
        end_time: item.end_time,
        purpose: item.purpose,
      })),
      ...blockedAvailability.map((item) => ({
        id: `availability-${item.availability_id}`,
        date: formatDateOnly(item.availability_date),
        start_time: item.start_time,
        end_time: item.end_time,
        purpose: 'Blocked by administrator',
      })),
    ];

    return {
      reservations: reservations.map((item) => ({
        ...item,
        date: formatDateOnly(item.reservation_date),
        reservation_date: formatDateOnly(item.reservation_date),
      })),
      blocks,
    };
  }

  async check(dateText: string, startText: string, endText: string) {
    const date = parseDate(dateText);
    const times = validateTimes(startText, endText);
    const [reservations, blockedSchedules, blockedAvailability] = await Promise.all([
      this.prisma.reservation.findMany({
        where: { reservation_date: date, status: { in: ACTIVE_RESERVATION_STATUSES } },
        select: { reservation_id: true, start_time: true, end_time: true, status: true },
      }),
      this.prisma.blockedSchedule.findMany({
        where: { block_date: date },
        select: { blocked_id: true, purpose: true, start_time: true, end_time: true },
      }),
      this.prisma.availability.findMany({
        where: { availability_date: date, status: AvailabilityStatus.BLOCKED },
        select: { availability_id: true, start_time: true, end_time: true },
      }),
    ]);

    const reservationConflicts = reservations
      .filter((item) => overlaps(times.start, times.end, item.start_time, item.end_time))
      .map((item) => ({ type: 'reservation', ...item }));
    const blockConflicts = [
      ...blockedSchedules
        .filter((item) => overlaps(times.start, times.end, item.start_time, item.end_time))
        .map((item) => ({ type: 'blocked', ...item })),
      ...blockedAvailability
        .filter((item) => overlaps(times.start, times.end, item.start_time, item.end_time))
        .map((item) => ({ type: 'blocked', ...item })),
    ];
    const conflicts = [...reservationConflicts, ...blockConflicts];
    return { available: conflicts.length === 0, conflicts };
  }
}
