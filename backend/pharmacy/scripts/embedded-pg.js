#!/usr/bin/env node
/**
 * Development convenience: runs a real PostgreSQL server from the `embedded-postgres`
 * npm package so the module can be developed in VS Code without installing PostgreSQL.
 * Data is kept in ./.pgdata. NOT for production use - production uses a managed
 * PostgreSQL instance configured through DATABASE_URL.
 */
const path = require('path');
const fs = require('fs');

async function startEmbedded({ port = Number(process.env.EMBEDDED_PG_PORT || 54329), quiet = false } = {}) {
  let EmbeddedPostgres;
  try {
    EmbeddedPostgres = require('embedded-postgres').default || require('embedded-postgres');
  } catch {
    throw new Error('embedded-postgres is not installed. Run "npm install" (dev dependencies) or use your own PostgreSQL via DATABASE_URL.');
  }
  const dataDir = path.join(__dirname, '..', '.pgdata');
  const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    onLog: quiet ? () => {} : (m) => process.stdout.write(`[pg] ${m}`),
    onError: (m) => process.stderr.write(`[pg] ${m}\n`),
  });
  if (fresh) await pg.initialise();
  await pg.start();
  try { await pg.createDatabase('pharmacy_db'); } catch { /* exists */ }
  const url = `postgres://postgres:postgres@localhost:${port}/pharmacy_db`;
  return { pg, url };
}

module.exports = { startEmbedded };

if (require.main === module) {
  startEmbedded().then(({ pg, url }) => {
    console.log(`\nEmbedded PostgreSQL running.\nDATABASE_URL=${url}\nPress Ctrl+C to stop.`);
    const stop = async () => { await pg.stop(); process.exit(0); };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
