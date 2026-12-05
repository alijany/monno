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
            'Specify what you would like deleted. For a Monno account, include its registered phone number or email address. For a booking, also include its reference.',
            'If you sent an agency a request about a tour on this site, the phone number you entered and the tour or agency name.',
            'For an agency account, include the agency name. For an Instagram conversation, also include the relevant Instagram username and the agency name.',
          ]}
        />
        <p>
          We may verify account ownership or your connection to the request
          before deleting data. Do not send passwords, sign-in codes, or card
          details by email. We will notify you of the outcome within 30 days.
        </p>
      </LegalSection>

      <LegalSection title="If you have a Monno account or booking">
        <p>
          You can use the same process to request deletion of account, booking,
          or support information. After reviewing your request, we delete the
          information eligible for removal. We may keep the parts of a booking,
          payment, or refund record needed to complete an ongoing process,
          comply with financial and legal obligations, or resolve a dispute. If
          we retain any of these records, we explain why in our reply.
        </p>
        <p>
          To change or cancel a booking or follow up on a refund, contact Monno
          support using the details on the booking page or in the{' '}
          <Link href="/terms" className="text-primary-700 hover:underline">
            Terms of Use
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="If you are an agency">
        <p>In your agency account deletion request, you can specify:</p>
        <LegalList
          items={[
            'Your agency information and panel users.',
            'Your tour data that appears in the public listing.',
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

      <LegalSection title="If you sent a tour information request">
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
