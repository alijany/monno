import {
  EmailTemplate,
  renderEmail,
  renderEscalationEmail,
  renderFallbackEmail,
} from './i18n.templates.email';
import { SmsTemplate } from './i18n.templates.sms';

describe('email templates', () => {
  it('renders the Persian OTP in the shared shell without exposing it in the subject', () => {
    const message = renderEmail(EmailTemplate.OTP, 'fa', { otp: '۱۲۳۴۵۶' });

    expect(message.subject).toBe('کد ورود به Veravoy');
    expect(message.subject).not.toContain('۱۲۳۴۵۶');
    expect(message.text).toContain('۱۲۳۴۵۶');
    expect(message.html).toContain('<!doctype html>');
    expect(message.html).toContain('<html lang="fa" dir="rtl">');
    expect(message.html).toContain('role="presentation"');
    expect(message.html).toContain('dir="ltr" align="center"');
    expect(message.html).toContain('۱۲۳۴۵۶');
  });

  it('renders an English action with a visible fallback URL', () => {
    const message = renderEscalationEmail(
      {
        template: SmsTemplate.AGENCY_INVITATION,
        params: { agencyName: 'Atlas Travel' },
      },
      'en',
      'https://app.veravoy.com/en/dashboard?from=email',
    );

    expect(message.html).toContain('<html lang="en" dir="ltr">');
    expect(message.html).toContain('Open the panel');
    expect(message.html).toContain(
      'https://app.veravoy.com/en/dashboard?from=email',
    );
    expect(message.text).toContain(
      'Open the panel: https://app.veravoy.com/en/dashboard?from=email',
    );
  });

  it('escapes user-entered copy and action URLs in markup', () => {
    const message = renderEscalationEmail(
      {
        template: SmsTemplate.AGENCY_SUSPENDED,
        params: {
          agencyName: '<script>alert("agency")</script>',
          reason: 'A & B',
        },
      },
      'fa',
      'https://app.veravoy.com/fa/dashboard?a=1&b=2',
    );

    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain(
      '&lt;script&gt;alert(&quot;agency&quot;)&lt;/script&gt;',
    );
    expect(message.html).toContain('A &amp; B');
    expect(message.html).toContain(
      'https://app.veravoy.com/fa/dashboard?a=1&amp;b=2',
    );
  });

  it('keeps fallback messages in the same branded document', () => {
    const message = renderFallbackEmail('Something needs your attention.');

    expect(message.text).toBe('Something needs your attention.');
    expect(message.html).toContain('Veravoy');
    expect(message.html).toContain('Something needs your attention');
    expect(message.html).not.toContain('If the button does not work');
  });
});
