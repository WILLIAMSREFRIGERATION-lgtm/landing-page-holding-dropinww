# Williams Refrigeration — Product Launch Landing Pages (Nov 2026)

## Run locally

1. Unzip the folder anywhere.
2. **Windows:** double-click `start-local-server.bat`. It opens http://localhost:8765/ in your browser (needs Python or Node.js).
   **macOS / Linux:** run `sh start-local-server.sh`, then open http://localhost:8765/.
3. No Python or Node? Double-click `index.html`. The pages still open; only the analytics and form endpoint need a real web server.

`index.html` is a local start page that links to both landing pages and to sample campaign links for testing UTM capture.

| Page | File | Suggested live URL |
|---|---|---|
| Hot & Cold Holding Cabinets | `holding-cabinets.html` | `https://www.williamsrefrigeration.co.in/holding-cabinets` |
| Serveline Drop-In Series | `drop-in-series.html` | `https://www.williamsrefrigeration.co.in/drop-in-series` |

Shared files: `assets/css/williams.css` (brand colours), `assets/js/campaign-tracking.js`, `assets/img/…` (taken from the two catalogue PDFs).
Upload the whole `landing-pages` folder so the relative paths keep working.

## 1. Before going live

In the `<head>` of **each** page, edit `window.WR_CONFIG`:

| Key | What to put |
|---|---|
| `gtmId` | Your Google Tag Manager container, e.g. `GTM-AB12CD3` (recommended) |
| `ga4Id` | GA4 Measurement ID `G-…`. Used only if `gtmId` is left as the placeholder |
| `formEndpoint` | URL that accepts a JSON POST and creates the lead in GrowSmart ERP / CRM. Leave it empty and the form opens a pre-filled email to `salesEmail` instead |
| `salesEmail` | Inbox for enquiries (the two catalogues give different addresses: `.co.in` and `.in`. Confirm which one is correct) |

Search both HTML files for `VERIFY`, which marks catalogue figures that need checking before launch.

## 2. Email links (UTM)

Base pattern: `?utm_source=email&utm_medium=email_campaign&utm_campaign=product_launch_nov2026&utm_content=<product>_<audience>`

| Audience | Holding Cabinets `utm_content` | Drop-In `utm_content` |
|---|---|---|
| Kitchen consultants | `holding_consultants` | `dropin_consultants` |
| Architects | `holding_architects` | `dropin_architects` |
| Hoteliers | `holding_hoteliers` | `dropin_hoteliers` |
| Dealers | `holding_dealers` | `dropin_dealers` |

Example:
`https://www.williamsrefrigeration.co.in/holding-cabinets?utm_source=email&utm_medium=email_campaign&utm_campaign=product_launch_nov2026&utm_content=holding_consultants`

The script reads the audience suffix (`_consultants`, `_architects`, `_hoteliers`, …), sends it as `campaign_segment` and pre-selects the **I am a** field on the form.
For recipient-level tracking, use your email platform's own per-recipient click tracking. Never put names or emails in the URL.

## 3. Events sent to the dataLayer / GA4

| Event | When | Key parameters |
|---|---|---|
| `enquiry_click` | Any "Enquire / Request a quote" button | `cta_location` |
| `product_enquiry_click` | "Enquire about <product>" | `product_name` |
| `spec_view` | A specification table is opened (Drop-In) | `product_name` |
| `spec_jump`, `range_jump`, `category_click`, `category_filter`, `cross_sell_click`, `catalogue_request` | Navigation interest | `cta_location`, `category` |
| `contact_click` | Phone / email links | `contact_method` |
| `section_view` | Range, products, specs, enquiry sections seen | `section` |
| `enquiry_form_start` | First field focused | – |
| `generate_lead` | Form submitted | `products_of_interest`, `audience_segment`, `project_stage` |

Every event also carries `product_line` (`holding_cabinets` / `drop_in_series`), `campaign`, `source`, `medium`, `content` and `campaign_segment`. No personal data goes to analytics.

**GTM setup:** create one *Custom Event* trigger with regex `^(enquiry_click|product_enquiry_click|spec_view|contact_click|section_view|enquiry_form_start|generate_lead|catalogue_request|cross_sell_click|category_filter)$`, plus a GA4 Event tag with Event Name `{{Event}}` and the parameters above as Data Layer Variables. In GA4, mark `generate_lead` as a key event and register `product_line`, `product_name`, `campaign_segment` and `audience_segment` as custom dimensions.

## 4. Form → GrowSmart ERP

The form posts this JSON to `formEndpoint`:

```json
{ "name": "", "company": "", "designation": "", "audience": "", "phone": "", "email": "",
  "city": "", "quantity": "", "project_stage": "", "message": "", "consent": "yes",
  "products": ["Frost Top", "Cold Well"],
  "utm_source": "email", "utm_medium": "email_campaign", "utm_campaign": "product_launch_nov2026",
  "utm_content": "dropin_consultants", "campaign_segment": "consultant",
  "product_line": "drop_in_series", "landing_page": "…", "referrer": "", "submitted_at": "…" }
```

Map `product_line`, `products` and `utm_content` to lead fields so every enquiry can be traced to its product and campaign, then assigned to Sales.
