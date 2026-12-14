
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private prisma: PrismaService,
    config: ConfigService,
  ) {
    const secret = config.get<string>('JWT_SECRET');

    // Require a real JWT secret
    if (!secret || !secret.trim()) {
      throw new Error(
        'JWT_SECRET is missing from environment variables.',
      );
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: {
        user_id: Number(payload.sub),
      },
      include: {
        role: true,
      },
    });

    if (
      !user ||
      !user.is_active ||
      user.account_status !== 'APPROVED'
    ) {
      throw new UnauthorizedException(
        'Account is inactive or no longer exists.',
      );
    }

    return {
      user_id: user.user_id,
      email: user.email,
      role: user.role.role_name,
    };
  }
}
