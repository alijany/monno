import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';

/**
 * English translation of `terms.content.fa.tsx`, the reviewed Persian source.
 * AI-translated, not yet legally reviewed — pending review by counsel before
 * this is relied on. The clauses that matter most to get right are §3 (we are
 * not a party to the sale) and §5 (agency obligations around Instagram
 * platform rules) — keep them faithful to the Persian if either changes.
 */
export function TermsContentEn() {
  return (
    <LegalDocument
      title="Terms of Use"
      intro={`By using ${brand.name} you accept these terms. If you disagree with any part of them, please do not use the service.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="1. What the service is">
        <p>
          {brand.name} does two things: it displays partner agencies&rsquo;
          tours in a public listing, and it gives agencies tools to plan and
          publish Instagram content and to respond to messages and comments.
        </p>
      </LegalSection>

      <LegalSection title="2. For travelers">
        <LegalList
          items={[
            'Using the site is free and requires no account.',
            'The price, date, capacity, and terms of each tour are declared by the operating agency. We display them as declared, and write "unspecified" for anything not declared.',
            'Information may change. Confirm price and capacity directly with the agency before making any payment.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. We are not a party to the transaction">
        <p>
          The contract to purchase a tour is formed between you and the
          operating agency. {brand.name} is not a sales intermediary, does
          not receive payment, and does not take a commission from the
          traveler or from the sale.
        </p>
        <p>
          Responsibility for delivering the tour, refunds, visas, flights,
          and any other obligation rests with the agency. Disputes are
          resolved between you and the agency; that said, we take reports of
          inaccurate pricing or capacity seriously and act on them.
        </p>
      </LegalSection>

      <LegalSection title="4. Being listed">
        <p>
          Appearing in the public listing is free and cannot be purchased.
          Listing order is based on product criteria such as departure date
          and capacity status, not payment.
        </p>
      </LegalSection>

      <LegalSection title="5. For agencies">
        <LegalList
          items={[
            'You confirm that you are authorized to provide travel services, and that the tour data you submit is accurate and current.',
            "Connecting your Instagram account happens through Meta's own official login; our use of that account is limited to the permissions you grant, and you can revoke them at any time.",
            'Adding your website address in the panel is optional, and adding it means you allow us to read the public pages of that site in order to find and keep your tours up to date—the same pages any visitor sees. We never ask for a login or admin access, and we do not touch non-public parts of the site.',
            'You can turn this permission off at any time in the panel, on your agency website page; reading stops immediately. Automatic reading also does not begin on its own: our team first reviews the structure of the site and coordinates the setup with you.',
            "Use of the service must comply with Meta's platform rules. Sending unsolicited promotional messages, impersonation, or content that violates those rules is not permitted.",
            'In the current version, generated replies must be approved by an operator before they are sent. Content published or sent under the agency\'s name remains the agency\'s ultimate responsibility.',
            'Access may be limited or terminated if these terms or platform rules are violated.',
          ]}
        />
      </LegalSection>

      <LegalSection title="6. Limitation of liability">
        <p>
          The service is provided &ldquo;as is.&rdquo; We work to keep data
          accurate and current, but we do not guarantee it is error-free or
          that the service is always available, and we are not liable for
          indirect damages arising from use of the service.
        </p>
      </LegalSection>

      <LegalSection title="7. Privacy and changes to these terms">
        <p>
          How information is handled is described in the{' '}
          <Link href="/privacy" className="text-primary-700 hover:underline">
            Privacy Policy
          </Link>
          . These terms may be updated; the current version is always at this
          same address.
        </p>
        <p>
          For any questions,
          write to{' '}
          <a
            href={`mailto:${brand.contact.email}`}
            className="text-primary-700 hover:underline"
            dir="ltr"
          >
            {brand.contact.email}
          </a>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
