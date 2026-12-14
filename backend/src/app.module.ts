import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ReservationsModule } from './reservations/reservations.module';
import { BlockedSchedulesModule } from './blocked-schedules/blocked-schedules.module';
import { AvailabilityModule } from './availability/availability.module';
import { FeedbackModule } from './feedback/feedback.module';
import { ThrottlerModule } from '@nestjs/throttler';


@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    // API Rate Limiting Configuration
    ThrottlerModule.forRoot([
      {
        ttl: 900000,
        limit: 100,
      },
    ]),

    PrismaModule,
    AuthModule,
    UsersModule,
    ReservationsModule,
    BlockedSchedulesModule,
    AvailabilityModule,
    FeedbackModule,
  ],
})
export class AppModule {}

