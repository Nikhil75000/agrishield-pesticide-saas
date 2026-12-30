import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { Models } from '../models/schemas.js';
import { buildSeedData } from '../data/seedData.js';
import { encryptOrgSecrets, decryptOrgSecrets } from '../utils/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const COLLECTIONS = Object.keys(Models);

let dbMode = 'json'; // 'mongo' | 'json'
let memoryStore = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveJsonStore() {
  ensureDir();
  fs.writeFileSync(STORE_FILE, JSON.stringify(memoryStore, null, 2), 'utf8');
}

function buildEmptyStore() {
  const empty = {};
  for (const c of COLLECTIONS) empty[c] = [];
  // Keep public CIB&RC approved crop label reference data (not dummy shop data)
  empty.cropLabels = buildSeedData().cropLabels || [];
  return empty;
}

function loadJsonStore() {
  ensureDir();
  const shouldSeedDemo = String(process.env.SEED_DEMO_DATA || 'false').toLowerCase() === 'true';
  if (fs.existsSync(STORE_FILE)) {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    memoryStore = JSON.parse(raw);
    for (const c of COLLECTIONS) {
      if (!Array.isArray(memoryStore[c])) memoryStore[c] = [];
    }
    if (!memoryStore.cropLabels.length) {
      memoryStore.cropLabels = buildSeedData().cropLabels || [];
      saveJsonStore();
    }
  } else {
    memoryStore = shouldSeedDemo ? buildSeedData() : buildEmptyStore();
    saveJsonStore();
  }
}

function matchesQuery(doc, query = {}) {
  return Object.entries(query).every(([k, v]) => {
    if (v === undefined) return true;
    const val = k === '_id' ? doc._id || doc.id : doc[k];
    if (v && typeof v === 'object' && !(v instanceof RegExp)) {
      if ('$in' in v) return v.$in.includes(val);
      if ('$ne' in v) return val !== v.$ne;
      return JSON.stringify(val) === JSON.stringify(v);
    }
    if (v instanceof RegExp) return v.test(String(val ?? ''));
    return val === v;
  });
}

function normalizeDoc(doc) {
  if (!doc) return null;
  const plain = doc.toObject ? doc.toObject() : { ...doc };
  plain._id = String(plain._id || plain.id || '');
  plain.id = plain._id;
  return plain;
}

function applyReadDecrypt(collection, doc) {
  if (!doc) return doc;
  return collection === 'organizations' ? decryptOrgSecrets(doc) : doc;
}

function applyWriteEncrypt(collection, doc) {
  if (!doc) return doc;
  return collection === 'organizations' ? encryptOrgSecrets(doc) : doc;
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const shouldSeedDemo = String(process.env.SEED_DEMO_DATA || 'false').toLowerCase() === 'true';

  if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      dbMode = 'mongo';
      console.log('[DB] Connected to MongoDB successfully.');
      // Only seed public approved CIB&RC crop label reference data if missing
      const labelCount = await Models.cropLabels.countDocuments();
      if (labelCount === 0) {
        const labels = buildSeedData().cropLabels || [];
        if (labels.length) await Models.cropLabels.insertMany(labels);
        console.log('[DB] Loaded approved CIB&RC crop label reference data.');
      }
      // Demo shop seeding is strictly opt-in via SEED_DEMO_DATA=true
      if (shouldSeedDemo) {
        const orgCount = await Models.organizations.countDocuments();
        if (orgCount === 0) {
          const seed = buildSeedData();
          for (const [col, items] of Object.entries(seed)) {
            if (col === 'cropLabels') continue;
            if (items.length && Models[col]) {
              const withOrg =
                col === 'organizations'
                  ? items
                  : items.map((item) => ({ ...item, orgId: item.orgId || 'org_agrishield_001' }));
              await Models[col].insertMany(withOrg);
            }
          }
          console.log('[DB] SEED_DEMO_DATA=true: seeded demo shop data.');
        }
      }
      return dbMode;
    } catch (err) {
      console.error(`[DB] MongoDB connection failed (${err.message}).`);
      if (process.env.REQUIRE_MONGODB === 'true') {
        throw err;
      }
      console.warn('[DB] Falling back to persistent local JSON store (set REQUIRE_MONGODB=true in prod to fail fast).');
    }
  }
  loadJsonStore();
  dbMode = 'json';
  console.log(`[DB] Persistent local store ready at ${STORE_FILE}`);
  return dbMode;
}

export function getDbMode() {
  return dbMode;
}

