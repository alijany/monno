// ─── Brand Configuration ───────────────────────────────────────────────────
// Language-independent identity and contact values live here. Localized product and
// marketing copy belongs in `src/messages/fa.json` and `src/messages/en.json`.
//
// ⚠️ Before the site goes live (and before it is linked from Meta's app settings
// for App Review), the CONTACT block below must hold real, working values — the
// support/privacy addresses are referenced from the legal pages, and a reviewer
// will check that they resolve.

export const brand = {
  // ── Identity ──────────────────────────────────────────────────────────────
  name: 'مونو',
  nameEn: 'monno',
  nameFa: 'مونو',
  // ── Contact ───────────────────────────────────────────────────────────────
  // Placeholders — replace with the real operating values before launch.
  contact: {
    email: 'support@monno.ir',
    privacyEmail: 'privacy@monno.ir',
    /** Dialable form, for `tel:` links. */
    supportPhone: '+989104007068',
    /** Grouped for reading; always rendered `dir="ltr"`. */
    supportPhoneDisplay: '0910 400 7068',
    landlinePhone: '+981333352174',
    landlinePhoneDisplay: '013 3335 2174',
    entity: 'monno',
  },
} as const;
