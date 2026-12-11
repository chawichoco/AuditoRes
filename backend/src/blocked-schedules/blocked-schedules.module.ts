import { Module } from '@nestjs/common';
import { RolesGuard } from '../common/roles.guard';
import { BlockedSchedulesController } from './blocked-schedules.controller';
import { BlockedSchedulesService } from './blocked-schedules.service';
@Module({ controllers: [BlockedSchedulesController], providers: [RolesGuard, BlockedSchedulesService] })
export class BlockedSchedulesModule {}
