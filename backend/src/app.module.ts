import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ReservationsModule } from './reservations/reservations.module';
import { BlockedSchedulesModule } from './blocked-schedules/blocked-schedules.module';
import { AvailabilityModule } from './availability/availability.module';
import { FeedbackModule } from './feedback/feedback.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, AuthModule, UsersModule, ReservationsModule, BlockedSchedulesModule, AvailabilityModule, FeedbackModule],
})
export class AppModule {}
