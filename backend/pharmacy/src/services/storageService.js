/**
 * Encrypted file storage for prescriptions and invoices.
 * Bytes are AES-256-GCM encrypted before being written; metadata lives in the `files` table.
 * The local-disk backend can be swapped for an S3-compatible object store in an India region.
 */
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const db = require('../db');
const { encryptBuffer, decryptBuffer, sha256 } = require('../lib/crypto');
const { badRequest, notFound } = require('../lib/errors');

const ALLOWED_MIME = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46],      // %PDF
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
};

function checkMagic(buf, mime) {
  const sig = ALLOWED_MIME[mime];
  if (!sig) throw badRequest('Only PDF, JPEG or PNG files are allowed');
  if (!sig.every((b, i) => buf[i] === b)) throw badRequest('File content does not match its declared type');
}

async function saveFile({ buffer, mimeType, originalName, kind, patientId = null, pharmacyId = null, uploadedBy = null, validateType = true }, client) {
  if (!buffer?.length) throw badRequest('File is empty');
  if (buffer.length > config.maxUploadBytes) throw badRequest(`File exceeds ${Math.round(config.maxUploadBytes / 1048576)} MB limit`);
  if (validateType) checkMagic(buffer, mimeType);
  const { data, iv, authTag } = encryptBuffer(buffer);
  const storageKey = `${kind.toLowerCase()}/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.enc`;
  const full = path.join(config.storageDir, storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data, { mode: 0o600 });
  const q = client || db;
  const r = await q.query(
    `INSERT INTO files (kind, patient_id, pharmacy_id, original_name, mime_type, size_bytes, storage_key, iv, auth_tag, key_version, sha256, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [kind, patientId, pharmacyId, String(originalName).slice(0, 200).replace(/[^\w.\- ]/g, '_'), mimeType, buffer.length, storageKey, iv, authTag, config.encryption.keyVersion, sha256(buffer), uploadedBy],
  );
  return r.rows[0].id;
}

async function readFile(fileId) {
  const meta = await db.one('SELECT * FROM files WHERE id=$1', [fileId]);
  if (!meta) throw notFound('File');
  const enc = await fs.readFile(path.join(config.storageDir, meta.storage_key));
  const buffer = decryptBuffer(enc, meta.iv, meta.auth_tag);
  if (sha256(buffer) !== meta.sha256) throw new Error('File integrity check failed');
  return { meta, buffer };
}

module.exports = { saveFile, readFile, ALLOWED_MIME };
