import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';

/** English counterpart of `data-deletion.content.fa.tsx`; keep both in sync. */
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
            'If you sent an agency a request about a tour on this site, the phone number you entered and the tour or agency name.',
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

      <LegalSection title="Revoking Instagram access without contacting us">
        <p>
          You can revoke {brand.name}&rsquo;s access at any time from the Meta
          account you used to connect the service:
        </p>
        <LegalList
          items={[
            'Open Settings, then Apps and Websites, in the connected Meta or Facebook account.',
            `Find ${brand.name} and remove its access. Meta may move or rename this setting over time.`,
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
          Viewing tours requires no account, and we do not build a visitor
          profile. Standard technical logs and usage data may still be
          retained as described in the Privacy Policy. If you sent an agency a
          request about a tour, we hold the callback number and any name and
          message you entered, shared only with that agency. Deleting it
          removes those details, the agency&rsquo;s notes about it, and the
          follow-up record the agency created from it; an anonymous reference
          without your details remains so the same submission cannot be
          recreated. If you have messaged an agency that uses our service
          on Instagram, that conversation was processed on the agency&rsquo;s
          behalf; you can request its deletion from us or directly from the
          agency.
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
