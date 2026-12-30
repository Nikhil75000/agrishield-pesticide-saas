import express from 'express';
import bcrypt from 'bcryptjs';
import { db, getDbMode } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import {
  maskOrgSecrets,
  mergePreservingMaskedSecrets,
  encryptBackupPayload,
  getEncryptionStatus,
} from '../utils/crypto.js';

const router = express.Router();

router.get('/status', async (_req, res) => {
  res.json({ status: 'ok', dbMode: getDbMode(), timestamp: new Date().toISOString() });
});

router.get('/settings', requireAuth, async (req, res) => {
  const org = (await req.tdb.findById('organizations', req.user.orgId)) || {};
  const users = (await req.tdb.find('users')).map(({ passwordHash, ...u }) => u);
  res.json({
    organization: maskOrgSecrets(org),
    users,
    dbMode: getDbMode(),
    encryption: getEncryptionStatus(),
  });
});

router.put('/settings', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const org = await req.tdb.findById('organizations', req.user.orgId);
  if (!org) return res.status(404).json({ error: 'Organization not found' });
  const safePatch = mergePreservingMaskedSecrets(org, req.body);
  const updated = await req.tdb.updateById('organizations', org._id, safePatch);
  await logAudit(req.user, 'SETTINGS_UPDATED', 'Organization', org._id, `Updated shop settings (tier: ${updated.shopTier}, AES-256-GCM encrypted)`);
  res.json(maskOrgSecrets(updated));
});

router.post('/owner-profile', requireAuth, async (req, res) => {
  const { name, avatarUrl } = req.body || {};
  const cleanName = String(name || req.user.name).trim();
  const cleanPic = String(avatarUrl || '').trim();
  const updatedUser = await req.tdb.updateById('users', req.user.id, {
    name: cleanName,
    avatarUrl: cleanPic || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(cleanName)}&backgroundColor=059669&textColor=ffffff`,
  });
  if (req.user.role === 'owner') {
    const org = await req.tdb.findById('organizations', req.user.orgId);
    if (org) {
      await req.tdb.updateById('organizations', org._id, {
        ownerName: updatedUser.name,
        ownerPicture: updatedUser.avatarUrl,
      });
    }
  }
  await logAudit(req.user, 'OWNER_PROFILE_UPDATED', 'User', req.user.id, `Updated owner logo name to ${updatedUser.name}`);
  const { passwordHash, ...safe } = updatedUser;
  res.json({ user: { ...safe, id: safe._id } });
});

router.post('/users', requireAuth, requireRole('owner'), async (req, res) => {
  const { name, email, phone, password, role, branchId } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email, and password required' });
  const existing = await db.findOne('users', { email: email.toLowerCase() });
  if (existing) return res.status(409).json({ error: 'Email already exists' });
  const user = await req.tdb.create('users', {
    name,
    email: email.toLowerCase(),
    phone: phone || '',
    passwordHash: await bcrypt.hash(password, 10),
    role: role || 'cashier',
    branchId: branchId || req.user.branchId || '',
    active: true,
  });
  await logAudit(req.user, 'USER_CREATED', 'User', user._id, `Added staff ${user.name} (${user.role})`);
  const { passwordHash, ...safe } = user;
  res.status(201).json(safe);
});

router.get('/backup', requireAuth, requireRole('owner'), async (req, res) => {
  const dump = await db.dumpTenant(req.user.orgId);
  const isEncryptedDownload = String(req.query.encrypted || 'true') !== 'false';
  const payload = isEncryptedDownload ? encryptBackupPayload(dump) : dump;
  const suffix = isEncryptedDownload ? '.enc.json' : '.json';
  await logAudit(
    req.user,
    isEncryptedDownload ? 'ENCRYPTED_BACKUP_EXPORTED' : 'BACKUP_EXPORTED',
    'System',
    req.user.orgId,
    `Downloaded ${isEncryptedDownload ? 'AES-256-GCM encrypted' : 'plain'} shop backup`
  );
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="agrishield-backup-${new Date().toISOString().slice(0, 10)}${suffix}"`);
  res.send(JSON.stringify(payload, null, 2));
});

export default router;
