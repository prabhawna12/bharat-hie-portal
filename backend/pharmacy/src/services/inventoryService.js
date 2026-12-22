const db = require('../db');
const { conflict, badRequest } = require('../lib/errors');

/** Available unexpired stock for each medicine at a pharmacy. */
async function availability(pharmacyId, medicineIds, client) {
  const q = client || db;
  const r = await q.query(
    `SELECT medicine_id, COALESCE(SUM(quantity_available),0)::int AS available
       FROM stock_batches
      WHERE pharmacy_id=$1 AND medicine_id = ANY($2::uuid[]) AND quantity_available > 0
        AND expiry_date > CURRENT_DATE AND written_off_at IS NULL
      GROUP BY medicine_id`, [pharmacyId, medicineIds]);
  const map = Object.fromEntries(medicineIds.map((id) => [id, 0]));
  for (const row of r.rows) map[row.medicine_id] = row.available;
  return map;
}

/**
 * FEFO deduction: consumes stock from batches with the earliest expiry first.
 * Expired batches (expiry_date <= today) are never selected. Rows are locked FOR UPDATE so
 * concurrent dispensing cannot oversell. Must be called inside a transaction (client).
 */
async function deductFefo(client, { pharmacyId, medicineId, quantity, userId, referenceType, referenceId }) {
  if (!Number.isInteger(quantity) || quantity <= 0) throw badRequest('Quantity must be a positive whole number');
  const batches = (await client.query(
    `SELECT id, batch_number, expiry_date, quantity_available, mrp FROM stock_batches
      WHERE pharmacy_id=$1 AND medicine_id=$2 AND quantity_available > 0
        AND expiry_date > CURRENT_DATE AND written_off_at IS NULL
      ORDER BY expiry_date ASC, received_at ASC
      FOR UPDATE`, [pharmacyId, medicineId])).rows;
  const available = batches.reduce((s, b) => s + b.quantity_available, 0);
  if (available < quantity) throw conflict(`Insufficient unexpired stock: ${available} available, ${quantity} required`, { medicineId, available, required: quantity });
  let remaining = quantity;
  const used = [];
  for (const b of batches) {
    if (!remaining) break;
    const take = Math.min(b.quantity_available, remaining);
    const balance = b.quantity_available - take;
    await client.query('UPDATE stock_batches SET quantity_available=$2 WHERE id=$1', [b.id, balance]);
    await client.query(
      `INSERT INTO inventory_transactions (pharmacy_id, medicine_id, batch_id, txn_type, quantity, balance_after, reference_type, reference_id, performed_by)
       VALUES ($1,$2,$3,'DISPENSE',$4,$5,$6,$7,$8)`,
      [pharmacyId, medicineId, b.id, -take, balance, referenceType, referenceId, userId]);
    used.push({ batchId: b.id, batchNumber: b.batch_number, expiryDate: b.expiry_date, quantity: take, mrp: b.mrp });
    remaining -= take;
  }
  return used;
}

async function stockIn(client, { pharmacyId, medicineId, batchNumber, mfgDate, expiryDate, quantity, purchasePrice, mrp, supplierName, purchaseOrderId, userId }) {
  if (expiryDate <= new Date().toISOString().slice(0, 10)) throw badRequest('Cannot receive stock that is already expired');
  if (mfgDate >= expiryDate) throw badRequest('Manufacturing date must be before expiry date');
  const existing = (await client.query(
    'SELECT id, quantity_available, quantity_received, expiry_date FROM stock_batches WHERE pharmacy_id=$1 AND medicine_id=$2 AND batch_number=$3 FOR UPDATE',
    [pharmacyId, medicineId, batchNumber])).rows[0];
  let batchId; let balance;
  if (existing) {
    if (existing.expiry_date !== expiryDate) throw conflict(`Batch ${batchNumber} already exists with expiry ${existing.expiry_date}`);
    balance = existing.quantity_available + quantity;
    await client.query('UPDATE stock_batches SET quantity_available=$2, quantity_received=quantity_received+$3 WHERE id=$1', [existing.id, balance, quantity]);
    batchId = existing.id;
  } else {
    balance = quantity;
    batchId = (await client.query(
      `INSERT INTO stock_batches (pharmacy_id, medicine_id, batch_number, mfg_date, expiry_date, quantity_received, quantity_available, purchase_price, mrp, supplier_name, purchase_order_id, received_by)
       VALUES ($1,$2,$3,$4,$5,$6,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [pharmacyId, medicineId, batchNumber, mfgDate, expiryDate, quantity, purchasePrice || 0, mrp, supplierName || null, purchaseOrderId || null, userId])).rows[0].id;
  }
  await client.query(
    `INSERT INTO inventory_transactions (pharmacy_id, medicine_id, batch_id, txn_type, quantity, balance_after, reference_type, reference_id, performed_by)
     VALUES ($1,$2,$3,'STOCK_IN',$4,$5,$6,$7,$8)`,
    [pharmacyId, medicineId, batchId, quantity, balance, purchaseOrderId ? 'purchase_order' : 'manual', purchaseOrderId || null, userId]);
  return { batchId, balance };
}

module.exports = { availability, deductFefo, stockIn };
