// _dad-hat-fulfillment.js
// Self-fulfillment for products flagged `fulfillment: 'manual'` (e.g. the Dad hat).
// These orders do NOT touch Printful. Instead we:
//   1) append a row to the "Dad Hat Fulfillment" tab in the accounting spreadsheet, and
//   2) email Mike the order details so he can ship it by hand.
// Uses the same Google service account + accounting sheet already configured in Vercel,
// so no new env vars are required.

const { google } = require('googleapis');
const nodemailer = require('nodemailer');

const SHEET_ID = process.env.ACCOUNTING_SHEET_ID;
const TAB_NAME = 'Dad Hat Fulfillment';
const NOTIFY_TO = 'yetipoopskiwax@gmail.com';
const HEADER = [
  'Order Date (UTC)', 'Stripe Session', 'Customer', 'Email', 'Phone',
  'Ship To', 'Items', 'Qty', 'Order Total', 'Status',
];

function getSheets() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

// Create the "Dad Hat Fulfillment" tab + header row if it doesn't exist yet.
async function ensureTab(sheets) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
  const exists = (meta.data.sheets || []).some(s => s.properties.title === TAB_NAME);
  if (exists) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] },
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [HEADER] },
  });
}

async function appendRow(row) {
  if (!SHEET_ID) throw new Error('ACCOUNTING_SHEET_ID not set');
  const sheets = getSheets();
  await ensureTab(sheets);
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB_NAME}!A:J`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
}

async function emailMike({ subject, html }) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return;
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  await transporter.sendMail({
    from: `"Yeti Poop Ski Wax" <${process.env.GMAIL_USER}>`,
    to: NOTIFY_TO,
    subject,
    html,
  });
}

// Entry point called from the webhook for the manual-fulfillment items in an order.
// `getProductInfo(productId, variantId)` -> { title, variantTitle } is passed in from the webhook.
async function handleManualFulfillment({ session, shipping, customer, items, getProductInfo }) {
  const addr = shipping.address || {};
  const name = shipping.name || customer?.name || 'Customer';
  const email = customer?.email || '';
  const phone = customer?.phone || shipping?.phone || '';

  const shipTo = [
    name,
    [addr.line1, addr.line2].filter(Boolean).join(' '),
    [addr.city, addr.state, addr.postal_code].filter(Boolean).join(', '),
    addr.country || '',
  ].filter(Boolean).join(' | ');

  const lines = items.map(it => {
    const info = getProductInfo(it.productId, it.variantId);
    const label = info.title + (info.variantTitle ? ` — ${info.variantTitle}` : '');
    return { label, qty: it.quantity || 1 };
  });

  const itemsStr = lines.map(l => `${l.label} x${l.qty}`).join('; ');
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const orderTotal = ((session.amount_total || 0) / 100).toFixed(2);
  const dateUtc = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  // 1) Log to the sheet (throws on failure so the webhook can alert)
  await appendRow([
    dateUtc, session.id, name, email, phone, shipTo, itemsStr, totalQty, orderTotal, 'NEW',
  ]);

  // 2) Email Mike
  const rows = lines
    .map(l => `<tr><td style="padding:4px 16px 4px 0;">${l.label}</td><td style="padding:4px 0;">x${l.qty}</td></tr>`)
    .join('');
  const html = `
    <div style="font-family:sans-serif;max-width:600px;color:#222;">
      <h2 style="margin:0 0 4px;">New Dad hat order — ship manually</h2>
      <p style="margin:0 0 16px;color:#666;">Self-fulfilled order (not sent to Printful).</p>
      <table style="border-collapse:collapse;margin-bottom:16px;">${rows}</table>
      <p style="margin:0 0 4px;"><strong>Ship to:</strong> ${name}</p>
      <p style="margin:0 0 4px;">${[addr.line1, addr.line2].filter(Boolean).join(' ')}</p>
      <p style="margin:0 0 4px;">${[addr.city, addr.state, addr.postal_code].filter(Boolean).join(', ')} ${addr.country || ''}</p>
      <p style="margin:0 0 16px;">${email}${phone ? ' · ' + phone : ''}</p>
      <p style="margin:0 0 4px;"><strong>Order total:</strong> $${orderTotal}</p>
      <p style="margin:0;color:#888;font-size:12px;">Stripe session: ${session.id}</p>
      <p style="margin:8px 0 0;color:#888;font-size:12px;">Logged to the "Dad Hat Fulfillment" tab in the accounting sheet.</p>
    </div>`;

  await emailMike({ subject: `New Dad hat order — ${name} — $${orderTotal}`, html });
}

module.exports = { handleManualFulfillment };
