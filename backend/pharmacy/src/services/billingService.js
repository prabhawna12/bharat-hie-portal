/**
 * Billing: GST tax invoices for dispensed orders, PM-JAY claim preparation, free-scheme bills,
 * payments and invoice PDFs (stored encrypted).
 *
 * GST: retail MRP is GST-inclusive. taxable = MRP x qty / (1 + rate/100). Intra-state supply
 * splits tax equally into CGST + SGST; inter-state uses IGST. Rules must be validated by a
 * qualified tax professional before production use.
 */
const PDFDocument = require('pdfkit');
const db = require('../db');
const { audit } = require('../lib/audit');
const { badRequest, conflict, notFound } = require('../lib/errors');
const { nextNumber } = require('./orderService');
const storage = require('./storageService');
const { nhaTms } = require('../integrations');

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function lineTax(unitMrp, qty, rate, interState) {
  const gross = r2(unitMrp * qty);
  const taxable = r2(gross / (1 + rate / 100));
  const tax = r2(gross - taxable);
  const half = r2(tax / 2);
  return interState
    ? { gross, taxable, cgst: 0, sgst: 0, igst: tax }
    : { gross, taxable, cgst: half, sgst: r2(tax - half), igst: 0 };
}

async function createBill(req, { orderId, scheme = 'RETAIL', schemeName, pmjayBeneficiaryId, discount = 0, patientStateCode }) {
  const user = req.user;
  return db.tx(async (c) => {
    const o = (await c.query(`SELECT o.*, ph.state_code, ph.accepts_pmjay, p.pmjay_beneficiary_id AS patient_pmjay FROM orders o JOIN pharmacies ph ON ph.id=o.pharmacy_id JOIN patients p ON p.id=o.patient_id WHERE o.id=$1 FOR UPDATE OF o`, [orderId])).rows[0];
    if (!o) throw notFound('Order');
    if (o.pharmacy_id !== user.pharmacyId) throw badRequest('Order belongs to another pharmacy');
    if (!['READY', 'DELIVERED'].includes(o.status)) throw conflict('Invoices can only be generated after medicines are dispensed (READY or DELIVERED)');
    const exists = (await c.query('SELECT invoice_number FROM bills WHERE order_id=$1', [orderId])).rows[0];
    if (exists) throw conflict(`Invoice ${exists.invoice_number} already exists for this order`);
    if (scheme === 'PMJAY') {
      if (!o.accepts_pmjay) throw badRequest('This pharmacy is not empanelled for PM-JAY billing');
      pmjayBeneficiaryId = pmjayBeneficiaryId || o.patient_pmjay;
      if (!pmjayBeneficiaryId) throw badRequest('PM-JAY beneficiary ID is required');
    }
    if (scheme === 'FREE_SCHEME' && !schemeName) throw badRequest('Scheme name is required for free-scheme billing');

    const items = (await c.query(
      `SELECT d.*, m.name, m.strength, m.hsn_code, m.gst_rate, b.batch_number, b.expiry_date
         FROM dispensed_items d JOIN medicines m ON m.id=d.medicine_id JOIN stock_batches b ON b.id=d.batch_id
        WHERE d.order_id=$1 AND NOT d.returned`, [orderId])).rows;
    if (!items.length) throw conflict('No dispensed items found for this order');
    const interState = patientStateCode && patientStateCode !== o.state_code;
    let gross = 0; let taxable = 0; let cgst = 0; let sgst = 0; let igst = 0;
    const lines = items.map((it) => {
      const t = lineTax(it.unit_mrp, it.quantity, it.gst_rate, interState);
      gross += t.gross; taxable += t.taxable; cgst += t.cgst; sgst += t.sgst; igst += t.igst;
      return { ...it, ...t };
    });
    gross = r2(gross); discount = r2(Math.min(Number(discount) || 0, gross));
    const total = r2(gross - discount);
    const payable = scheme === 'RETAIL' ? total : 0;
    const invoiceNumber = await nextNumber(c, 'invoice_number_seq', 'INV');
    const bill = (await c.query(
      `INSERT INTO bills (invoice_number, order_id, pharmacy_id, patient_id, district_id, scheme, scheme_name, pmjay_beneficiary_id,
          gross_amount, discount_amount, taxable_value, cgst_amount, sgst_amount, igst_amount, total_amount, amount_payable,
          payment_status, claim_status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [invoiceNumber, orderId, o.pharmacy_id, o.patient_id, o.district_id, scheme, schemeName || null, pmjayBeneficiaryId || null,
        gross, discount, r2(taxable), r2(cgst), r2(sgst), r2(igst), total, payable,
        payable > 0 ? 'UNPAID' : 'NOT_APPLICABLE', scheme === 'PMJAY' ? 'PREPARED' : 'NOT_APPLICABLE', user.id])).rows[0];
    for (const l of lines) {
      await c.query(
        `INSERT INTO bill_items (bill_id, medicine_id, batch_id, description, hsn_code, batch_number, expiry_date, quantity, unit_mrp, gst_rate, taxable_value, cgst_amount, sgst_amount, igst_amount, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [bill.id, l.medicine_id, l.batch_id, `${l.name} ${l.strength || ''}`.trim(), l.hsn_code, l.batch_number, l.expiry_date, l.quantity, l.unit_mrp, l.gst_rate, l.taxable, l.cgst, l.sgst, l.igst, l.gross]);
    }
    if (scheme === 'PMJAY') {
      const claim = { invoiceNumber, beneficiaryId: pmjayBeneficiaryId, amount: total, items: lines.map((l) => ({ name: l.name, qty: l.quantity, amount: l.gross })) };
      await c.query('UPDATE bills SET claim_payload=$2 WHERE id=$1', [bill.id, JSON.stringify(claim)]);
    }
    await audit({ req, action: 'BILL_CREATED', entityType: 'bill', entityId: bill.id, districtId: o.district_id, details: { invoiceNumber, scheme, total } }, c);
    const pdf = await renderInvoicePdf(c, bill.id);
    const fileId = await storage.saveFile({ buffer: pdf, mimeType: 'application/pdf', originalName: `${invoiceNumber}.pdf`, kind: 'INVOICE', patientId: o.patient_id, pharmacyId: o.pharmacy_id, uploadedBy: user.id }, c);
    await c.query('UPDATE bills SET file_id=$2 WHERE id=$1', [bill.id, fileId]);
    return getBill(c, bill.id);
  });
}

async function getBill(c, id) {
  const q = c || db;
  const bill = (await q.query(
    `SELECT b.*, ph.name AS pharmacy_name, ph.gstin, ph.address AS pharmacy_address, ph.drug_license_number,
            p.full_name AS patient_name, p.mobile AS patient_mobile, o.order_number
       FROM bills b JOIN pharmacies ph ON ph.id=b.pharmacy_id JOIN patients p ON p.id=b.patient_id JOIN orders o ON o.id=b.order_id
      WHERE b.id=$1`, [id])).rows[0];
  if (!bill) throw notFound('Bill');
  bill.items = (await q.query('SELECT * FROM bill_items WHERE bill_id=$1 ORDER BY description', [id])).rows;
  bill.payments = (await q.query('SELECT id, amount, method, reference, created_at FROM payments WHERE bill_id=$1 ORDER BY created_at', [id])).rows;
  return bill;
}

async function renderInvoicePdf(c, billId) {
  const b = await getBill(c, billId);
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks = [];
  doc.on('data', (d) => chunks.push(d));
  const done = new Promise((res) => doc.on('end', res));
  const rs = (n) => `Rs. ${Number(n).toFixed(2)}`;
  doc.fontSize(16).fillColor('#0f5132').text(b.scheme === 'RETAIL' ? 'TAX INVOICE' : `TAX INVOICE - ${b.scheme === 'PMJAY' ? 'PM-JAY' : 'FREE SCHEME'}`, { align: 'center' });
  doc.moveDown(0.5).fontSize(10).fillColor('black');
  doc.text(b.pharmacy_name).text(b.pharmacy_address).text(`GSTIN: ${b.gstin || 'N/A'}   Drug Licence: ${b.drug_license_number}`);
  doc.moveDown(0.5).text(`Invoice: ${b.invoice_number}    Date: ${new Date(b.created_at).toLocaleDateString('en-IN')}    Order: ${b.order_number}`);
  doc.text(`Patient: ${b.patient_name}   Mobile: XXXXXX${b.patient_mobile.slice(-4)}`);
  if (b.scheme === 'PMJAY') doc.text(`PM-JAY Beneficiary ID: ${b.pmjay_beneficiary_id}   Claim status: ${b.claim_status}`);
  if (b.scheme === 'FREE_SCHEME') doc.text(`Scheme: ${b.scheme_name}`);
  doc.moveDown();
  const cols = [40, 200, 250, 310, 345, 395, 445, 495];
  const head = ['Item', 'HSN', 'Batch', 'Qty', 'MRP', 'GST%', 'Tax', 'Amount'];
  let y = doc.y;
  doc.font('Helvetica-Bold'); head.forEach((h, i) => doc.text(h, cols[i], y, { width: 55 })); doc.font('Helvetica');
  y += 16;
  for (const it of b.items) {
    const row = [it.description, it.hsn_code, it.batch_number || '', String(it.quantity), it.unit_mrp.toFixed(2), String(it.gst_rate), (it.cgst_amount + it.sgst_amount + it.igst_amount).toFixed(2), it.line_total.toFixed(2)];
    row.forEach((v, i) => doc.text(v, cols[i], y, { width: i === 0 ? 155 : 55 }));
    y += 18;
  }
  doc.y = y + 10; doc.x = 40;
  doc.text(`Taxable value: ${rs(b.taxable_value)}`).text(`CGST: ${rs(b.cgst_amount)}   SGST: ${rs(b.sgst_amount)}   IGST: ${rs(b.igst_amount)}`);
  doc.text(`Gross (MRP, GST incl.): ${rs(b.gross_amount)}   Discount: ${rs(b.discount_amount)}`);
  doc.font('Helvetica-Bold').text(`Invoice total: ${rs(b.total_amount)}   Payable by patient: ${rs(b.amount_payable)}`).font('Helvetica');
  doc.moveDown().fontSize(8).fillColor('#555').text('Computer-generated invoice from Bharat HIE Pharmacy Module. Scheme claims are subject to payer adjudication. PM-JAY live submission to NHA TMS is pending integration.');
  doc.end();
  await done;
  return Buffer.concat(chunks);
}

async function recordPayment(req, billId, { amount, method, reference, clientRef }) {
  return db.tx(async (c) => {
    if (clientRef) {
      const dup = (await c.query('SELECT id FROM payments WHERE client_ref=$1', [clientRef])).rows[0];
      if (dup) return getBill(c, billId);
    }
    const b = (await c.query('SELECT * FROM bills WHERE id=$1 FOR UPDATE', [billId])).rows[0];
    if (!b) throw notFound('Bill');
    if (b.pharmacy_id !== req.user.pharmacyId) throw badRequest('Bill belongs to another pharmacy');
    if (b.scheme !== 'RETAIL') throw conflict('Scheme bills are not paid by the patient');
    const due = r2(b.amount_payable - b.amount_paid);
    if (amount > due) throw badRequest(`Amount exceeds balance due (Rs. ${due.toFixed(2)})`);
    await c.query('INSERT INTO payments (bill_id, amount, method, reference, received_by, client_ref) VALUES ($1,$2,$3,$4,$5,$6)', [billId, amount, method, reference || null, req.user.id, clientRef || null]);
    const paid = r2(b.amount_paid + amount);
    await c.query('UPDATE bills SET amount_paid=$2, payment_status=$3 WHERE id=$1', [billId, paid, paid >= b.amount_payable ? 'PAID' : 'PARTIAL']);
    await audit({ req, action: 'PAYMENT_RECORDED', entityType: 'bill', entityId: billId, districtId: b.district_id, details: { amount, method } }, c);
    return getBill(c, billId);
  });
}

async function submitClaim(req, billId) {
  const b = await db.one('SELECT * FROM bills WHERE id=$1', [billId]);
  if (!b) throw notFound('Bill');
  if (b.pharmacy_id !== req.user.pharmacyId) throw badRequest('Bill belongs to another pharmacy');
  if (b.scheme !== 'PMJAY') throw badRequest('Only PM-JAY bills have claims');
  if (!['PREPARED', 'PENDING_INTEGRATION'].includes(b.claim_status)) throw conflict(`Claim is already ${b.claim_status}`);
  let status; let ref = null; let result;
  try {
    result = await nhaTms.submitClaim(b);
    status = 'SUBMITTED'; ref = result.claimReference;
  } catch (e) {
    if (e.code !== 'PENDING_INTEGRATION') throw e;
    status = 'PENDING_INTEGRATION'; result = { pending: true, message: e.message };
  }
  await db.query('UPDATE bills SET claim_status=$2, claim_reference=$3 WHERE id=$1', [billId, status, ref]);
  await audit({ req, action: 'PMJAY_CLAIM_SUBMIT', entityType: 'bill', entityId: billId, districtId: b.district_id, details: { status, ref, mock: !!result.mock } });
  return { claimStatus: status, claimReference: ref, ...result };
}

module.exports = { createBill, getBill, recordPayment, submitClaim, lineTax };
