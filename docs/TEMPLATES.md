# Writing InvoiceX templates

An uploaded template is two files, `template.html` and `styles.css`, uploaded from **Admin → Templates → Add Template**. The live preview in that form shows the template with sample data and warns about unknown placeholders before you save.

## Rules

- **Scope all CSS under one root class** that is unique to the template, for example `.ixa { ... }` and `.ixa-table td { ... }`. Templates are rendered inside the app page, so a bare `table { }` or `body { }` rule would restyle the whole app.
- No `<script>`, `<iframe>`, `<link>`, `<meta>`, inline event handlers (`onclick=`) or `javascript:` URLs. The server rejects them.
- Design for A4 at 794px wide. Use flexbox and tables. Avoid `background-clip: text`, `backdrop-filter` and CSS filters, because PDF export (html2canvas) can't draw them.
- Fonts: `Inter` and `Poppins` are available. For serif text use `Georgia, 'Times New Roman', serif`.
- Multi-line values (addresses, bank details, terms) need `white-space: pre-line`.

## Syntax

| Syntax | Meaning |
|---|---|
| `{{ company.name }}` | Insert a value |
| `{% if has_discount %} … {% endif %}` | Show the block only if the value is truthy |
| `{% for item in items %} … {% endfor %}` | Repeat for each line item |
| `{% if item.description %} … {% endif %}` | Item conditions work inside a loop |

There is no `else`, and `if` blocks can't be nested outside a loop. Use the ready-made flags below instead.

## Placeholders

**Document**

| Placeholder | Example |
|---|---|
| `doc_title` | Tax Invoice, Invoice or Quotation |
| `doc_type` | Invoice or Quotation |
| `invoice_number` | INV-2026-042 |
| `invoice_date` | 06 Dec 2026 |
| `due_label` / `due_date` | "Due Date" or "Valid Until" plus the date (for quotations this is the validity date) |
| `valid_until` | 21 Dec 2026 |
| `place_of_supply` | 29-Karnataka |
| `payment_terms` | Net 30 days |
| `status` | Issued |

**Parties:** `company.name`, `company.address`, `company.phone`, `company.email`, `company.website`, `company.gstNumber`, `company.state`, `company.bankDetails`, `company.logo` (an image URL: `<img src="{{ company.logo }}">`).
Client: `client.name`, `client.companyName`, `client.address`, `client.shippingAddress`, `client.phone`, `client.email`, `client.gstNumber`, `client.state`.

**Money** (already formatted, e.g. `₹ 77,290.00`): `subtotal`, `discount`, `taxable_amount`, `tax`, `cgst`, `sgst`, `igst`, `cess`, `shipping`, `other_charges`, `round_off`, `grand_total`, `amount_paid`, `balance_due`, `amount_in_words`, `tax_rate`.

**UPI payment QR** (only on invoices in ₹ that still have a balance, when the business has saved a UPI ID): `upi_qr` (an image source, use as `<img src="{{ upi_qr }}">`), `upi_id`, `upi_amount` (the balance, formatted). Wrap it in `{% if has_upi_qr %}`. If a template does not use `upi_qr`, InvoiceX adds a small QR block at the end of the invoice by itself.

**Flags** (true/false, for `{% if %}`): `is_invoice`, `is_quotation`, `gst_enabled`, `show_cgst_sgst` (same-state sale), `show_igst` (inter-state sale), `has_discount`, `has_cess`, `has_shipping`, `has_other_charges`, `has_round_off`, `has_payment`, `has_upi_qr`.

**Text:** `notes`, `terms`, `signature`.

**Line items** (inside `{% for item in items %}`):

| Placeholder | Meaning |
|---|---|
| `item.index_1` | 1, 2, 3, … |
| `item.name`, `item.description` | Item name and description |
| `item.hsn` | HSN/SAC code |
| `item.quantity` | Quantity |
| `item.price` | Unit rate |
| `item.discount`, `item.has_discount` | Item discount and its flag |
| `item.taxable` | Taxable value (quantity × rate − discount) |
| `item.tax`, `item.tax_amount` | GST rate (e.g. 18%) and GST amount |
| `item.amount` | Line amount before GST |
| `item.total` | Line amount including GST |

The data is built in `src/utils/templateData.js`. It's the single source used by the invoice screen, the editor, thumbnails and the admin preview.

## Shipping templates with the code

Put the files in `public/templates/<id>/<version>/` together with a `meta.json` (name, type, tag, description, `min_plan_tier`). Then register them on any server:

```bash
ADMIN_EMAIL=<superadmin email> ADMIN_PASSWORD=<password> node scripts/register-templates.mjs [http://localhost:5050] [template-id ...]
```

`min_plan_tier`: 0 = Free, 1 = Basic, 2 = Pro, 3 = Enterprise.
