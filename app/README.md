# NCR Studio

Non-conformity reports for EMDEP: create, import and export the official Excel report.
It is a static website: no server code, no database, no build step.

## Put it online (free)

**Netlify Drop (easiest)**
1. Open https://app.netlify.com/drop
2. Drag this `app` folder onto the page.
3. Create a free account when asked (otherwise the site is temporary), then share the link.

Cloudflare Pages, GitHub Pages or any web server also work: upload the content of this folder.
Use HTTPS, which these services provide by default.

## Before you share the link

- The site is public. It contains the blank report template, the EMDEP logo and the product and equipment lists.
  Check that your company allows this, or host it on an internal server or behind a password.
- Each person's reports stay in their own browser. Nobody else sees them and nothing is uploaded.
- Clearing browser data deletes the reports: use **Settings > Download backup** regularly.
- To share a report, send the downloaded Excel file; the other person drags it into the app.

## Files

| File | Content |
|---|---|
| `js/excel.js` | Reading and writing the Excel report |
| `js/pdf.js` | PDF version of the report |
| `js/template.js` | The official Excel template (base64) |
| `js/app.js` | Screens and interactions |
| `js/store.js` | Browser storage and backup |
| `css/styles.css` | Light and dark design |

The report template holds 21 items at most.
