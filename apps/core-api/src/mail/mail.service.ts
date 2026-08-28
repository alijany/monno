import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isNil } from 'lodash';
import { createTransport, Transporter } from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface SendMailResult {
  success: boolean;
  error?: unknown;
}

/**
 * The one place this backend hands a message to an SMTP server.
 *
 * Shaped like `src/sms/sms.service.ts`: credentials come from `ConfigService`, and a
 * failed send is reported as `{ success: false }` rather than thrown — a
 * transport failure must never be the reason someone cannot sign in.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly transporter?: Transporter;

  constructor(private readonly configService: ConfigService) {
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (isNil(user) || isNil(pass)) {
      // A developer with no mail credentials still gets a working API: sends
      // report failure instead of opening a connection.
      return;
    }

    this.transporter = createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: +this.configService.get('SMTP_PORT', 587),
      // Submission on 587 starts in the clear and upgrades. `requireTLS` makes
      // the upgrade mandatory, so a server that fails to offer STARTTLS is an
      // error rather than a silent plaintext send. Certificate verification
      // stays on: the server presents a valid chain, and turning it off would
      // hide exactly the failures worth seeing.
      secure: false,
      requireTLS: true,
      tls: {
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
      },
      auth: { user, pass },
      pool: true,
    });
  }

  /**
   * Probe the connection once at boot and say what happened. A failure is
   * logged and left alone — it must not abort boot, and it must not be retried
   * in a loop: the server bans a source IP after repeated authentication
   * failures, which would lock out the API host itself.
   */
  async onModuleInit(): Promise<void> {
    if (!this.transporter) {
      console.warn('Mail transport is not configured; email sending is off.');
      return;
    }

    try {
      await this.transporter.verify();
      console.log('Mail transport ready.');
    } catch (error) {
      console.error('Mail transport verification failed:', error);
    }
  }

  /**
   * Send one message. The sender is always the authenticated account: the
   * server answers anything else with `501 5.5.4` and the message is lost, so
   * no caller may choose it.
   */
  async sendMail(options: SendMailOptions): Promise<SendMailResult> {
    if (!this.transporter) {
      console.warn(`Mail not sent to ${options.to}: transport not configured.`);
      return { success: false };
    }

    const from =
      this.configService.get<string>('SMTP_FROM') ??
      this.configService.get<string>('SMTP_USER');

    try {
      await this.transporter.sendMail({
        from,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
        // Transactional messages should not trigger vacation responders or
        // automated mail loops. These headers do not change normal delivery.
        headers: {
          'Auto-Submitted': 'auto-generated',
          'X-Auto-Response-Suppress': 'All',
        },
      });
      return { success: true };
    } catch (error) {
      console.error('Error sending mail:', error);
      return { success: false, error };
    }
  }
}
