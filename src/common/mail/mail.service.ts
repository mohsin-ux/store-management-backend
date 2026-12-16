import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  // Resend throws if constructed without a key, so keep it optional (dev/test)
  private readonly resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : null;

  async sendPasswordReset(to: string, resetLink: string) {
    if (!this.resend) {
      // No provider configured — log the link instead of failing the request
      this.logger.warn(
        `RESEND_API_KEY not set. Password reset link for ${to}: ${resetLink}`,
      );
      return;
    }
  
    await this.resend.emails.send({
      from: process.env.MAIL_FROM!,
      to,
      subject: 'Reset your password',
      html: `
        <p>You requested a password reset.</p>
        <p><a href="${resetLink}">Click here to reset your password</a></p>
        <p>This link expires in 15 minutes. If you didn't request this, ignore this email.</p>
      `,
    });
  }
}
