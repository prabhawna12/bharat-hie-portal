/**
 * Order workflow:  SENT -> ACCEPTED -> READY -> DELIVERED
 *                  SENT/ACCEPTED -> REJECTED (pharmacist, reason required)
 *                  SENT/ACCEPTED -> CANCELLED (citizen owner or issuing doctor, reason required)
 *                  READY -> CANCELLED (pharmacist; dispensed unexpired stock is returned)
 * Dispensing (FEFO stock deduction + Schedule H validation) happens on ACCEPTED -> READY.
 */
const db = require('../db');
const { audit } = require('../lib/audit');
const { badRequest, forbidden, notFound, conflict, consentRequired } = require('../lib/errors');
const inventory = require('./inventoryService');
const consent = require('./consentService');
const notifications = require('./notificationService');
const { cache } = require('../lib/redis');

const RESTRICTED = ['H1', 'X'];
const RX_REQUIRED = ['H', 'H1', 'X', 'G'];

async function nextNumber(client, seq, prefix) {
  const r = await client.query(`SELECT nextval('${seq}') AS n`);
  return `${prefix}-${new Date().getFullYear()}-${String(r.rows[0].n).padStart(6, '0')}`;
}

async function loadOrder(client, id, lock = false) {
  const r = await client.query(
    `SELECT o.*, p.mobile AS patient_mobile, p.user_id AS patient_user_id, ph.name AS pharmacy_name,
            rx.doctor_id, rx.source AS rx_source, rx.verification_status, rx.valid_until, rx.status AS rx_status, rx.rx_number
       FROM orders o JOIN patients p ON p.id=o.patient_id JOIN pharmacies ph ON ph.id=o.pharmacy_id
       JOIN prescriptions rx ON rx.id=o.prescription_id
      WHERE o.id=$1 ${lock ? 'FOR UPDATE OF o' : ''}`, [id]);
  if (!r.rows[0]) throw notFound('Order');
  return r.rows[0];
}

async function history(client, order, to, user, reason) {
  await client.query(
    'INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, actor_role, reason) VALUES ($1,$2,$3,$4,$5,$6)',
    [order.id, order.status || null, to, user?.id || null, user?.role || 'system', reason || null]);
}

async function notifyStatus(client, order, status, note = '') {
  await notifications.queue({
    userId: order.patient_user_id, mobile: order.patient_mobile, key: 'ORDER_STATUS',
    values: { orderNumber: order.order_number, status, note }, dedupeKey: `order:${order.id}:${status}`,
  }, client);
}

