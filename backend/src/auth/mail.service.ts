
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,

    auth: {
      type: 'OAuth2',
      user: process.env.MAIL_USER,
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
    },
  });

  async sendOtp(email: string, otp: string): Promise<void> {
    const sender =
      process.env.MAIL_FROM || process.env.MAIL_USER;

    if (
      !process.env.MAIL_USER ||
      !process.env.GOOGLE_CLIENT_ID ||
      !process.env.GOOGLE_CLIENT_SECRET ||
      !process.env.GOOGLE_REFRESH_TOKEN
    ) {
      throw new InternalServerErrorException(
        'Email configuration is missing.',
      );
    }

    try {
      const info = await this.transporter.sendMail({
        from: sender,
        to: email,

        subject: 'AuditoRes - Password Reset Verification Code',

        text: `
Hello!

You requested to reset your AuditoRes password.

Your verification code is: ${otp}

This code expires in 5 minutes.

If you did not request this, please ignore this email.

AuditoRes Support Team
        `,

        html: `
          <div style="font-family: Arial; padding: 20px;">
            <h2>AuditoRes Password Recovery</h2>

            <p>
              Hello! You requested to reset your
              AuditoRes account password.
            </p>

            <h1 style="letter-spacing: 8px; color: #2563eb;">
              ${otp}
            </h1>

            <p>
              Your verification code expires in
              <strong>5 minutes</strong>.
            </p>

            <p>
              If you did not request this,
              please ignore this email.
            </p>

            <hr />

            <small>AuditoRes Support Team</small>
          </div>
        `,
      });

      console.log('OTP EMAIL DELIVERY RESULT:', {
        acceptedCount: info.accepted.length,
        rejectedCount: info.rejected.length,
        response: info.response,
        messageId: info.messageId,
      });

      if (
        info.rejected.length > 0 ||
        info.accepted.length === 0
      ) {
        throw new Error(
          'SMTP did not accept the recipient.',
        );
      }

    } catch (error: any) {
      console.error('GMAIL OAUTH2 SMTP ERROR:', {
        message: error?.message,
        code: error?.code,
        command: error?.command,
        responseCode: error?.responseCode,
        response: error?.response,
      });

      throw new InternalServerErrorException(
        'Unable to send OTP email. Please try again later.',
      );
    }
  }
}
