/**
 * Orders, inventory, purchase orders and billing.
 */
const router = require('express').Router();
const db = require('../db');
const { validate, z, s } = require('../lib/validate');
const { requireRole } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const { badRequest, forbidden, notFound, conflict } = require('../lib/errors');
const orders = require('../services/orderService');
const inventory = require('../services/inventoryService');
const billing = require('../services/billingService');
const storage = require('../services/storageService');
const consent = require('../services/consentService');

// -------------------------------------------------------------------- Orders
function orderScope(u, startIdx = 1) {
  const i = startIdx;
  if (u.role === 'citizen') return { sql: `o.patient_id=$${i}`, param: u.patientId };
  if (u.role === 'doctor') return { sql: `rx.doctor_id=$${i}`, param: u.doctorId };
  if (u.role === 'pharmacist') return { sql: `o.pharmacy_id=$${i}`, param: u.pharmacyId };
  if (u.role === 'officer') return { sql: `o.district_id=$${i}`, param: u.districtId };
  throw forbidden();
}

router.post('/orders', requireRole('citizen', 'doctor'), validate(z.object({
  prescriptionId: s.uuid, pharmacyId: s.uuid, deliveryMode: z.enum(['PICKUP', 'HOME_DELIVERY']).default('PICKUP'),
  clientRef: s.uuid.optional(), patientConsent: z.boolean().optional(),
})), async (req, res) => {
  const o = await orders.createOrder(req, req.body);
  res.status(o.duplicate ? 200 : 201).json(o);
});

router.get('/orders', async (req, res) => {
  const sc = orderScope(req.user);
  const status = req.query.status && /^[A-Z]+$/.test(req.query.status) ? req.query.status : null;
  const q = (req.query.q || '').toString().slice(0, 50);
  const rows = await db.many(
    `SELECT o.id, o.order_number, o.status, o.delivery_mode, o.created_at, o.updated_at, o.version, o.rejection_reason, o.cancellation_reason,
            rx.rx_number, rx.source AS rx_source, rx.verification_status, rx.id AS prescription_id,
            p.full_name AS patient_name, ph.name AS pharmacy_name, d.name AS district,
            (SELECT invoice_number FROM bills b WHERE b.order_id=o.id) AS invoice_number,
            (SELECT id FROM bills b WHERE b.order_id=o.id) AS bill_id
       FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id JOIN patients p ON p.id=o.patient_id
       JOIN pharmacies ph ON ph.id=o.pharmacy_id JOIN districts d ON d.id=o.district_id
      WHERE ${sc.sql} AND ($2::text IS NULL OR o.status=$2)
        AND ($3 = '' OR o.order_number ILIKE '%'||$3||'%' OR p.full_name ILIKE '%'||$3||'%' OR rx.rx_number ILIKE '%'||$3||'%')
      ORDER BY o.created_at DESC LIMIT 300`, [sc.param, status, q]);
  res.json(rows);
});

router.get('/orders/:id', async (req, res) => {
  const sc = orderScope(req.user, 2);
  const o = await db.one(
    `SELECT o.*, rx.rx_number, rx.source AS rx_source, rx.verification_status, rx.valid_until, p.full_name AS patient_name, ph.name AS pharmacy_name, ph.address AS pharmacy_address, ph.phone AS pharmacy_phone
       FROM orders o JOIN prescriptions rx ON rx.id=o.prescription_id JOIN patients p ON p.id=o.patient_id JOIN pharmacies ph ON ph.id=o.pharmacy_id
      WHERE o.id=$1 AND ${sc.sql}`, [req.params.id, sc.param]);
  if (!o) throw notFound('Order');
  o.history = await db.many(`SELECT h.from_status, h.to_status, h.reason, h.actor_role, h.created_at, u.full_name AS changed_by_name FROM order_status_history h LEFT JOIN users u ON u.id=h.changed_by WHERE order_id=$1 ORDER BY h.id`, [o.id]);
  o.items = await db.many(`SELECT pi.id, pi.medicine_name, pi.dosage, pi.frequency, pi.duration_days, pi.quantity, pi.medicine_id, m.schedule FROM prescription_items pi LEFT JOIN medicines m ON m.id=pi.medicine_id WHERE pi.prescription_id=$1`, [o.prescription_id]);
  o.dispensed = await db.many(`SELECT d.quantity, d.unit_mrp, d.returned, m.name AS medicine, b.batch_number, b.expiry_date FROM dispensed_items d JOIN medicines m ON m.id=d.medicine_id JOIN stock_batches b ON b.id=d.batch_id WHERE d.order_id=$1`, [o.id]);
  if (req.user.role === 'pharmacist') {
    const meds = o.items.filter((i) => i.medicine_id).map((i) => i.medicine_id);
    o.availability = meds.length ? await inventory.availability(o.pharmacy_id, meds) : {};
    o.consentActive = await consent.hasConsent({ patientId: o.patient_id, granteeType: 'PHARMACY', granteeId: o.pharmacy_id, purpose: 'PRESCRIPTION_FULFILMENT' });
  }
  res.json(o);
});

