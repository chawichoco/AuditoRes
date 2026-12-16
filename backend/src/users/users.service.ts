import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import { UpdateUserDto } from './dto/update-user.dto';

const select = { user_id: true, first_name: true, last_name: true, email: true, is_active: true, account_status: true, cancellation_warnings: true, booking_ban_until: true, created_at: true, role: { select: { role_id: true, role_name: true } } };
@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}
  list() { return this.prisma.user.findMany({ select, orderBy: { created_at: 'desc' } }); }
  roles() { return this.prisma.role.findMany({ select: { role_id: true, role_name: true, description: true } }); }
  async get(id: number) {
    const user = await this.prisma.user.findUnique({ where: { user_id: id }, select });
    if (!user) throw new NotFoundException('User not found.');
    return user;
  }
  async update(id: number, dto: UpdateUserDto) {
    await this.get(id);
    if (dto.role_id && !(await this.prisma.role.findUnique({ where: { role_id: dto.role_id } }))) throw new NotFoundException('Role not found.');
    const data: any = { ...dto };
    if (dto.account_status) data.is_active = dto.account_status === 'APPROVED';
    return this.prisma.user.update({ where: { user_id: id }, data, select });
  }
}
