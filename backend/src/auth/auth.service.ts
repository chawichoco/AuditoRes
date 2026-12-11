import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.module';
import { RegisterDto } from './dto/register.dto';

const safeUser = (u: any) => ({ user_id: u.user_id, first_name: u.first_name, last_name: u.last_name, email: u.email, is_active: u.is_active, account_status: u.account_status, created_at: u.created_at, role: { role_name: u.role.role_name } });

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}
  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('An account with this email already exists.');
    const role = await this.prisma.role.findUnique({ where: { role_name: 'user' } });
    if (!role) throw new Error('Default user role is missing. Run the seed script.');
    try {
      const user = await this.prisma.user.create({ data: { first_name: dto.first_name.trim(), last_name: dto.last_name.trim(), email, password: await bcrypt.hash(dto.password, 10), role_id: role.role_id, is_active: false, account_status: 'PENDING' }, include: { role: true } });
      return safeUser(user);
    } catch (error: any) {
      if (error.code === 'P2002') throw new ConflictException('An account with this email already exists.');
      throw error;
    }
  }
  async login(emailInput: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: emailInput.trim().toLowerCase() }, include: { role: true } });
    if (!user || !(await bcrypt.compare(password, user.password))) throw new UnauthorizedException('Invalid email or password.');
    if (user.account_status !== 'APPROVED' || !user.is_active) throw new UnauthorizedException(user.account_status === 'REJECTED' ? 'Your account application was rejected.' : 'Your account is waiting for administrator approval.');
    const access_token = await this.jwt.signAsync({ sub: user.user_id, email: user.email, role: user.role.role_name });
    return { access_token, user: safeUser(user) };
  }
  async me(id: number) {
    const user = await this.prisma.user.findUnique({ where: { user_id: id }, include: { role: true } });
    if (!user) throw new UnauthorizedException();
    return safeUser(user);
  }
}