router.post('/orders/:id/status', validate(z.object({
  status: z.enum(['ACCEPTED', 'READY', 'DELIVERED', 'REJECTED', 'CANCELLED']), reason: s.text(300).optional(), version: z.coerce.number().int().optional(),
})), async (req, res) => {
  if (!['citizen', 'doctor', 'pharmacist'].includes(req.user.role)) throw forbidden();
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw notFound('Order');
  res.json(await orders.transition(req, req.params.id, req.body));
});

// ----------------------------------------------------------------- Inventory
const pharmacistOnly = requireRole('pharmacist');

router.get('/inventory/batches', pharmacistOnly, async (req, res) => {
  const q = (req.query.q || '').toString().slice(0, 60);
  const filter = req.query.filter || 'all'; // all | expiring | expired | instock
  const rows = await db.many(
    `SELECT b.id, b.batch_number, b.mfg_date, b.expiry_date, b.quantity_received, b.quantity_available, b.purchase_price, b.mrp, b.supplier_name, b.received_at, b.written_off_at,
            m.id AS medicine_id, m.name AS medicine, m.strength, m.schedule, c.name AS category,
            (b.expiry_date - CURRENT_DATE) AS days_to_expiry
       FROM stock_batches b JOIN medicines m ON m.id=b.medicine_id LEFT JOIN medicine_categories c ON c.id=m.category_id
      WHERE b.pharmacy_id=$1 AND ($2 = '' OR m.name ILIKE '%'||$2||'%' OR b.batch_number ILIKE '%'||$2||'%')
        AND CASE $3 WHEN 'expiring' THEN b.expiry_date > CURRENT_DATE AND b.expiry_date <= CURRENT_DATE + 90 AND b.quantity_available > 0
                    WHEN 'expired' THEN b.expiry_date <= CURRENT_DATE AND b.quantity_available > 0
                    WHEN 'instock' THEN b.quantity_available > 0 ELSE true END
      ORDER BY m.name, b.expiry_date`, [req.user.pharmacyId, q, filter]);
  res.json(rows);
});

/** Stock summary per medicine with min level, low-stock flag and reorder suggestion. */
router.get('/inventory/summary', pharmacistOnly, async (req, res) => {
  const rows = await db.many(
    `SELECT m.id AS medicine_id, m.name, m.strength, m.schedule, m.mrp, m.ceiling_price, c.name AS category,
            COALESCE(sl.min_stock_level, 0) AS min_stock_level, COALESCE(sl.reorder_quantity, 0) AS reorder_quantity,
            COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL), 0)::int AS available,
            COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date <= CURRENT_DATE), 0)::int AS expired_qty,
            MIN(b.expiry_date) FILTER (WHERE b.quantity_available > 0 AND b.expiry_date > CURRENT_DATE) AS next_expiry,
            COALESCE((SELECT SUM(-t.quantity) FROM inventory_transactions t WHERE t.pharmacy_id=$1 AND t.medicine_id=m.id AND t.txn_type='DISPENSE' AND t.created_at > now() - interval '30 days'),0)::int AS dispensed_30d
       FROM medicines m LEFT JOIN medicine_categories c ON c.id=m.category_id
       LEFT JOIN stock_levels sl ON sl.medicine_id=m.id AND sl.pharmacy_id=$1
       LEFT JOIN stock_batches b ON b.medicine_id=m.id AND b.pharmacy_id=$1
      WHERE m.is_active AND (sl.pharmacy_id IS NOT NULL OR b.id IS NOT NULL)
      GROUP BY m.id, c.name, sl.min_stock_level, sl.reorder_quantity ORDER BY m.name`, [req.user.pharmacyId]);
  for (const r of rows) {
    r.low_stock = r.available <= r.min_stock_level;
    // Suggest enough for ~30 days of demand plus the minimum level, at least the configured reorder quantity.
    r.suggested_reorder = r.low_stock ? Math.max(r.reorder_quantity, r.min_stock_level * 2 - r.available, r.dispensed_30d + r.min_stock_level - r.available) : 0;
  }
  res.json(rows);
});

