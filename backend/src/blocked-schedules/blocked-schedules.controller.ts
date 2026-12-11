import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { BlockedSchedulesService } from './blocked-schedules.service';
import { CreateBlockDto } from './dto/create-block.dto';
import { UpdateBlockDto } from './dto/update-block.dto';

@ApiTags('Blocked schedules') @ApiBearerAuth() @UseGuards(AuthGuard('jwt'))
@Controller('blocked-schedules')
export class BlockedSchedulesController {
  constructor(private service: BlockedSchedulesService) {}
  @Get() list() { return this.service.list(); }
  @Post() @UseGuards(RolesGuard) @Roles('admin') create(@Body() dto: CreateBlockDto) { return this.service.create(dto); }
  @Patch(':id') @UseGuards(RolesGuard) @Roles('admin') update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBlockDto) { return this.service.update(id, dto); }
  @Delete(':id') @UseGuards(RolesGuard) @Roles('admin') remove(@Param('id', ParseIntPipe) id: number) { return this.service.remove(id); }
}
