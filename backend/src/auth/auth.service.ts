import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.module';
import { RegisterDto } from './dto/register.dto';
import { randomInt, randomBytes } from 'crypto';
import { MailService } from './mail.service';

const safeUser = (u: any) => ({ user_id: u.user_id, first_name: u.first_name, last_name: u.last_name, email: u.email, is_active: u.is_active, account_status: u.account_status, cancellation_warnings: u.cancellation_warnings ?? 0, booking_ban_until: u.booking_ban_until ?? null, created_at: u.created_at, role: { role_name: u.role.role_name } });

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private mail: MailService) {}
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


  async requestPasswordReset(emailInput: string) {
    const response = {
      message:
        'If an approved account exists for that Gmail address, a verification code has been sent.',
    };

    const email = String(emailInput || '')
      .trim()
      .toLowerCase();

    // Validate Gmail format
    if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
      return response;
    }

    // Find the registered user in MySQL
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    // Only approved and active accounts can reset passwords
    if (
      !user ||
      !user.is_active ||
      user.account_status !== 'APPROVED'
    ) {
      return response;
    }

    // Check the 60-second resend cooldown
    const existing =
      await this.prisma.passwordResetOtp.findUnique({
        where: { user_id: user.user_id },
      });

    if (
      existing &&
      Date.now() - existing.created_at.getTime() < 60000
    ) {
      return response;
    }

    // Generate a random six-digit OTP
    const otp = randomInt(100000, 1000000).toString();

    // Hash the OTP before storing it
    const codeHash = await bcrypt.hash(otp, 10);

    // OTP expires after five minutes
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    // Save or replace the OTP record in MySQL
    await this.prisma.passwordResetOtp.upsert({
      where: { user_id: user.user_id },

      create: {
        user_id: user.user_id,
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
      },

      update: {
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
        verified_at: null,
        used_at: null,
        reset_token_hash: null,
        reset_token_expires_at: null,
        created_at: new Date(),
      },
    });

    // Send OTP to the user's registered Gmail
            // Send OTP to the user's registered Gmail
    try {
      await this.mail.sendOtp(user.email, otp);
    } catch (error) {
      await this.prisma.passwordResetOtp.deleteMany({
        where: { user_id: user.user_id },
      });

      console.error(
        'Password reset email delivery failed:',
        error instanceof Error ? error.message : error,
      );

      throw error;
    }
  }

async verifyPasswordResetOtp(
  emailInput: string,
  otpInput: string
) {
  const email = String(emailInput || '').trim().toLowerCase();
  const otp = String(otpInput || '').trim();

  const invalid = () =>
    new UnauthorizedException('Invalid or expired verification code.');

  if (!/^[0-9]{6}$/.test(otp)) {
    throw invalid();
  }

  const user = await this.prisma.user.findUnique({
    where: { email }
  });

  if (
    !user ||
    !user.is_active ||
    user.account_status !== 'APPROVED'
  ) {
    throw invalid();
  }

  const record = await this.prisma.passwordResetOtp.findUnique({
    where: { user_id: user.user_id }
  });

  if (
    !record ||
    record.used_at ||
    record.verified_at ||
    record.expires_at <= new Date() ||
    record.attempts >= 5
  ) {
    throw invalid();
  }

  const isValid = await bcrypt.compare(
    otp,
    record.code_hash
  );

  if (!isValid) {
    await this.prisma.passwordResetOtp.update({
      where: { otp_id: record.otp_id },
      data: {
        attempts: { increment: 1 }
      }
    });

    throw invalid();
  }

  // Generate a temporary password-reset authorization token
  const resetToken = randomBytes(32).toString('hex');

  const tokenHash = await bcrypt.hash(resetToken, 10);

  const tokenExpiry = new Date(
    Date.now() + 10 * 60 * 1000
  );

  await this.prisma.passwordResetOtp.update({
    where: { otp_id: record.otp_id },
    data: {
      verified_at: new Date(),
      reset_token_hash: tokenHash,
      reset_token_expires_at: tokenExpiry
    }
  });

  return {
    message: 'OTP verified successfully.',
    resetToken,
    expiresIn: 600
  };
}


async resetPassword(
  emailInput: string,
  resetTokenInput: string,
  newPassword: string
) {
  const email = String(emailInput || '').trim().toLowerCase();
  const resetToken = String(resetTokenInput || '');

  
  const strongPassword =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}$/;

  if (!strongPassword.test(newPassword || "")) {
    throw new BadRequestException(
      'Password must contain at least 8 characters, including uppercase, lowercase, a number, and a special character.'
    );
  }


  const user = await this.prisma.user.findUnique({
    where: { email }
  });

  if (
    !user ||
    !user.is_active ||
    user.account_status !== 'APPROVED'
  ) {
    throw new UnauthorizedException(
      'Invalid or expired password reset session.'
    );
  }

  const record = await this.prisma.passwordResetOtp.findUnique({
    where: { user_id: user.user_id }
  });

  if (
    !record ||
    !record.verified_at ||
    record.used_at ||
    !record.reset_token_hash ||
    !record.reset_token_expires_at ||
    record.reset_token_expires_at <= new Date()
  ) {
    throw new UnauthorizedException(
      'Invalid or expired password reset session.'
    );
  }

  const validToken = await bcrypt.compare(
    resetToken,
    record.reset_token_hash
  );

  if (!validToken) {
    throw new UnauthorizedException(
      'Invalid or expired password reset session.'
    );
  }

  // Hash the new password
  const hashedPassword = await bcrypt.hash(
    newPassword,
    10
  );

  // Update the password and mark the reset record as used
  await this.prisma.$transaction([
    this.prisma.user.update({
      where: { user_id: user.user_id },
      data: { password: hashedPassword }
    }),

    this.prisma.passwordResetOtp.update({
      where: { otp_id: record.otp_id },
      data: {
        used_at: new Date(),
        reset_token_hash: null,
        reset_token_expires_at: null
      }
    })
  ]);

  return {
    message: 'Password reset successful. You can now log in.'
  };
}



async changePassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
) {
  // Find the currently logged-in user
  const user = await this.prisma.user.findUnique({
    where: { user_id: userId },
  });

  if (!user) {
    throw new UnauthorizedException('User not found.');
  }

  // Verify the current password against the stored hash
  const isCurrentPasswordValid = await bcrypt.compare(
    currentPassword,
    user.password,
  );

  if (!isCurrentPasswordValid) {
    throw new UnauthorizedException(
      'Current password is incorrect.',
    );
  }

  // Enforce the same password-strength policy
  // used by your Gmail password-reset feature
  const strongPassword =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}$/;

  if (!strongPassword.test(newPassword)) {
    throw new BadRequestException(
      'Password must contain at least 8 characters, including uppercase, lowercase, a number, and a special character.',
    );
  }

  // Prevent reusing the current password
  if (await bcrypt.compare(newPassword, user.password)) {
    throw new BadRequestException(
      'Your new password must be different from your current password.',
    );
  }

  // Hash the new password before saving it
  const hashedPassword = await bcrypt.hash(
    newPassword,
    10,
  );

  // Update the password in MySQL
  await this.prisma.user.update({
    where: { user_id: userId },
    data: {
      password: hashedPassword,
    },
  });

  return {
    message: 'Password changed successfully.',
  };
}


  async me(id: number) {
    const user = await this.prisma.user.findUnique({ where: { user_id: id }, include: { role: true } });
    if (!user) throw new UnauthorizedException();
    return safeUser(user);
  }
}