router.get('/inventory/alerts', pharmacistOnly, async (req, res) => {
  const pid = req.user.pharmacyId;
  const expiring = await db.many(
    `SELECT b.id, b.batch_number, b.expiry_date, b.quantity_available, m.name AS medicine, (b.expiry_date - CURRENT_DATE) AS days_left
       FROM stock_batches b JOIN medicines m ON m.id=b.medicine_id
      WHERE b.pharmacy_id=$1 AND b.quantity_available>0 AND b.written_off_at IS NULL AND b.expiry_date <= CURRENT_DATE + 90 ORDER BY b.expiry_date`, [pid]);
  const low = await db.many(
    `SELECT m.name AS medicine, sl.min_stock_level, COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0)::int AS available
       FROM stock_levels sl JOIN medicines m ON m.id=sl.medicine_id LEFT JOIN stock_batches b ON b.medicine_id=sl.medicine_id AND b.pharmacy_id=sl.pharmacy_id
      WHERE sl.pharmacy_id=$1 GROUP BY m.name, sl.min_stock_level HAVING COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date > CURRENT_DATE AND b.written_off_at IS NULL),0) <= sl.min_stock_level ORDER BY m.name`, [pid]);
  res.json({ expiring: expiring.filter((e) => e.days_left > 0), expired: expiring.filter((e) => e.days_left <= 0), lowStock: low });
});

const stockInSchema = z.object({
  medicineId: s.uuid, batchNumber: s.reqText(1, 40), mfgDate: s.date, expiryDate: s.date, quantity: z.coerce.number().int().min(1).max(1000000),
  purchasePrice: s.money.optional(), mrp: s.money, supplierName: s.text(120).optional(), clientRef: s.uuid.optional(),
});
router.post('/inventory/stock-in', pharmacistOnly, validate(stockInSchema), async (req, res) => {
  const b = req.body;
  const med = await db.one('SELECT id, name, ceiling_price FROM medicines WHERE id=$1', [b.medicineId]);
  if (!med) throw notFound('Medicine');
  const warnings = [];
  if (med.ceiling_price && b.mrp > med.ceiling_price) warnings.push(`MRP Rs.${b.mrp} exceeds recorded NPPA ceiling price Rs.${med.ceiling_price} for ${med.name}`);
  const out = await db.tx(async (c) => {
    const r = await inventory.stockIn(c, { ...b, pharmacyId: req.user.pharmacyId, userId: req.user.id });
    await audit({ req, action: 'STOCK_IN', entityType: 'stock_batch', entityId: r.batchId, details: { medicine: med.name, batch: b.batchNumber, qty: b.quantity } }, c);
    return r;
  });
  res.status(201).json({ ...out, warnings });
});

router.post('/inventory/batches/:id/write-off', pharmacistOnly, validate(z.object({ reason: s.reqText(3, 200) })), async (req, res) => {
  const out = await db.tx(async (c) => {
    const b = (await c.query('SELECT * FROM stock_batches WHERE id=$1 AND pharmacy_id=$2 FOR UPDATE', [req.params.id, req.user.pharmacyId])).rows[0];
    if (!b) throw notFound('Batch');
    if (b.quantity_available === 0) throw conflict('Batch has no stock to write off');
    await c.query('UPDATE stock_batches SET quantity_available=0, written_off_at=now() WHERE id=$1', [b.id]);
    await c.query(`INSERT INTO inventory_transactions (pharmacy_id, medicine_id, batch_id, txn_type, quantity, balance_after, reason, performed_by) VALUES ($1,$2,$3,'EXPIRED_WRITE_OFF',$4,0,$5,$6)`,
      [b.pharmacy_id, b.medicine_id, b.id, -b.quantity_available, req.body.reason, req.user.id]);
    await audit({ req, action: 'STOCK_WRITE_OFF', entityType: 'stock_batch', entityId: b.id, details: { qty: b.quantity_available, reason: req.body.reason } }, c);
    return { id: b.id, writtenOff: b.quantity_available };
  });
  res.json(out);
});

