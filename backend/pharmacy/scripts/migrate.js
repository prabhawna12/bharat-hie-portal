#!/usr/bin/env node
/**
 * Minimal forward-only migration runner.
 *   node scripts/migrate.js          apply pending migrations in db/migrations
 *   node scripts/migrate.js --reset  DROP the public schema first (development only)
 */
const fs = require('fs');
const path = require('path');
const config = require('../src/config');
const db = require('../src/db');

async function migrate({ reset = false, log = console.log } = {}) {
  if (reset) {
    if (config.isProd) throw new Error('--reset is refused in production');
    await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    log('Schema reset.');
  }
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const dir = path.join(__dirname, '..', 'db', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied = new Map((await db.many('SELECT version, checksum FROM schema_migrations')).map((r) => [r.version, r.checksum]));
  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    const checksum = require('crypto').createHash('sha256').update(sql).digest('hex');
    if (applied.has(file)) {
      if (applied.get(file) !== checksum) throw new Error(`Migration ${file} was modified after being applied. Create a new migration instead.`);
      continue;
    }
    await db.tx(async (c) => {
      await c.query(sql);
      await c.query('INSERT INTO schema_migrations(version, checksum) VALUES ($1,$2)', [file, checksum]);
    });
    log(`Applied ${file}`);
  }
  log('Migrations up to date.');
}

module.exports = { migrate };

if (require.main === module) {
  migrate({ reset: process.argv.includes('--reset') })
    .then(() => db.close())
    .catch(async (e) => { console.error('Migration failed:', e.message); await db.close(); process.exit(1); });
}
