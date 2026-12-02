// ─── Deployment Capabilities ───────────────────────────────────────────────
// What this particular deployment can do, as opposed to what the product is.
// Values here are fixed when the image is built and never change at runtime,
// so they can be read directly in render without a loading state.

/**
 * Whether this deployment has a phone channel.
 *
 * Absent means enabled, so every existing deployment is unaffected and only a
 * literal `false` turns it off. Set it and:
 *
 *  - the login panel offers email and Google only, and explains where a phone
 *    sign-in went (`auth.component.modal.tsx`);
 *  - colleagues are invited by email address only
 *    (`members.component.invite.tsx`);
 *  - the profile shows the phone as a fixed value with no change action.
 *
 * The API refuses the matching endpoints on its own — this flag only decides
 * what is offered, never what is permitted. `SMS_ENABLED` is its source, and
 * docker-compose passes the same value to both halves.
 *
 * The `process.env` reference must stay literal: Next.js inlines
 * `NEXT_PUBLIC_*` at build time by substituting the expression as written.
 */
export const smsEnabled = process.env.NEXT_PUBLIC_SMS_ENABLED !== 'false';

const clarityValue = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID?.trim() ?? '';
const isClarityId = /^[a-z0-9]+$/i.test(clarityValue);

/**
 * This deployment's Microsoft Clarity project, or `null` when analytics is off.
 *
 * Empty or absent means off, the default everywhere. Only production builds
 * report. A Clarity id is letters and digits, so a leftover placeholder such as
 * `clarity_project_id` is treated as off too; `next.config.ts` warns about it
 * during the build. Everything in `components/clarity/` reads this one value.
 */
export const clarityProjectId =
  process.env.NODE_ENV === 'production' && isClarityId ? clarityValue : null;

/** A value was supplied that cannot be a Clarity id: a misconfiguration, not an opt-out. */
export const clarityMisconfigured = clarityValue !== '' && !isClarityId;
