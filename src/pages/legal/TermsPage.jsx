import { Link } from 'react-router-dom';
import LegalLayout, { Section } from '../../components/LegalLayout';
import { useSiteInfo } from '../../utils/siteInfo';
import { LEGAL_UPDATED } from '../../utils/legal';

export default function TermsPage() {
  const site = useSiteInfo();
  const contact = site.email ? <a href={`mailto:${site.email}`}>{site.email}</a> : <Link to="/contact">our Contact page</Link>;

  return (
    <LegalLayout
      title="Terms & Conditions"
      updated={LEGAL_UPDATED}
      intro={`These terms are an agreement between you and ${site.company} ("we", "us"), which runs ${site.brand}. By creating an account or using ${site.brand}, you agree to them. If you don't agree, please don't use the service.`}
    >
      <Section title="1. What InvoiceX is">
        <p>{site.brand} is an online tool for creating, saving and downloading invoices and quotations, including GST invoices. It helps you prepare documents; it is not accounting, legal or tax advice, and it does not file anything with the GST portal or any authority for you.</p>
      </Section>

      <Section title="2. Your account">
        <ul>
          <li>You must be at least 18 years old and able to enter into a contract, or use {site.brand} on behalf of a business that has authorised you.</li>
          <li>Give accurate details and keep your email address up to date, because we use it for password resets, receipts and important notices.</li>
          <li>Keep your password safe. You are responsible for activity on your account. Tell us at once if you think someone else has accessed it.</li>
          <li>One account is for one person or business. Don't share logins or create multiple accounts to get around plan limits or offers.</li>
        </ul>
      </Section>

      <Section title="3. Your documents and data">
        <ul>
          <li>The invoices, quotations, client details, logos and other content you add belong to you. You give us permission to store and process them only to run the service for you.</li>
          <li><strong>You are responsible for your documents</strong>: the amounts, tax rates, GSTIN, HSN/SAC codes, invoice numbering and anything else on them, and for meeting the tax and legal rules that apply to your business. Please check every document before you send it.</li>
          <li>Only add personal details of your clients that you are allowed to use. How we handle that information is explained in our <Link to="/privacy">Privacy Policy</Link>.</li>
          <li>Keep your own copies of important documents. We take care to keep your data safe, but you should download anything you need for your records.</li>
        </ul>
      </Section>

      <Section title="4. Plans, payments and limits">
        <ul>
          <li>{site.brand} has a Free plan and paid plans. What each plan includes (templates, downloads every 30 days and other limits) is shown on our pricing section and in your account, and may change. If we reduce what your current paid plan includes, the change will apply from your next purchase.</li>
          <li>Paid plans are bought for one month at a time. <strong>They do not renew automatically</strong>: when a plan ends, your account moves to the Free plan until you buy again. Buying the same plan again before it ends adds another month.</li>
          <li>Prices are in Indian Rupees (INR). The amount you pay is shown before you confirm the payment.</li>
          <li>Payments are processed by Razorpay. We don't see or store your card, UPI or bank login details.</li>
          <li>Promo codes, gift codes and extras (such as extra downloads or templates) have no cash value, can't be exchanged or transferred, and may have an end date. We may withdraw a code that is being misused.</li>
          <li>Refunds follow our <Link to="/refund-policy">Refund &amp; Cancellation Policy</Link>.</li>
        </ul>
      </Section>

      <Section title="5. Acceptable use">
        <p>Don't use {site.brand} to:</p>
        <ul>
          <li>create fake, misleading or fraudulent invoices, or documents meant to evade tax;</li>
          <li>break any law, or infringe anyone's rights (including using logos or names you are not allowed to use);</li>
          <li>try to access other people's accounts or data, probe or attack the service, or get around plan limits;</li>
          <li>copy, resell or automate the service (for example with scripts or bots) without our written permission.</li>
        </ul>
        <p>We may suspend or close accounts that break these rules.</p>
      </Section>

      <Section title="6. Templates and our content">
        <p>The {site.brand} software, design and templates belong to us or our licensors. You may use the templates to create documents for your own business while you have access to them. You may not copy, sell or redistribute the templates themselves.</p>
      </Section>

      <Section title="7. Availability and changes">
        <p>We work to keep {site.brand} available and reliable, but we can't promise it will always be uninterrupted or error-free. We may improve, change or stop features. If we ever shut down the service, we will give reasonable notice so you can download your documents.</p>
      </Section>

      <Section title="8. Limitation of liability">
        <p>{site.brand} is provided "as is". To the extent the law allows, we are not liable for indirect or consequential losses, such as lost profits, lost business or tax penalties arising from documents you created. Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim.</p>
      </Section>

      <Section title="9. Closing your account">
        <p>You can stop using {site.brand} at any time. To have your account and data deleted, contact us at {contact}. We may suspend or close an account that breaks these terms, and will tell you why unless the law prevents us.</p>
      </Section>

      <Section title="10. Changes to these terms">
        <p>We may update these terms. If a change is significant, we'll tell you by email or in the app before it takes effect. Continuing to use {site.brand} after that means you accept the updated terms.</p>
      </Section>

      <Section title="11. Governing law">
        <p>These terms are governed by the laws of India. Disputes will be handled by the courts {site.city ? `in ${site.city}` : 'of India'}.</p>
      </Section>

      <Section title="12. Contact">
        <p>Questions about these terms? Write to {contact}{site.address ? `, or post to ${site.company}, ${site.address}` : ''}.</p>
      </Section>
    </LegalLayout>
  );
}