export const db = {
  async find(collection, query = {}) {
    if (dbMode === 'mongo') {
      const docs = await Models[collection].find(query).lean();
      return docs.map((d) => applyReadDecrypt(collection, normalizeDoc(d)));
    }
    return (memoryStore[collection] || [])
      .filter((d) => matchesQuery(d, query))
      .map((d) => applyReadDecrypt(collection, { ...d }));
  },

  async findOne(collection, query = {}) {
    if (dbMode === 'mongo') {
      const doc = await Models[collection].findOne(query).lean();
      return applyReadDecrypt(collection, normalizeDoc(doc));
    }
    const found = (memoryStore[collection] || []).find((d) => matchesQuery(d, query));
    return found ? applyReadDecrypt(collection, { ...found }) : null;
  },

  async findById(collection, id) {
    if (!id) return null;
    if (dbMode === 'mongo') {
      try {
        const doc = await Models[collection].findById(id).lean();
        return applyReadDecrypt(collection, normalizeDoc(doc));
      } catch {
        return null;
      }
    }
    const found = (memoryStore[collection] || []).find((d) => String(d._id) === String(id));
    return found ? applyReadDecrypt(collection, { ...found }) : null;
  },

  async create(collection, data) {
    const now = new Date().toISOString();
    const toStore = applyWriteEncrypt(collection, data);
    if (dbMode === 'mongo') {
      const doc = await Models[collection].create({ ...toStore });
      return applyReadDecrypt(collection, normalizeDoc(doc));
    }
    const id = data._id ? String(data._id) : uuidv4().replace(/-/g, '').slice(0, 24);
    const record = { ...toStore, _id: id, id, createdAt: now, updatedAt: now };
    if (!memoryStore[collection]) memoryStore[collection] = [];
    memoryStore[collection].push(record);
    saveJsonStore();
    return applyReadDecrypt(collection, { ...record });
  },

  async updateById(collection, id, patch) {
    const now = new Date().toISOString();
    const toStore = applyWriteEncrypt(collection, patch);
    if (dbMode === 'mongo') {
      const doc = await Models[collection].findByIdAndUpdate(id, { $set: toStore }, { new: true }).lean();
      return applyReadDecrypt(collection, normalizeDoc(doc));
    }
    const list = memoryStore[collection] || [];
    const idx = list.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...toStore, _id: list[idx]._id, id: list[idx]._id, updatedAt: now };
    saveJsonStore();
    return applyReadDecrypt(collection, { ...list[idx] });
  },

  async deleteById(collection, id) {
    if (dbMode === 'mongo') {
      await Models[collection].findByIdAndDelete(id);
      return true;
    }
    const list = memoryStore[collection] || [];
    const idx = list.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return false;
    list.splice(idx, 1);
    saveJsonStore();
    return true;
  },

  async dumpTenant(orgId) {
    const out = {};
    for (const c of COLLECTIONS) {
      if (c === 'organizations') {
        const org = await this.findById('organizations', orgId);
        out[c] = org ? [org] : [];
      } else if (c === 'cropLabels') {
        out[c] = await this.find('cropLabels');
      } else {
        out[c] = await this.find(c, { orgId });
      }
    }
    return out;
  },

  async dumpAll() {
    const out = {};
    for (const c of COLLECTIONS) {
      out[c] = await this.find(c);
    }
    return out;
  },

  async resetToSeed() {
    const seed = buildSeedData();
    if (dbMode === 'mongo') {
      for (const c of COLLECTIONS) {
        await Models[c].deleteMany({});
        if (seed[c]?.length) {
          const withOrg =
            c === 'organizations' || c === 'cropLabels'
              ? seed[c]
              : seed[c].map((item) => ({ ...item, orgId: item.orgId || 'org_agrishield_001' }));
          await Models[c].insertMany(withOrg);
        }
      }
      return true;
    }
    for (const c of COLLECTIONS) {
      if (c !== 'organizations' && c !== 'cropLabels') {
        seed[c] = (seed[c] || []).map((item) => ({ ...item, orgId: item.orgId || 'org_agrishield_001' }));
      }
    }
    memoryStore = seed;
    saveJsonStore();
    return true;
  },
};

// Multi-tenant scoped DB wrapper: guarantees strict data isolation per shop (orgId)
export function tenantDb(orgId) {
  const scope = (q = {}) => ({ ...q, orgId });
  return {
    orgId,
    find: (col, q = {}) => (col === 'cropLabels' ? db.find(col, q) : db.find(col, scope(q))),
    findOne: (col, q = {}) => (col === 'cropLabels' ? db.findOne(col, q) : db.findOne(col, scope(q))),
    async findById(col, id) {
      const doc = await db.findById(col, id);
      if (!doc) return null;
      if (col === 'organizations') return String(doc._id) === String(orgId) ? doc : null;
      if (col === 'cropLabels') return doc;
      return String(doc.orgId) === String(orgId) ? doc : null;
    },
    create: (col, data) => db.create(col, col === 'organizations' ? data : { ...data, orgId }),
    async updateById(col, id, patch) {
      const existing = await this.findById(col, id);
      if (!existing) return null;
      return db.updateById(col, id, col === 'organizations' ? patch : { ...patch, orgId });
    },
    async deleteById(col, id) {
      const existing = await this.findById(col, id);
      if (!existing) return false;
      return db.deleteById(col, id);
    },
  };
}
