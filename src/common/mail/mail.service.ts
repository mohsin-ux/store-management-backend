import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendPasswordReset(to: string, link: string) {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    const senderName = process.env.BREVO_SENDER_NAME || 'Store Management';

    if (!apiKey || !senderEmail) {
      this.logger.error('Brevo env vars missing');
      throw new Error('Email service not configured');
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject: 'Reset your password',
        htmlContent: `
          <p>You requested a password reset.</p>
          <p><a href="${link}">Click here to reset your password</a></p>
          <p>This link expires in 15 minutes. If you did not request this, ignore this email.</p>
        `,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`Brevo email failed: ${res.status} ${body}`);
      throw new Error('Failed to send password reset email');
    }

    this.logger.log(`Password reset email sent to ${to}`);
  }
}
