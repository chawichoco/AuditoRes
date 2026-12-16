import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { AvailabilityService } from './availability.service';

@ApiTags('Availability')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('availability')
export class AvailabilityController {
  constructor(private service: AvailabilityService) {}

  @Get('calendar')
  calendar(@Query('from') from: string, @Query('to') to: string) {
    return this.service.calendar(from, to);
  }

  @Get('occupied')
  occupied(@Query('from') from: string, @Query('to') to: string) {
    return this.service.occupied(from, to);
  }

  @Get('check')
  check(
    @Query('date') date: string,
    @Query('start_time') start: string,
    @Query('end_time') end: string,
  ) {
    return this.service.check(date, start, end);
  }
}
