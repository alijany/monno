import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';

/** English counterpart of `privacy.content.fa.tsx`; keep both in sync. */
export function PrivacyContentEn() {
  return (
    <LegalDocument
      title="Privacy Policy"
      intro={`This document explains what information ${brand.name} collects, why it keeps it, which services it shares it with, and how you can request its deletion.`}
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="1. Who we are">
        <p>
          Monno lists tours from travel agencies. For bookable tours, Monno
          handles orders, payments, support, and refunds on behalf of the
          operating agency.
        </p>
      </LegalSection>

      <LegalSection title="2. If you are a site visitor">
        <p>
          You don&rsquo;t need an account to view tours, and browsing them
          does not ask for your name, phone number, or email. We may record:
        </p>
        <LegalList
          items={[
            'Standard server technical information such as IP address, browser type, and the page you viewed — for security, abuse prevention, and troubleshooting.',
            'When Microsoft Clarity is enabled, it uses cookies and records visits, movement, and clicks to help improve the site. It may receive the account identifier and role of signed-in users.',
            'Site cookies for language settings and sales partner attribution. When you visit through a partner link or storefront, we keep a referral identifier to credit that partner for bookings. We store a sign-in token in your browser’s local storage to keep you signed in.',
            'What you type in the destination search and which suggestion you choose — without your name, account, or IP address — to improve search suggestions. Kept for 180 days.',
          ]}
        />
        <p>
          When you select an agency&rsquo;s phone number, your device contacts
          that agency directly. We do not record the content of the call.
        </p>
      </LegalSection>

      <LegalSection
        id="traveler-requests"
        title="3. If you ask an agency about a tour"
      >
        <p>
          On a tour page you can send the agency that published that tour a
          request for information. It is optional: calling the agency or
          opening its website never requires it.
        </p>
        <LegalList
          items={[
            'What we store: the callback phone number you enter, your name and message if you add them, the tour you asked about, the time you sent it, the language of the page, and the fact that you agreed to share these details with that agency.',
            'Who receives it: only the agency that published that tour, through its panel. We do not send it to other agencies, use it for advertising, or sell it.',
            'We do not verify the phone number. It is used only so that agency can contact you.',
            'The agency decides whether to follow the request up and contacts you itself, by phone or another way, outside our platform. We do not send you messages on its behalf and do not promise a response time.',
            'Usage statistics may record that the form was opened or sent, but never the phone number, name, or message you typed.',
          ]}
        />
        <p>
          For these details the agency decides how your request is followed up,
          and {brand.name} stores and shows it to them on the agency&rsquo;s
          behalf. You can ask for the request to be deleted as described below.
        </p>
      </LegalSection>

      <LegalSection title="4. Accounts, bookings, and payments">
        <LegalList
          items={[
            'For sign-in and account management, we keep your mobile number or email address and any profile details you provide. If you sign in with Google, we receive the identity information needed for sign-in, such as your verified email address.',
            'To create and manage a booking, we keep your contact number, the tour and selected option, party size, optional note, booking reference, creation time, status, and acceptance of the cancellation policy. The operating agency receives the information necessary to review, coordinate, and carry out that booking.',
            'You enter your card details on the payment gateway’s page. Monno keeps the amount, status, time, and transaction reference for payment verification, receipts, support, and accounting. Monno does not store your full card number, PIN, or card security code.',
            'For a refund by bank transfer, support may contact you for the destination account number. We record the refund amount, time, and transfer reference in the booking history.',
            'If you submit a support or partner application form, we keep your contact details and form responses to respond and follow up on that request.',
          ]}
        />
      </LegalSection>

      <LegalSection title="5. If you are a travel agency">
        <p>To provide the service, we keep this information:</p>
        <LegalList
          items={[
            'Business information: agency name, phone number, license number, and your channel addresses (website, Instagram).',
            'Dashboard users: account information and access role for each agency member.',
            'Tour data: title, destination, date, price, capacity, and hotel options — either extracted from your own channels under your registered permission, or entered by you in the panel.',
            'If Instagram is connected: your business account ID, username, and encrypted access token. We do not receive or store your Instagram password.',
          ]}
        />
        <p>
          Your tour data appears in the public directory after the agency
          account is activated and the required permission is recorded. You
          can ask us to stop displaying it at any time.
        </p>
      </LegalSection>

      <LegalSection title="6. Instagram messages and comments">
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
          We send automated messages only in response to a user&rsquo;s message
          or qualifying comment; we do not send unsolicited promotional
          messages. The first automated response discloses that it is
          automated.
        </p>
      </LegalSection>

      <LegalSection title="7. Third-party services">
        <p>
          We use the following providers to operate the service, and each is
          given only the data necessary for its specific function:
        </p>
        <LegalList
          items={[
            'Meta Platforms for receiving messages and publishing content where an agency enables the Instagram connection.',
            'OpenRouter — for access to the language models that structure tour text and draft suggested replies.',
            'Microsoft Clarity — for site usage statistics.',
            'SMS and email providers for sign-in codes and service notifications, and Google if you choose to sign in with Google.',
            'The payment gateway for processing payments and verifying transactions.',
            'eNamad for displaying and verifying the trust seal. When your browser loads the seal, it sends technical request information and the site origin to eNamad.',
            'The server infrastructure and storage the service runs on.',
          ]}
        />
        <p>We do not sell your data in any form.</p>
      </LegalSection>

      <LegalSection title="8. Retention period">
        <LegalList
          items={[
            'Agency and tour data: for as long as the account is active.',
            'Booking, payment, and refund records are kept for as long as needed to provide the service, comply with financial and legal obligations, or resolve disputes.',
            'Instagram conversations and logged requests: for as long as needed to provide the service to the agency, unless earlier deletion is requested.',
            'Tour information requests: for as long as the agency needs them to follow up, unless earlier deletion is requested. Deletion removes the contact details, message, and the agency\'s notes about the request; an anonymous reference without any of those details remains so the same submission cannot be recreated.',
            'Instagram access token: until disconnection or expiry; deleted after disconnection.',
            'Technical logs: for a short period, solely for security and troubleshooting.',
          ]}
        />
      </LegalSection>

      <LegalSection title="9. Your rights">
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

      <LegalSection title="10. Security and changes">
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