router.put('/inventory/levels/:medicineId', pharmacistOnly, validate(z.object({ minStockLevel: z.coerce.number().int().min(0), reorderQuantity: z.coerce.number().int().min(0) })), async (req, res) => {
  await db.query(
    `INSERT INTO stock_levels (pharmacy_id, medicine_id, min_stock_level, reorder_quantity) VALUES ($1,$2,$3,$4)
     ON CONFLICT (pharmacy_id, medicine_id) DO UPDATE SET min_stock_level=EXCLUDED.min_stock_level, reorder_quantity=EXCLUDED.reorder_quantity`,
    [req.user.pharmacyId, req.params.medicineId, req.body.minStockLevel, req.body.reorderQuantity]);
  res.json({ ok: true });
});

router.get('/inventory/transactions', pharmacistOnly, async (req, res) => {
  res.json(await db.many(
    `SELECT t.*, m.name AS medicine, b.batch_number, u.full_name AS performed_by_name FROM inventory_transactions t
       JOIN medicines m ON m.id=t.medicine_id JOIN stock_batches b ON b.id=t.batch_id LEFT JOIN users u ON u.id=t.performed_by
      WHERE t.pharmacy_id=$1 ORDER BY t.id DESC LIMIT 200`, [req.user.pharmacyId]));
});

