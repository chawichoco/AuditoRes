import { Module } from '@nestjs/common';
import { RolesGuard } from '../common/roles.guard';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
@Module({ controllers: [UsersController], providers: [RolesGuard, UsersService] })
export class UsersModule {}
