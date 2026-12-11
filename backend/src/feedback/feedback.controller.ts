import { Body, Controller, Get, Post, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { FeedbackService } from './feedback.service';

@ApiTags('Feedback')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Post() create(@Body() dto: CreateFeedbackDto, @Req() req: any) {
    return this.service.create(dto, req.user);
  }

  @Get('mine') mine(@Req() req: any) { return this.service.mine(req.user); }

  @Get() @UseGuards(RolesGuard) @Roles('admin') list() { return this.service.list(); }
}
