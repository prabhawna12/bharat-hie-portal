const { Pool, types } = require('pg');
const config = require('../config');

// Return DATE columns as 'YYYY-MM-DD' strings (no timezone shifting) and NUMERIC as numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
types.setTypeParser(20, (v) => (v === null ? null : Number(v))); // BIGINT counts

let pool;
function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: config.databaseUrl,
      max: config.dbPoolMax,
      ssl: config.databaseSsl ? { rejectUnauthorized: true } : undefined,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (err) => console.error('[db] idle client error', err.message));
  }
  return pool;
}

/** Parameterised query helper. Never interpolate user input into SQL text. */
async function query(text, params = []) {
  return getPool().query(text, params);
}
async function one(text, params) {
  const r = await query(text, params);
  return r.rows[0] || null;
}
async function many(text, params) {
  return (await query(text, params)).rows;
}

/** Run fn(client) inside a transaction. Rolls back on any thrown error. */
async function tx(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

module.exports = { getPool, query, one, many, tx, close };
