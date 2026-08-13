import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';

/**
 * English translation of `data-deletion.content.fa.tsx`, the reviewed Persian
 * source. AI-translated, not yet legally reviewed. The response window
 * promised below (30 days) is a commitment — keep it aligned with what
 * operations can actually deliver, and keep both languages in sync if it
 * changes.
 */
export function DataDeletionContentEn() {
  return (
    <LegalDocument
      title="Data Deletion"
      intro={`If you'd like the information ${brand.name} holds about you deleted, this page explains how.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="Requesting deletion">
        <p>
          Email{' '}
          <a
            href={`mailto:${brand.contact.privacyEmail}?subject=${encodeURIComponent('Data deletion request')}`}
            className="text-primary-700 hover:underline"
            dir="ltr"
          >
            {brand.contact.privacyEmail}
          </a>{' '}
          and include in your message:
        </p>
        <LegalList
          items={[
            'Subject line: "Data deletion request."',
            'The agency name or Instagram username the data belongs to.',
            "If you're a traveler who has messaged one of the agencies, your Instagram username and that agency's name.",
          ]}
        />
        <p>
          To prevent someone else from deleting your data, we may need to
          verify account ownership. Requests are handled within 30 days at
          the latest, and you will be notified of the outcome.
        </p>
      </LegalSection>

      <LegalSection title="If you are an agency">
        <p>Deleting your account removes:</p>
        <LegalList
          items={[
            'Your agency information and panel users.',
            "Your tour data, and consequently its removal from the site's public listing.",
            'The Instagram access token and stored conversations tied to your account.',
          ]}
        />
        <p>
          If you only want your tours removed from the public listing while
          keeping the account, say so in your email.
        </p>
      </LegalSection>

      <LegalSection title="Revoking Instagram access, without needing us">
        <p>
          You can revoke {brand.name}&rsquo;s access at any time, directly
          from Instagram itself:
        </p>
        <LegalList
          items={[
            'In the Instagram app: Settings → Security and Privacy → Apps and Websites.',
            `Select ${brand.name} and remove access.`,
          ]}
        />
        <p>
          Once access is revoked, we can no longer connect to your account
          and the stored token becomes invalid. To have the token itself and
          any data already stored removed from our records, submit a request
          as described above.
        </p>
      </LegalSection>

      <LegalSection title="If you are a traveler">
        <p>
          Viewing tours requires no account, and we do not retain personal
          information about site visitors. If you have messaged an agency
          that uses our service on Instagram, that conversation was processed
          on behalf of that agency; you can request its deletion from us, or
          directly from the agency itself.
        </p>
        <p>
          More detail on the data we keep is in the{' '}
          <Link href="/privacy" className="text-primary-700 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
