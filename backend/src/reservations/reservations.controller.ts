import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { ReservationsService } from './reservations.service';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';
import { RejectReservationDto } from './dto/reject-reservation.dto';
import { CancelReservationDto } from './dto/cancel-reservation.dto';

@ApiTags('Reservations') @ApiBearerAuth() @UseGuards(AuthGuard('jwt'))
@Controller('reservations')
export class ReservationsController {
  constructor(private service: ReservationsService) {}
  @Post() create(@Body() dto: CreateReservationDto, @Req() req: any) { return this.service.create(dto, req.user); }
  @Get('mine') mine(@Req() req: any) { return this.service.mine(req.user); }
  @Get() @UseGuards(RolesGuard) @Roles('admin') list(@Query('status') status?: string) { return this.service.list(status); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.service.get(id, req.user); }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateReservationDto, @Req() req: any) { return this.service.update(id, dto, req.user); }
  @Patch(':id/approve') @UseGuards(RolesGuard) @Roles('admin') approve(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.service.approve(id, req.user); }
  @Patch(':id/reject') @UseGuards(RolesGuard) @Roles('admin') reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectReservationDto, @Req() req: any) { return this.service.reject(id, dto.rejection_reason, req.user); }
  @Patch(':id/cancel') cancel(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelReservationDto, @Req() req: any) { return this.service.cancel(id, dto.cancellation_reason, req.user); }
}
