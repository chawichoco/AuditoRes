import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), ignoreExpiration: false, secretOrKey: process.env.JWT_SECRET || 'dev-only-change-me' });
  }
  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({ where: { user_id: Number(payload.sub) }, include: { role: true } });
    if (!user || !user.is_active || user.account_status !== 'APPROVED') throw new UnauthorizedException('Account is inactive or no longer exists.');
    return { user_id: user.user_id, email: user.email, role: user.role.role_name };
  }
}
