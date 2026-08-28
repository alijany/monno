import { AppLocale } from './i18n.constants';

interface EmailAction {
  label: string;
  url: string;
}

interface TransactionalEmailOptions {
  locale: AppLocale;
  subject: string;
  preheader: string;
  paragraphs: string[];
  action?: EmailAction;
  code?: string;
}

const BRAND_NAME = 'Veravoy';

/** Escape every value written into email markup, including trusted-looking URLs. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderParagraph(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br>');
}

/**
 * Render the shared transactional-email shell.
 *
 * The layout intentionally uses presentation tables and inline styles: unlike
 * the web app, an email has to survive Outlook's Word-based renderer as well
 * as webmail clients that remove most document-level CSS. The small style
 * block only improves narrow screens; the message remains usable without it.
 */
export function renderTransactionalEmailHtml({
  locale,
  subject,
  preheader,
  paragraphs,
  action,
  code,
}: TransactionalEmailOptions): string {
  const rtl = locale === 'fa';
  const direction = rtl ? 'rtl' : 'ltr';
  const align = rtl ? 'right' : 'left';
  const font = rtl
    ? 'Tahoma, Arial, sans-serif'
    : 'Arial, Helvetica, sans-serif';
  const footer = rtl
    ? `این ایمیل به‌صورت خودکار از طرف ${BRAND_NAME} ارسال شده است.`
    : `This automated email was sent by ${BRAND_NAME}.`;

  const body = paragraphs
    .map(
      (paragraph) =>
        `<p style="Margin: 0 0 16px; color: #33413a; font-family: ${font}; font-size: 16px; line-height: 28px; text-align: ${align};">${renderParagraph(
          paragraph,
        )}</p>`,
    )
    .join('');

  const codeBlock = code
    ? `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse: collapse; margin: 8px 0 24px;"><tr><td dir="ltr" align="center" style="background-color: #f0f3ed; border: 1px solid #d7ded3; border-radius: 12px; color: #00382f; font-family: Arial, Helvetica, sans-serif; font-size: 30px; font-weight: 700; letter-spacing: 8px; line-height: 44px; padding: 14px 12px; text-align: center;">${escapeHtml(
        code,
      )}</td></tr></table>`
    : '';

  const actionBlock = action
    ? `<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="border-collapse: separate; margin: 24px 0 16px;"><tr><td align="center" bgcolor="#84c82b" style="border-radius: 10px;"><a href="${escapeHtml(
        action.url,
      )}" target="_blank" rel="noopener noreferrer" style="background-color: #84c82b; border: 1px solid #84c82b; border-radius: 10px; color: #17320b; display: inline-block; font-family: ${font}; font-size: 16px; font-weight: 700; line-height: 20px; padding: 13px 22px; text-decoration: none;">${escapeHtml(
        action.label,
      )}</a></td></tr></table><p style="Margin: 0; color: #657269; font-family: ${font}; font-size: 13px; line-height: 22px; text-align: ${align};">${
        rtl
          ? 'اگر دکمه کار نکرد، این نشانی را باز کنید:'
          : 'If the button does not work, open this address:'
      }<br><a href="${escapeHtml(
        action.url,
      )}" target="_blank" rel="noopener noreferrer" dir="ltr" style="color: #315c20; direction: ltr; overflow-wrap: anywhere; text-decoration: underline; word-break: break-all;">${escapeHtml(
        action.url,
      )}</a></p>`
    : '';

  return `<!doctype html>
<html lang="${locale}" dir="${direction}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(subject)}</title>
  <style>
    html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; }
    table, td { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    a { text-decoration-skip-ink: auto; }
    @media screen and (max-width: 620px) {
      .email-frame { padding: 16px 10px !important; }
      .email-card { border-radius: 12px !important; }
      .email-content { padding: 28px 22px !important; }
    }
  </style>
</head>
<body style="Margin: 0; min-width: 100%; padding: 0; width: 100%; background-color: #f7f8f4; color: #17201b;">
  <div style="display: none; font-size: 1px; line-height: 1px; max-height: 0; max-width: 0; opacity: 0; overflow: hidden; mso-hide: all;">${escapeHtml(
    preheader,
  )}&#847;&zwnj;&nbsp;&#65279;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#65279;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="#f7f8f4" style="background-color: #f7f8f4; border-collapse: collapse; width: 100%;">
    <tr>
      <td class="email-frame" align="center" style="padding: 32px 16px;">
        <!--[if mso]><table role="presentation" width="600" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="email-card" style="background-color: #ffffff; border: 1px solid #e2e7de; border-collapse: separate; border-radius: 16px; max-width: 600px; overflow: hidden; width: 100%;">
          <tr><td height="6" bgcolor="#84c82b" style="background-color: #84c82b; font-size: 0; height: 6px; line-height: 6px;">&nbsp;</td></tr>
          <tr>
            <td class="email-content" dir="${direction}" style="padding: 36px 40px; text-align: ${align};">
              <p style="Margin: 0 0 28px; color: #00382f; font-family: Arial, Helvetica, sans-serif; font-size: 20px; font-weight: 800; line-height: 26px; text-align: ${align};">${BRAND_NAME}</p>
              <h1 style="Margin: 0 0 20px; color: #17201b; font-family: ${font}; font-size: 24px; font-weight: 700; line-height: 36px; text-align: ${align};">${escapeHtml(
    subject,
  )}</h1>
              ${body}${codeBlock}${actionBlock}
            </td>
          </tr>
          <tr>
            <td dir="${direction}" style="background-color: #f0f3ed; border-top: 1px solid #e2e7de; color: #657269; font-family: ${font}; font-size: 12px; line-height: 20px; padding: 18px 40px; text-align: ${align};">${escapeHtml(
    footer,
  )}</td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}
