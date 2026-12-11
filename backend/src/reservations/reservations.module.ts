import { Module } from '@nestjs/common';
import { RolesGuard } from '../common/roles.guard';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
@Module({ controllers: [ReservationsController], providers: [RolesGuard, ReservationsService] })
export class ReservationsModule {}
