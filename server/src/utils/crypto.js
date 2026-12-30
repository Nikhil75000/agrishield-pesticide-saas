import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const KEY_FILE = path.join(DATA_DIR, '.secret.key');
const PREFIX = 'enc:v1:';
const ALGO = 'aes-256-gcm';

let cachedKey = null;

function getMasterKey() {
  if (cachedKey) return cachedKey;

  const envKey = process.env.ENCRYPTION_KEY;
  if (envKey && envKey.trim().length >= 16) {
    cachedKey = crypto.scryptSync(envKey.trim(), 'agrishield-aes256-salt', 32);
    return cachedKey;
  }

  // Persist a random 256-bit key locally so encrypted data stays readable across restarts
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(KEY_FILE)) {
    const hex = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      cachedKey = Buffer.from(hex, 'hex');
      return cachedKey;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  cachedKey = generated;
  return cachedKey;
}

export function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function encryptText(plain) {
  if (plain === null || plain === undefined || plain === '') return plain;
  const str = String(plain);
  if (isEncrypted(str)) return str; // avoid double encryption

  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptText(value) {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value);
  if (!isEncrypted(str)) return str; // legacy plaintext passthrough

  try {
    const parts = str.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, dataB64] = parts;
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.error('[Crypto] Failed to decrypt field:', err.message);
    return '';
  }
}

export function isMasked(value) {
  return typeof value === 'string' && value.startsWith('••••');
}

export function maskSecret(value) {
  if (!value) return '';
  const plain = decryptText(value);
  if (!plain) return '';
  if (plain.length <= 4) return '••••';
  return `••••••••${plain.slice(-4)}`;
}

// Paths inside `organizations` documents that hold secrets and must be encrypted at rest
const ORG_SECRET_PATHS = [
  ['aiSettings', 'geminiApiKey'],
  ['aiSettings', 'groqApiKey'],
  ['aiSettings', 'hfApiToken'],
  ['aiSettings', 'whatsappAccessToken'],
  ['authSettings', 'oidcClientSecret'],
];

export function encryptOrgSecrets(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = JSON.parse(JSON.stringify(doc));
  for (const [group, field] of ORG_SECRET_PATHS) {
    if (copy[group] && copy[group][field]) {
      copy[group][field] = encryptText(copy[group][field]);
    }
  }
  return copy;
}

export function decryptOrgSecrets(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = JSON.parse(JSON.stringify(doc));
  for (const [group, field] of ORG_SECRET_PATHS) {
    if (copy[group] && copy[group][field]) {
      copy[group][field] = decryptText(copy[group][field]);
    }
  }
  return copy;
}

export function maskOrgSecrets(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const copy = JSON.parse(JSON.stringify(doc));
  for (const [group, field] of ORG_SECRET_PATHS) {
    if (copy[group] && copy[group][field]) {
      copy[group][field] = maskSecret(copy[group][field]);
    }
  }
  return copy;
}

export function mergePreservingMaskedSecrets(existingOrg, incomingPatch) {
  const merged = JSON.parse(JSON.stringify(incomingPatch || {}));
  for (const [group, field] of ORG_SECRET_PATHS) {
    if (merged[group] && isMasked(merged[group][field])) {
      merged[group][field] = existingOrg?.[group]?.[field] || '';
    }
  }
  return merged;
}

export function encryptBackupPayload(obj) {
  const json = JSON.stringify(obj);
  return {
    format: 'agrishield-encrypted-backup',
    algorithm: ALGO,
    encryptedAt: new Date().toISOString(),
    data: encryptText(json),
  };
}

export function getEncryptionStatus() {
  return {
    enabled: true,
    algorithm: 'AES-256-GCM',
    keySource: process.env.ENCRYPTION_KEY ? 'ENCRYPTION_KEY env var' : 'Persistent local 256-bit key (.secret.key)',
    protectedFields: ORG_SECRET_PATHS.map(([g, f]) => `${g}.${f}`),
  };
}
