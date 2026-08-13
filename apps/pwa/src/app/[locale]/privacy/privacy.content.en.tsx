import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';

/**
 * English translation of `privacy.content.fa.tsx`, the reviewed Persian
 * source. AI-translated, not yet legally reviewed — pending review by counsel
 * before this is relied on. Keep in sync with the Persian version when it
 * changes; a section added there and not here is a silent gap in what this
 * document discloses.
 */
export function PrivacyContentEn() {
  return (
    <LegalDocument
      title="Privacy Policy"
      intro={`This document explains what information ${brand.name} collects, why it keeps it, which services it shares it with, and how you can request its deletion.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="1. Who we are">
        <p>
          {brand.name} is a technology platform that provides travel agencies
          with Instagram content management and response tooling, and
          displays partner agencies&rsquo; tours in a public listing.
        </p>
        <p>
          We are not a tour seller and are not a party to the contract
          between the traveler and the agency.
        </p>
      </LegalSection>

      <LegalSection title="2. If you are a site visitor">
        <p>
          You don&rsquo;t need an account to view tours, and we don&rsquo;t
          ask for your name, phone number, or email. What is recorded when
          you visit:
        </p>
        <LegalList
          items={[
            'Standard server technical information such as IP address, browser type, and the page you viewed — for security, abuse prevention, and troubleshooting.',
            'Usage statistics via Microsoft Clarity, which records movement and click patterns on the page to improve the interface. This service uses cookies.',
          ]}
        />
        <p>
          When you click an agency&rsquo;s phone number, the call connects
          directly between you and that agency; we do not record the content
          of that call.
        </p>
      </LegalSection>

      <LegalSection title="3. If you are a travel agency">
        <p>To provide the service, we keep this information:</p>
        <LegalList
          items={[
            'Business information: agency name, phone number, license number, and your channel addresses (website, Instagram).',
            'Panel login information: mobile number for one-time-password login, and access role.',
            'Tour data: title, destination, date, price, capacity, and hotel options — either extracted from your own channels under your registered permission, or entered by you in the panel.',
            'Instagram connection: your business account ID and username, and an access token stored encrypted. We never receive or store your Instagram password.',
          ]}
        />
        <p>
          Your tour data is shown in the site&rsquo;s public listing. This
          display is enabled together with activating the agency account and
          based on registered permission, and stops at your request at any
          time.
        </p>
      </LegalSection>

      <LegalSection title="4. Instagram messages and comments">
        <p>
          If an agency enables the response service, we process that
          account&rsquo;s incoming direct messages and comments on its
          behalf, using official Meta access. In this case the following is
          stored:
        </p>
        <LegalList
          items={[
            "The text of the message or comment, the sender's Instagram user ID, their username, and the time of the message.",
            'Trip information the user states in the conversation themselves: destination, date range, number of travelers, approximate budget, and phone number — solely to pass the request along to that same agency.',
            'Generated suggested replies, and whether the operator approved, edited, or rejected them.',
          ]}
        />
        <p>
          In this relationship, the agency is the data controller and{' '}
          {brand.name} is the processor acting on its behalf. We do not use
          these messages for advertising, we do not sell them, and we do not
          use them to train AI models.
        </p>
        <p>
          Messages are never sent without the user starting the conversation
          first; we do not send unsolicited promotional messages. The first
          automated reply in every conversation discloses that the reply is
          automated.
        </p>
      </LegalSection>

      <LegalSection title="5. Third-party services">
        <p>
          We use the following providers to operate the service, and each is
          given only the data necessary for its specific function:
        </p>
        <LegalList
          items={[
            'Meta Platforms — for connecting to Instagram, receiving messages, and publishing content.',
            'OpenRouter — for access to the language models that structure tour text and draft suggested replies.',
            'Microsoft Clarity — for site usage statistics.',
            'Our SMS provider — solely to send the one-time login password for the panel.',
            'The server infrastructure and storage the service runs on.',
          ]}
        />
        <p>We do not sell your data in any form.</p>
      </LegalSection>

      <LegalSection title="6. Retention period">
        <LegalList
          items={[
            'Agency and tour data: for as long as the account is active.',
            'Instagram conversations and logged requests: for as long as needed to provide the service to the agency, unless earlier deletion is requested.',
            'Instagram access token: until disconnection or expiry; deleted after disconnection.',
            'Technical logs: for a short period, solely for security and troubleshooting.',
          ]}
        />
      </LegalSection>

      <LegalSection title="7. Your rights">
        <p>
          You can request access to your information, correct it, or have it
          deleted, and you can disconnect Instagram access at any time.
          Step-by-step deletion instructions are on the{' '}
          <Link href="/data-deletion" className="text-primary-700 hover:underline">
            Data Deletion
          </Link>{' '}
          page.
        </p>
        <p>
          For any request along these lines, email{' '}
          <a
            href={`mailto:${brand.contact.privacyEmail}`}
            className="text-primary-700 hover:underline"
            dir="ltr"
          >
            {brand.contact.privacyEmail}
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="8. Security and changes">
        <p>
          Access tokens are stored encrypted, the connection to the site runs
          over HTTPS, and internal access to data is restricted. That said,
          no system has absolute security.
        </p>
        <p>
          If this policy changes, the updated version is published at this
          same address and the date at the top of the page is revised.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
