import { Link } from 'react-router-dom';
import LegalLayout, { Section } from '../../components/LegalLayout';
import { useSiteInfo } from '../../utils/siteInfo';
import { LEGAL_UPDATED } from '../../utils/legal';

export default function RefundPage() {
  const site = useSiteInfo();
  const contact = site.email ? <a href={`mailto:${site.email}`}>{site.email}</a> : <Link to="/contact">our Contact page</Link>;
  const days = site.refundDays;

  return (
    <LegalLayout
      title="Refund & Cancellation Policy"
      updated={LEGAL_UPDATED}
      intro={`This policy covers payments for ${site.brand} plans, run by ${site.company}.`}
    >
      <Section title="1. No automatic renewal, nothing to cancel">
        <p>Paid plans are bought for one month at a time and <strong>never renew automatically</strong>. We don't store your card or set up recurring payments, so there is nothing to cancel: if you don't buy again, your account simply moves to the Free plan when the month ends. Your documents stay in your account.</p>
      </Section>

      <Section title="2. Refunds">
        {days > 0 ? (
          <>
            <p>If you're not happy with a plan, you can ask for a refund <strong>within {days} day{days === 1 ? '' : 's'} of payment</strong>, and we'll refund it in full.</p>
            <p>After {days} day{days === 1 ? '' : 's'}, payments are not refundable, except where the law requires it or we charged you by mistake.</p>
          </>
        ) : (
          <p>Payments are not refundable, except where the law requires it or we charged you by mistake.</p>
        )}
        <p>We will always refund you if you were charged twice for the same purchase, or charged but your plan was not activated and we can't fix it.</p>
      </Section>

      <Section title="3. How to ask for a refund">
        <p>Email {contact} from the email address of your account, with the payment ID from your receipt (also shown under Account → Billing). We reply within 2 working days.</p>
      </Section>

      <Section title="4. What happens after a refund">
        <ul>
          <li>The money goes back to the payment method you used, through Razorpay. It usually reaches you within <strong>5 to 7 working days</strong>, depending on your bank.</li>
          <li>The plan bought with that payment ends, and your account moves to the Free plan.</li>
          <li>Extras that came with that purchase through a promo code (such as extra downloads or templates) are removed.</li>
          <li>Your documents are not deleted.</li>
        </ul>
      </Section>

      <Section title="5. Delivery of the service">
        <p>{site.brand} is an online service. There is nothing shipped: your plan is activated in your account <strong>as soon as the payment succeeds</strong>, and a receipt is sent to your email. If your plan doesn't show as active within a few minutes of paying, contact us with your payment ID.</p>
      </Section>

      <Section title="6. Promo and gift codes">
        <p>Promo codes, gift codes and extras have no cash value and can't be refunded or exchanged for money.</p>
      </Section>

      <Section title="7. Contact">
        <p>{site.company}{site.address ? `, ${site.address}` : ''}. Email: {contact}{site.phone ? `. Phone: ${site.phone}` : ''}.</p>
      </Section>
    </LegalLayout>
  );
}
