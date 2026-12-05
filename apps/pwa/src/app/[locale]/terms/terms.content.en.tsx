import { CancellationPolicy } from '@/components/booking/booking.component.cancellation-policy';
import {
  LegalDocument,
  LEGAL_UPDATED_AT,
  LegalList,
  LegalSection,
} from '@/components/legal/legal.component.document';
import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';
import { getTranslations } from 'next-intl/server';

export async function TermsContentEn() {
  const t = await getTranslations('footer');

  return (
    <LegalDocument
      title="Terms of Use"
      intro="These terms explain how to use Monno, book and pay for a tour, and request a change, cancellation, or refund."
      updatedAt={LEGAL_UPDATED_AT}
    >
      <LegalSection title="1. The roles of Monno and the agency">
        <p>
          Monno lists tours from travel agencies. Searching and browsing tours is
          free and requires no account. Tour details, including prices and seat
          availability, can change. For tours without online booking, confirm
          details and arrange payment directly with the agency.
        </p>
        <p>
          The agency named on the booking page is your contracting party for the
          trip and is responsible for running the tour and providing the listed
          services. For purchases on Monno, Monno manages booking, payment,
          support, and refunds on that agency’s behalf. The same agency operates
          the tour when you arrive through a sales partner’s storefront.
        </p>
      </LegalSection>

      <LegalSection title="2. Booking, payment, and confirmation">
        <LegalList
          items={[
            'To book, sign in and provide a valid contact number. Before paying, review the agency name, booking details, final total in toman, payment deadline, and cancellation terms.',
            'For immediate payment, seats are held until the displayed deadline. After payment, the agency must finalize the booking at the same price within the confirmation window shown before you pay.',
            'If the booking requires a quote, the agency first confirms availability and the final total. The booking becomes final when payment within the stated deadline is verified.',
            'Pay through the payment gateway. Monno records the transaction after verification. Open My Bookings to find its status, receipt, and booking reference.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Changes, cancellations, and refunds">
        <p>
          Before payment, you can cancel the booking from its page without a
          penalty. Held seats are released when an unpaid booking expires. If the
          agency declines an immediately paid booking or misses its confirmation
          deadline, Monno will refund the full amount paid.
        </p>
        <p>
          To request a change or cancellation after payment, or to follow up on a
          refund, contact Monno support with your booking reference. If you cancel
          a final booking, the refund is calculated according to the policy shown
          at booking and the time we receive your request. The booking page shows
          the status of refunds recorded in Monno.
        </p>
        <p>Travelers retain their rights under applicable law.</p>
      </LegalSection>

      <CancellationPolicy />

      <LegalSection title="4. Agency terms">
        <LegalList
          items={[
            'Agencies must hold the licenses needed to provide travel services and keep tour details, prices, and availability current. Payment or sales partner commission does not determine the order of public listings.',
            'By registering and enabling its website in the dashboard, an agency authorizes Monno to read its public pages to find and update tours. We coordinate setup with the agency, which can withdraw permission from the dashboard.',
            'Where Instagram features are enabled for an agency, connection uses Meta’s authorization and the agency can revoke it. The agency is responsible for content sent or published in its name and must follow Meta’s rules.',
            'Impersonation, unsolicited promotional messages, or unlawful content can lead to access restrictions or suspension.',
          ]}
        />
      </LegalSection>

      <LegalSection title="5. Privacy and changes to these terms">
        <p>
          Read the{' '}
          <Link href="/privacy" className="text-primary-700 hover:underline">
            Privacy Policy
          </Link>{' '}
          for details on how we use your information. We publish revised terms and
          their revision date on this page.
        </p>
      </LegalSection>

      <LegalSection title="6. Support and complaints">
        <p>Contact Monno to follow up on a booking, report a discrepancy, or file a complaint.</p>
        <address className="flex flex-col items-start not-italic">
          <a href={`tel:${brand.contact.supportPhone}`} className="text-primary-700 hover:underline">
            {brand.contact.supportPhoneDisplay}
          </a>
          <a href={`mailto:${brand.contact.email}`} className="text-primary-700 hover:underline">
            {brand.contact.email}
          </a>
          <span>{t('address')}</span>
        </address>
      </LegalSection>
    </LegalDocument>
  );
}