/** Create an order routing a prescription to a pharmacy. */
async function createOrder(req, { prescriptionId, pharmacyId, deliveryMode = 'PICKUP', clientRef, patientConsent }) {
  const user = req.user;
  return db.tx(async (c) => {
    if (clientRef) {
      const dup = (await c.query('SELECT id FROM orders WHERE client_ref=$1', [clientRef])).rows[0];
      if (dup) return { ...(await loadOrder(c, dup.id)), duplicate: true };
    }
    const rx = (await c.query('SELECT * FROM prescriptions WHERE id=$1', [prescriptionId])).rows[0];
    if (!rx) throw notFound('Prescription');
    const ph = (await c.query('SELECT * FROM pharmacies WHERE id=$1 AND is_active', [pharmacyId])).rows[0];
    if (!ph) throw notFound('Pharmacy');
    if (rx.status !== 'ACTIVE') throw conflict(`Prescription is ${rx.status}`);
    if (rx.valid_until < new Date().toISOString().slice(0, 10)) throw conflict('Prescription validity has expired');

    if (user.role === 'citizen') {
      if (rx.patient_id !== user.patientId) throw forbidden('You can only submit your own prescriptions');
      // Selecting a pharmacy is the patient's consent for that pharmacy to process the prescription.
      await consent.grant({ patientId: rx.patient_id, granteeType: 'PHARMACY', granteeId: pharmacyId, purpose: 'PRESCRIPTION_FULFILMENT', days: 90, requestedBy: user.id }, c);
    } else if (user.role === 'doctor') {
      if (rx.doctor_id !== user.doctorId) throw forbidden('You can only route prescriptions you issued');
      if (!(await consent.hasConsent({ patientId: rx.patient_id, granteeType: 'PHARMACY', granteeId: pharmacyId, purpose: 'PRESCRIPTION_FULFILMENT' }, c))) {
        if (patientConsent !== true) throw consentRequired('Confirm the patient has agreed to send this prescription to the selected pharmacy');
        await consent.grant({ patientId: rx.patient_id, granteeType: 'PHARMACY', granteeId: pharmacyId, purpose: 'PRESCRIPTION_FULFILMENT', source: 'CLINICIAN_ATTESTED', days: 90, requestedBy: user.id }, c);
      }
    } else if (user.role !== 'system') {
      throw forbidden();
    }
    const open = (await c.query(`SELECT order_number FROM orders WHERE prescription_id=$1 AND status IN ('SENT','ACCEPTED','READY')`, [prescriptionId])).rows[0];
    if (open) throw conflict(`This prescription already has an open order (${open.order_number})`);

    const number = await nextNumber(c, 'order_number_seq', 'ORD');
    const o = (await c.query(
      `INSERT INTO orders (order_number, prescription_id, patient_id, pharmacy_id, district_id, delivery_mode, created_by, client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [number, prescriptionId, rx.patient_id, pharmacyId, ph.district_id, deliveryMode, user.id, clientRef || null])).rows[0];
    const order = await loadOrder(c, o.id);
    await history(c, { id: o.id }, 'SENT', user, null);
    await audit({ req, action: 'ORDER_CREATED', entityType: 'order', entityId: o.id, districtId: ph.district_id, details: { orderNumber: number, prescriptionId, pharmacyId } }, c);
    await notifications.queue({ userId: order.patient_user_id, mobile: order.patient_mobile, key: 'RX_RECEIVED', values: { orderNumber: number, pharmacy: ph.name }, dedupeKey: `order:${o.id}:SENT` }, c);
    // In-app alert to the pharmacy's pharmacists
    const staff = (await c.query('SELECT user_id FROM pharmacists WHERE pharmacy_id=$1', [pharmacyId])).rows;
    for (const s of staff) {
      await notifications.queue({ userId: s.user_id, key: 'ORDER_STATUS', values: { orderNumber: number, status: 'NEW', note: 'New prescription received' }, channel: 'IN_APP', dedupeKey: `order:${o.id}:new:${s.user_id}` }, c);
    }
    await cache.del('district:');
    return order;
  });
}

function assertPharmacistOf(user, order) {
  if (user.role !== 'pharmacist' || user.pharmacyId !== order.pharmacy_id) throw forbidden('Only pharmacists of the assigned pharmacy can do this');
}

async function rxItems(c, prescriptionId) {
  return (await c.query(
    `SELECT pi.*, m.schedule, m.name AS master_name, m.gst_rate, m.hsn_code FROM prescription_items pi
       LEFT JOIN medicines m ON m.id = pi.medicine_id WHERE pi.prescription_id=$1 ORDER BY pi.id`, [prescriptionId])).rows;
}

/** Validate prescription & pharmacist authorisation before dispensing. Returns items. */
async function validateForDispense(c, order, user) {
  const today = new Date().toISOString().slice(0, 10);
  if (!user.pharmacistVerified) throw forbidden('Your pharmacist registration is not verified. Dispensing is blocked.');
  if (user.registrationValidUntil && user.registrationValidUntil < today) throw forbidden('Your pharmacist registration has expired. Dispensing is blocked.');
  if (order.rx_status !== 'ACTIVE') throw conflict(`Prescription is ${order.rx_status}`);
  if (order.valid_until < today) throw conflict('Prescription validity has expired');
  if (order.rx_source === 'UPLOAD' && order.verification_status !== 'VERIFIED') throw conflict('Uploaded prescription must be verified by a pharmacist before dispensing');
  const items = await rxItems(c, order.prescription_id);
  if (!items.length) throw conflict('Prescription has no medicines to dispense');
  for (const it of items) {
    if (!it.medicine_id) throw conflict(`"${it.medicine_name}" is not mapped to the medicine master. Verify the prescription first.`);
    if (RX_REQUIRED.includes(it.schedule)) {
      if (order.rx_source !== 'UPLOAD' && order.doctor_id) {
        const d = (await c.query('SELECT hpr_verified FROM doctors WHERE id=$1', [order.doctor_id])).rows[0];
        if (!d?.hpr_verified) throw forbidden(`${it.medicine_name} (Schedule ${it.schedule}) needs a prescription from a verified doctor`);
      }
    }
    if (RESTRICTED.includes(it.schedule) && !user.canDispenseRestricted) {
      throw forbidden(`${it.medicine_name} is Schedule ${it.schedule}. Only pharmacists authorised for restricted medicines can dispense it.`);
    }
    if (it.schedule === 'X' && order.rx_source === 'UPLOAD') {
      throw forbidden(`${it.medicine_name} is Schedule X and cannot be dispensed against an uploaded prescription`);
    }
  }
  return items;
}

async function transition(req, orderId, { status, reason, version }) {
  const user = req.user;
  return db.tx(async (c) => {
    const order = await loadOrder(c, orderId, true);
    if (version && Number(version) !== order.version) {
      throw conflict(`Order was changed by someone else (now ${order.status}). Refresh and try again.`, { current: order.status, version: order.version });
    }
    const from = order.status;
    const allowed = {
      SENT: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
      ACCEPTED: ['READY', 'REJECTED', 'CANCELLED'],
      READY: ['DELIVERED', 'CANCELLED'],
    }[from] || [];
    if (!allowed.includes(status)) throw conflict(`Cannot change order from ${from} to ${status}`, { current: from });
    let extra = {};

    if (status === 'ACCEPTED') {
      assertPharmacistOf(user, order);
      if (!(await consent.hasConsent({ patientId: order.patient_id, granteeType: 'PHARMACY', granteeId: order.pharmacy_id, purpose: 'PRESCRIPTION_FULFILMENT' }, c))) {
        throw consentRequired('Patient consent for this pharmacy is missing or revoked');
      }
      const items = await rxItems(c, order.prescription_id);
      const mapped = items.filter((i) => i.medicine_id);
      const avail = await inventory.availability(order.pharmacy_id, mapped.map((i) => i.medicine_id), c);
      const short = mapped.filter((i) => avail[i.medicine_id] < i.quantity).map((i) => ({ medicine: i.medicine_name, required: i.quantity, available: avail[i.medicine_id] }));
      if (short.length) throw conflict('Insufficient stock to accept this order. Reject it with a reason or receive stock first.', { shortages: short });
      await c.query('UPDATE orders SET status=$2, accepted_by=$3, accepted_at=now(), version=version+1 WHERE id=$1', [order.id, status, user.id]);
    } else if (status === 'READY') {
      assertPharmacistOf(user, order);
      const items = await validateForDispense(c, order, user);
      const dispensed = [];
      for (const it of items) {
        const used = await inventory.deductFefo(c, { pharmacyId: order.pharmacy_id, medicineId: it.medicine_id, quantity: it.quantity, userId: user.id, referenceType: 'order', referenceId: order.id });
        for (const u of used) {
          await c.query(
            `INSERT INTO dispensed_items (order_id, prescription_item_id, medicine_id, batch_id, quantity, unit_mrp, dispensed_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [order.id, it.id, it.medicine_id, u.batchId, u.quantity, u.mrp, user.id]);
          dispensed.push({ medicine: it.medicine_name, schedule: it.schedule, ...u });
        }
      }
      await c.query('UPDATE orders SET status=$2, dispensed_by=$3, ready_at=now(), version=version+1 WHERE id=$1', [order.id, status, user.id]);
      extra = { dispensed, method: 'FEFO' };
    } else if (status === 'DELIVERED') {
      assertPharmacistOf(user, order);
      await c.query('UPDATE orders SET status=$2, delivered_at=now(), closed_at=now(), version=version+1 WHERE id=$1', [order.id, status]);
      await c.query(`UPDATE prescriptions SET status='FULFILLED' WHERE id=$1`, [order.prescription_id]);
      // Refill reminders
      const items = await rxItems(c, order.prescription_id);
      for (const it of items) {
        await c.query(
          `INSERT INTO refill_reminders (patient_id, prescription_item_id, order_id, remind_on, refills_remaining)
           VALUES ($1,$2,$3, CURRENT_DATE + ($4 || ' days')::interval, $5) ON CONFLICT DO NOTHING`,
          [order.patient_id, it.id, order.id, String(Math.max(it.duration_days - 3, 1)), it.refills_allowed]);
      }
      // Shared Health Record: queue dispense record; sent only if patient consented to SHR sharing.
      const shrOk = await consent.hasConsent({ patientId: order.patient_id, granteeType: 'SHR', granteeId: null, purpose: 'SHR_SHARE' }, c);
      await c.query(
        `INSERT INTO interop_outbox (target, event_type, entity_id, payload, status) VALUES ('SHR','MedicationDispense',$1,$2,$3) ON CONFLICT DO NOTHING`,
        [order.id, JSON.stringify({ orderId: order.id }), shrOk ? 'PENDING' : 'BLOCKED_NO_CONSENT']);
    } else if (status === 'REJECTED') {
      assertPharmacistOf(user, order);
      if (!reason || reason.trim().length < 3) throw badRequest('A rejection reason is required');
      await c.query('UPDATE orders SET status=$2, rejection_reason=$3, closed_at=now(), version=version+1 WHERE id=$1', [order.id, status, reason.trim()]);
    } else if (status === 'CANCELLED') {
      if (!reason || reason.trim().length < 3) throw badRequest('A cancellation reason is required');
      if (from === 'READY') {
        assertPharmacistOf(user, order);
        // Return dispensed, still-unexpired stock to its batch.
        const di = (await c.query('SELECT d.*, b.expiry_date FROM dispensed_items d JOIN stock_batches b ON b.id=d.batch_id WHERE d.order_id=$1 AND NOT d.returned FOR UPDATE OF d', [order.id])).rows;
        for (const d of di) {
          if (d.expiry_date > new Date().toISOString().slice(0, 10)) {
            const b = (await c.query('UPDATE stock_batches SET quantity_available=quantity_available+$2 WHERE id=$1 RETURNING quantity_available', [d.batch_id, d.quantity])).rows[0];
            await c.query(`INSERT INTO inventory_transactions (pharmacy_id, medicine_id, batch_id, txn_type, quantity, balance_after, reference_type, reference_id, performed_by, reason)
                           VALUES ($1,$2,$3,'RETURN',$4,$5,'order',$6,$7,$8)`, [order.pharmacy_id, d.medicine_id, d.batch_id, d.quantity, b.quantity_available, order.id, user.id, reason]);
          }
          await c.query('UPDATE dispensed_items SET returned=true WHERE id=$1', [d.id]);
        }
      } else if (user.role === 'citizen') {
        if (user.patientId !== order.patient_id) throw forbidden('You can only cancel your own orders');
      } else if (user.role === 'doctor') {
        if (user.doctorId !== order.doctor_id) throw forbidden('You can only cancel orders for prescriptions you issued');
      } else {
        throw forbidden('Pharmacists reject orders instead of cancelling them (cancel is only allowed after READY)');
      }
      await c.query('UPDATE orders SET status=$2, cancellation_reason=$3, closed_at=now(), version=version+1 WHERE id=$1', [order.id, status, reason.trim()]);
    }

    await history(c, order, status, user, reason);
    await audit({ req, action: `ORDER_${status}`, entityType: 'order', entityId: order.id, districtId: order.district_id, details: { from, to: status, reason: reason || null, ...(extra.dispensed ? { dispensed: extra.dispensed.map((d) => ({ batch: d.batchNumber, qty: d.quantity, schedule: d.schedule })) } : {}) } }, c);
    const notes = { ACCEPTED: 'Your pharmacy is preparing it.', READY: 'Ready for pickup/delivery.', DELIVERED: 'Thank you.', REJECTED: `Reason: ${reason || ''}`, CANCELLED: `Reason: ${reason || ''}` };
    await notifyStatus(c, order, status, notes[status]);
    await cache.del('district:');
    return { ...(await loadOrder(c, order.id)), ...extra };
  });
}

module.exports = { createOrder, transition, loadOrder, nextNumber, RESTRICTED, RX_REQUIRED };
