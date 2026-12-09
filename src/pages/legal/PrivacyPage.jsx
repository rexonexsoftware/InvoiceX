import { Link } from 'react-router-dom';
import LegalLayout, { Section } from '../../components/LegalLayout';
import { useSiteInfo } from '../../utils/siteInfo';
import { LEGAL_UPDATED } from '../../utils/legal';

export default function PrivacyPage() {
  const site = useSiteInfo();
  const contact = site.email ? <a href={`mailto:${site.email}`}>{site.email}</a> : <Link to="/contact">our Contact page</Link>;

  return (
    <LegalLayout
      title="Privacy Policy"
      updated={LEGAL_UPDATED}
      intro={`This policy explains what information ${site.company} ("we") collects when you use ${site.brand}, why, and the choices you have. We follow India's Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.`}
    >
      <Section title="1. What we collect">
        <ul>
          <li><strong>Account details</strong>: your name, email address and password (stored only in scrambled, hashed form). If you sign in with Google, we receive your name and email address from Google.</li>
          <li><strong>Business details</strong> you add: business name, address, GSTIN, phone, bank details, logo, signature, document defaults and numbering.</li>
          <li><strong>Your documents</strong>: invoices, quotations and drafts, including the details of your clients that you enter (such as name, address, GSTIN, email and phone).</li>
          <li><strong>Payments</strong>: the plan, amount, coupon and Razorpay payment and order IDs. Your card, UPI or bank details are handled by Razorpay; we never see or store them.</li>
          <li><strong>Usage and security records</strong>: sign-in times, IP address and browser type, downloads (used for plan limits), and actions such as password changes.</li>
          <li><strong>Messages</strong>: support requests you send us, and your email address if you join our newsletter.</li>
        </ul>
      </Section>

      <Section title="2. Why we use it">
        <ul>
          <li>To run your account and the service: saving your documents, applying your plan, counting downloads.</li>
          <li>To process payments, send receipts and handle refunds.</li>
          <li>To send emails you need: email confirmation, password resets, receipts and important account notices.</li>
          <li>To keep {site.brand} secure: detecting misuse, preventing fraud, and investigating problems.</li>
          <li>To answer your support requests, and to send newsletters only if you signed up for them (you can unsubscribe at any time).</li>
          <li>To meet legal duties, such as keeping payment records for tax purposes.</li>
        </ul>
        <p>We do not sell your personal data, and we do not use your documents or your clients' details for advertising.</p>
      </Section>

      <Section title="3. Your clients' information">
        <p>When you add client details to a document, you decide what goes in, and we store and process it only to provide {site.brand} to you. Please add only information you are allowed to use for billing.</p>
      </Section>

      <Section title="4. Who we share it with">
        <p>Only with service providers we need to run {site.brand}, and only what they need:</p>
        <ul>
          <li><strong>Razorpay</strong>, to process payments and refunds;</li>
          <li><strong>Google</strong>, if you choose to sign in with Google;</li>
          <li>our <strong>email delivery provider</strong>, to send account emails;</li>
          <li>our <strong>hosting and database provider</strong>, where the service and your data are stored.</li>
        </ul>
        <p>We may also share information if the law requires it, for example in response to a valid order from a government authority or court.</p>
      </Section>

      <Section title="5. Cookies and browser storage">
        <p>We use your browser's storage to keep you signed in, remember your settings (such as the light or dark theme) and keep the document you are working on. We don't use advertising or tracking cookies. The Google sign-in and Razorpay checkout services load their own scripts, covered by their own privacy policies.</p>
      </Section>

      <Section title="6. How long we keep it">
        <p>We keep your account data and documents while your account is open. When you delete your account (or ask us to), we delete your documents and personal data straight away, except records of plan payments and their GST invoices, which we keep for as long as tax and accounting laws require.</p>
      </Section>

      <Section title="7. Security">
        <p>We protect your data with measures such as hashed passwords, access checks so each customer can only see their own data, encrypted connections (HTTPS) and one-time links that expire for password resets. No system is perfectly secure, so please use a strong password and keep it private.</p>
      </Section>

      <Section title="8. Your rights">
        <p>Under the Digital Personal Data Protection Act, 2023, you can ask us to:</p>
        <ul>
          <li>tell you what personal data we hold about you and how it is used (you can also download a copy of all of it yourself from Account → Your data);</li>
          <li>correct or update it (most details can be changed in your Account page);</li>
          <li>delete your account and personal data (you can do this yourself from Account → Your data);</li>
          <li>withdraw consent you have given, for example to newsletters;</li>
          <li>nominate someone to exercise these rights for you.</li>
        </ul>
        <p>To make a request or raise a complaint, write to {contact}. We will reply as soon as we can, and in any case within 30 days. If you're not satisfied, you may complain to the Data Protection Board of India.</p>
      </Section>

      <Section title="9. Children">
        <p>{site.brand} is meant for businesses and is not for anyone under 18. We don't knowingly collect data from children.</p>
      </Section>

      <Section title="10. Changes">
        <p>If we change this policy in a significant way, we'll tell you by email or in the app. The date at the top shows when it was last updated.</p>
      </Section>

      <Section title="11. Contact">
        <p>{site.company}{site.address ? `, ${site.address}` : ''}. Email: {contact}{site.phone ? `. Phone: ${site.phone}` : ''}.</p>
      </Section>
    </LegalLayout>
  );
}
