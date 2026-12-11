import { BadRequestException } from '@nestjs/common';

export function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('Date must use YYYY-MM-DD.');
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new BadRequestException('Invalid calendar date.');
  return d;
}
export function parseFutureDate(value: string): Date {
  const d = parseDate(value);
  const now = new Date();
  const phToday = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (value < phToday) throw new BadRequestException('Past dates are not allowed.');
  return d;
}
export function validateTimes(start: string, end: string) {
  const pattern = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
  if (!pattern.test(start) || !pattern.test(end)) throw new BadRequestException('Times must use HH:mm or HH:mm:ss.');
  const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  if (mins(end) <= mins(start)) throw new BadRequestException('end_time must be after start_time.');
  return { start: start.length === 5 ? `${start}:00` : start, end: end.length === 5 ? `${end}:00` : end };
}
export const overlaps = (startA: string, endA: string, startB: string, endB: string) => startA < endB && endA > startB;

export function formatDateOnly(value: Date): string { return value.toISOString().slice(0, 10); }
