import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { CreateFeedbackDto } from './dto/create-feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateFeedbackDto, actor: any) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { reservation_id: dto.reservation_id },
      include: { feedback: true },
    });
    if (!reservation) throw new NotFoundException('Reservation not found.');
    if (reservation.user_id !== actor.user_id) throw new ForbiddenException('You can only submit feedback for your own reservation.');
    if (reservation.status !== 'APPROVED' && reservation.status !== 'COMPLETED') {
      throw new BadRequestException('Feedback is available only after an approved auditorium booking.');
    }
    const date = reservation.reservation_date.toISOString().slice(0, 10);
    const endTime = reservation.end_time.length === 5 ? `${reservation.end_time}:00` : reservation.end_time;
    const endAt = new Date(`${date}T${endTime}+08:00`);
    if (Date.now() < endAt.getTime()) throw new BadRequestException('You can submit feedback after your reservation has ended.');
    if (reservation.feedback) throw new ConflictException('Feedback has already been submitted for this reservation.');
    try {
      return await this.prisma.feedback.create({
        data: { reservation_id: dto.reservation_id, user_id: actor.user_id, rating: dto.rating, comment: dto.comment.trim() },
        include: { reservation: { select: { reservation_id: true, event_name: true, reservation_date: true } } },
      });
    } catch (error: any) {
      if (error.code === 'P2002') throw new ConflictException('Feedback has already been submitted for this reservation.');
      throw error;
    }
  }

  mine(actor: any) {
    return this.prisma.feedback.findMany({ where: { user_id: actor.user_id }, include: { reservation: { select: { reservation_id: true, event_name: true, reservation_date: true } } }, orderBy: { created_at: 'desc' } });
  }

  list() {
    return this.prisma.feedback.findMany({ include: { user: { select: { user_id: true, first_name: true, last_name: true, email: true } }, reservation: { select: { reservation_id: true, event_name: true, reservation_date: true, start_time: true, end_time: true } } }, orderBy: { created_at: 'desc' } });
  }
}