/** Medicine master: pharmacists may add medicines (audited). */
router.post('/medicines', pharmacistOnly, validate(z.object({
  name: s.reqText(2, 120), genericName: s.reqText(2, 120), categoryId: z.coerce.number().int().optional(), dosageForm: s.reqText(2, 40),
  strength: s.text(40).optional(), packSize: s.text(40).optional(), manufacturer: s.text(120).optional(), hsnCode: z.string().regex(/^\d{4,8}$/).default('3004'),
  gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), 'must be 0, 5, 12, 18 or 28'), schedule: z.enum(['OTC', 'G', 'H', 'H1', 'X']),
  mrp: s.money, ceilingPrice: s.money.optional(), isJanAushadhi: z.boolean().default(false),
})), async (req, res) => {
  const b = req.body;
  try {
    const m = await db.one(
      `INSERT INTO medicines (name, generic_name, category_id, dosage_form, strength, pack_size, manufacturer, hsn_code, gst_rate, schedule, mrp, ceiling_price, ceiling_source, is_jan_aushadhi)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [b.name, b.genericName, b.categoryId || null, b.dosageForm, b.strength || null, b.packSize || null, b.manufacturer || null, b.hsnCode, b.gstRate, b.schedule, b.mrp, b.ceilingPrice || null, b.ceilingPrice ? 'MANUAL' : null, b.isJanAushadhi]);
    await audit({ req, action: 'MEDICINE_CREATED', entityType: 'medicine', entityId: m.id, details: { name: b.name, schedule: b.schedule } });
    res.status(201).json(m);
  } catch (e) {
    if (e.code === '23505') throw conflict('A medicine with this name, strength and form already exists');
    throw e;
  }
});

// ----------------------------------------------------------- Purchase orders
router.get('/purchase-orders', pharmacistOnly, async (req, res) => {
  res.json(await db.many(
    `SELECT po.*, (SELECT json_agg(json_build_object('id', i.id, 'medicine_id', i.medicine_id, 'medicine', m.name, 'quantity', i.quantity, 'unit_cost', i.unit_cost, 'received_quantity', i.received_quantity))
                    FROM purchase_order_items i JOIN medicines m ON m.id=i.medicine_id WHERE i.purchase_order_id=po.id) AS items
       FROM purchase_orders po WHERE po.pharmacy_id=$1 ORDER BY po.created_at DESC LIMIT 100`, [req.user.pharmacyId]));
});

router.post('/purchase-orders', pharmacistOnly, validate(z.object({
  supplierName: s.reqText(2, 120), supplierGstin: s.text(15).optional(), expectedDate: s.date.optional(), notes: s.text(500).optional(), clientRef: s.uuid.optional(),
  items: z.array(z.object({ medicineId: s.uuid, quantity: z.coerce.number().int().min(1), unitCost: s.money })).min(1).max(100),
})), async (req, res) => {
  const b = req.body;
  const out = await db.tx(async (c) => {
    if (b.clientRef) {
      const dup = (await c.query('SELECT id, po_number FROM purchase_orders WHERE client_ref=$1', [b.clientRef])).rows[0];
      if (dup) return { ...dup, duplicate: true };
    }
    const n = (await c.query(`SELECT nextval('po_number_seq') AS n`)).rows[0].n;
    const poNumber = `PO-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`;
    const total = b.items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
    const po = (await c.query(
      `INSERT INTO purchase_orders (po_number, pharmacy_id, supplier_name, supplier_gstin, expected_date, notes, total_amount, created_by, client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, po_number`,
      [poNumber, req.user.pharmacyId, b.supplierName, b.supplierGstin || null, b.expectedDate || null, b.notes || null, Math.round(total * 100) / 100, req.user.id, b.clientRef || null])).rows[0];
    for (const i of b.items) await c.query('INSERT INTO purchase_order_items (purchase_order_id, medicine_id, quantity, unit_cost) VALUES ($1,$2,$3,$4)', [po.id, i.medicineId, i.quantity, i.unitCost]);
    await audit({ req, action: 'PO_CREATED', entityType: 'purchase_order', entityId: po.id, details: { poNumber, total } }, c);
    return po;
  });
  res.status(out.duplicate ? 200 : 201).json(out);
});

router.post('/purchase-orders/:id/status', pharmacistOnly, validate(z.object({ status: z.enum(['SUBMITTED', 'CANCELLED']) })), async (req, res) => {
  const po = await db.one('SELECT * FROM purchase_orders WHERE id=$1 AND pharmacy_id=$2', [req.params.id, req.user.pharmacyId]);
  if (!po) throw notFound('Purchase order');
  const ok = { SUBMITTED: ['DRAFT'], CANCELLED: ['DRAFT', 'SUBMITTED'] }[req.body.status];
  if (!ok.includes(po.status)) throw conflict(`Cannot change purchase order from ${po.status} to ${req.body.status}`);
  await db.query('UPDATE purchase_orders SET status=$2 WHERE id=$1', [po.id, req.body.status]);
  await audit({ req, action: `PO_${req.body.status}`, entityType: 'purchase_order', entityId: po.id });
  res.json({ id: po.id, status: req.body.status });
});

/** Receive goods against a PO: creates stock batches (stock-in) and updates PO status. */
router.post('/purchase-orders/:id/receive', pharmacistOnly, validate(z.object({
  items: z.array(z.object({ itemId: s.uuid, quantity: z.coerce.number().int().min(1), batchNumber: s.reqText(1, 40), mfgDate: s.date, expiryDate: s.date, mrp: s.money })).min(1),
})), async (req, res) => {
  const out = await db.tx(async (c) => {
    const po = (await c.query('SELECT * FROM purchase_orders WHERE id=$1 AND pharmacy_id=$2 FOR UPDATE', [req.params.id, req.user.pharmacyId])).rows[0];
    if (!po) throw notFound('Purchase order');
    if (!['SUBMITTED', 'PARTIALLY_RECEIVED'].includes(po.status)) throw conflict('Only submitted purchase orders can be received');
    for (const r of req.body.items) {
      const it = (await c.query('SELECT * FROM purchase_order_items WHERE id=$1 AND purchase_order_id=$2 FOR UPDATE', [r.itemId, po.id])).rows[0];
      if (!it) throw badRequest('Item does not belong to this purchase order');
      if (it.received_quantity + r.quantity > it.quantity) throw badRequest(`Receiving more than ordered (${it.quantity - it.received_quantity} pending)`);
      await inventory.stockIn(c, { pharmacyId: po.pharmacy_id, medicineId: it.medicine_id, batchNumber: r.batchNumber, mfgDate: r.mfgDate, expiryDate: r.expiryDate, quantity: r.quantity, purchasePrice: it.unit_cost, mrp: r.mrp, supplierName: po.supplier_name, purchaseOrderId: po.id, userId: req.user.id });
      await c.query('UPDATE purchase_order_items SET received_quantity=received_quantity+$2 WHERE id=$1', [it.id, r.quantity]);
    }
    const pend = (await c.query('SELECT COUNT(*) FILTER (WHERE received_quantity < quantity)::int AS n FROM purchase_order_items WHERE purchase_order_id=$1', [po.id])).rows[0].n;
    const status = pend ? 'PARTIALLY_RECEIVED' : 'RECEIVED';
    await c.query('UPDATE purchase_orders SET status=$2 WHERE id=$1', [po.id, status]);
    await audit({ req, action: 'PO_RECEIVED', entityType: 'purchase_order', entityId: po.id, details: { status } }, c);
    return { id: po.id, status };
  });
  res.json(out);
});

// ------------------------------------------------------------------- Billing
router.get('/bills', requireRole('pharmacist', 'citizen', 'officer'), async (req, res) => {
  const u = req.user;
  const [sql, p] = u.role === 'pharmacist' ? ['b.pharmacy_id=$1', u.pharmacyId] : u.role === 'citizen' ? ['b.patient_id=$1', u.patientId] : ['b.district_id=$1', u.districtId];
  res.json(await db.many(
    `SELECT b.id, b.invoice_number, b.scheme, b.scheme_name, b.total_amount, b.amount_payable, b.amount_paid, b.payment_status, b.claim_status, b.claim_reference, b.created_at,
            o.order_number, p.full_name AS patient_name, ph.name AS pharmacy_name
       FROM bills b JOIN orders o ON o.id=b.order_id JOIN patients p ON p.id=b.patient_id JOIN pharmacies ph ON ph.id=b.pharmacy_id
      WHERE ${sql} ORDER BY b.created_at DESC LIMIT 300`, [p]));
});

router.post('/bills', pharmacistOnly, validate(z.object({
  orderId: s.uuid, scheme: z.enum(['RETAIL', 'PMJAY', 'FREE_SCHEME']).default('RETAIL'), schemeName: s.text(120).optional(),
  pmjayBeneficiaryId: s.text(40).optional(), discount: s.money.optional(), patientStateCode: z.string().regex(/^\d{2}$/).optional(),
})), async (req, res) => res.status(201).json(await billing.createBill(req, req.body)));

async function billAccess(req, id) {
  const b = await db.one('SELECT * FROM bills WHERE id=$1', [id]);
  if (!b) throw notFound('Bill');
  const u = req.user;
  const ok = (u.role === 'pharmacist' && b.pharmacy_id === u.pharmacyId) || (u.role === 'citizen' && b.patient_id === u.patientId) || (u.role === 'officer' && b.district_id === u.districtId);
  if (!ok) throw notFound('Bill');
  return b;
}

router.get('/bills/:id', async (req, res) => { await billAccess(req, req.params.id); res.json(await billing.getBill(null, req.params.id)); });

router.get('/bills/:id/pdf', async (req, res) => {
  const b = await billAccess(req, req.params.id);
  if (!b.file_id) throw notFound('Invoice PDF');
  const { buffer } = await storage.readFile(b.file_id);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${b.invoice_number}.pdf"`, 'Cache-Control': 'no-store' }).send(buffer);
});

router.post('/bills/:id/payments', pharmacistOnly, validate(z.object({ amount: z.coerce.number().positive(), method: z.enum(['CASH', 'UPI', 'CARD', 'NETBANKING']), reference: s.text(80).optional(), clientRef: s.uuid.optional() })),
  async (req, res) => res.status(201).json(await billing.recordPayment(req, req.params.id, req.body)));

router.post('/bills/:id/claim', pharmacistOnly, async (req, res) => res.json(await billing.submitClaim(req, req.params.id)));

module.exports = router;
