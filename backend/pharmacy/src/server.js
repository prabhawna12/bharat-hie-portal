const fs = require('fs');
const http = require('http');
const https = require('https');
const config = require('./config');
const app = require('./app');
const db = require('./db');
const jobs = require('./jobs');
const { closeRedis } = require('./lib/redis');

async function main() {
  await db.query('SELECT 1').catch((e) => {
    console.error(`\nCannot connect to PostgreSQL at DATABASE_URL.\n  ${e.message}\nStart PostgreSQL (or "npm run db:embedded") and run "npm run db:migrate && npm run db:seed".\n`);
    process.exit(1);
  });
  const tls = process.env.TLS_CERT_FILE && process.env.TLS_KEY_FILE;
  const server = tls
    ? https.createServer({ cert: fs.readFileSync(process.env.TLS_CERT_FILE), key: fs.readFileSync(process.env.TLS_KEY_FILE) }, app)
    : http.createServer(app);
  server.listen(config.port, () => {
    console.log(`Bharat HIE Pharmacy running at ${tls ? 'https' : 'http'}://localhost:${config.port}  (env=${config.env}, demo=${config.demoMode})`);
  });
  await jobs.start();
  const shutdown = async () => {
    console.log('Shutting down...');
    server.close();
    await jobs.stop();
    await closeRedis();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
