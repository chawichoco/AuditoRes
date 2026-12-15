
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import { google } from 'googleapis';

@Injectable()
export class MailService {

  private createGmailClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

    if (!clientId || !clientSecret || !refreshToken) {
      throw new InternalServerErrorException(
        'Google Gmail API configuration is missing.',
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
    );

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    return google.gmail({
      version: 'v1',
      auth: oauth2Client,
    });
  }

  async sendOtp(email: string, otp: string): Promise<void> {
    const sender = process.env.MAIL_USER;

    if (!sender) {
      throw new InternalServerErrorException(
        'MAIL_USER configuration is missing.',
      );
    }

    try {
      const gmail = this.createGmailClient();

      const subject =
        'AuditoRes - Password Reset Verification Code';

      const text = `
Hello!

You requested to reset your AuditoRes password.

Your verification code is: ${otp}

This code expires in 5 minutes.

If you did not request this, please ignore this email.

AuditoRes Support Team
      `;

      const html = `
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
      `;

      const boundary = 'auditores_email_boundary';

      const message = [
        `From: AuditoRes Support <${sender}>`,
        `To: ${email}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 7bit',
        '',
        text,
        `--${boundary}`,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: 7bit',
        '',
        html,
        `--${boundary}--`,
      ].join('\r\n');

      const raw = Buffer
        .from(message, 'utf8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const response = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw,
        },
      });

      console.log('GMAIL API EMAIL SENT SUCCESSFULLY:', {
        messageId: response.data.id,
        threadId: response.data.threadId,
      });

    } catch (error: any) {
      console.error('GMAIL API EMAIL ERROR:', {
        message:
          error?.response?.data?.error?.message ||
          error?.message,
        code: error?.code,
        status: error?.response?.status,
      });

      throw new InternalServerErrorException(
        'Unable to send OTP email. Please try again later.',
      );
    }
  }
}
