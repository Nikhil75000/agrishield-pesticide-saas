import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { db } from '../config/db.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import { maskOrgSecrets } from '../utils/crypto.js';

const router = express.Router();
const oidcStates = new Map();

function buildDefaultAvatar(name) {
  return `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name || 'Shop Owner')}&backgroundColor=059669&textColor=ffffff`;
}

async function getAuthConfig() {
  // Prefer env vars for production multi-tenant SSO; fallback to any org config if set
  const orgs = await db.find('organizations');
  const firstWithAuth = orgs.find((o) => o.authSettings?.googleClientId || o.authSettings?.oidcIssuer) || {};
  const s = firstWithAuth.authSettings || {};
  return {
    googleClientId: process.env.GOOGLE_CLIENT_ID || s.googleClientId || '',
    oidcIssuer: (process.env.OIDC_ISSUER || s.oidcIssuer || '').replace(/\/+$/, ''),
    oidcClientId: process.env.OIDC_CLIENT_ID || s.oidcClientId || '',
    oidcClientSecret: process.env.OIDC_CLIENT_SECRET || s.oidcClientSecret || '',
    oidcRedirectUri: process.env.OIDC_REDIRECT_URI || s.oidcRedirectUri || 'http://localhost:5000/api/auth/oidc/callback',
  };
}

// Provision a BRAND NEW, completely fresh isolated shop workspace (zero dummy data!)
async function provisionFreshTenant({ ownerName, ownerPicture, shopName, shopTier, phone, email }) {
  const cleanShopName = String(shopName || `${ownerName}'s Agro Shop`).trim();
  const prefix = cleanShopName
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 2)
    .toUpperCase() || 'AS';

  const org = await db.create('organizations', {
    name: cleanShopName,
    shopTier: ['small', 'medium', 'wholesale'].includes(shopTier) ? shopTier : 'small',
    gstin: '',
    phone: String(phone || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    address: '',
    city: '',
    state: '',
    upiId: '',
    invoicePrefix: prefix,
    maxDiscountPercent: 12,
    lowStockDefault: 20,
    expiryAlertDays: 90,
    currency: 'INR',
    ownerName,
    ownerPicture,
    authSettings: {
      googleClientId: '',
      oidcIssuer: '',
      oidcClientId: '',
      oidcClientSecret: '',
      oidcRedirectUri: process.env.OIDC_REDIRECT_URI || 'http://localhost:5000/api/auth/oidc/callback',
    },
    aiSettings: {
      geminiApiKey: '',
      groqApiKey: '',
      hfApiToken: '',
      whatsappAccessToken: '',
      whatsappPhoneNumberId: '',
      weatherLat: Number(process.env.DEFAULT_LAT || 19.9975),
      weatherLon: Number(process.env.DEFAULT_LON || 73.7898),
      weatherLocationName: 'Nashik, Maharashtra',
    },
  });

  const branch = await db.create('branches', {
    orgId: org._id,
    name: `${cleanShopName} — Main Branch`,
    code: 'MAIN',
    address: '',
    city: '',
    state: '',
    phone: String(phone || '').trim(),
    licenceNo: '',
    isMain: true,
  });

  return { org, branch };
}

async function upsertOidcUser({ email, name, picture, sub, provider }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('OIDC provider did not return an email address');

  const displayName = String(name || cleanEmail.split('@')[0]).trim();
  const avatarUrl = picture || buildDefaultAvatar(displayName);

  let user = await db.findOne('users', { email: cleanEmail });
  let org = null;
  if (!user) {
    // Brand new shop owner -> provision completely fresh empty workspace!
    const createdTenant = await provisionFreshTenant({
      ownerName: displayName,
      ownerPicture: avatarUrl,
      shopName: `${displayName}'s Agro Shop`,
      shopTier: 'small',
      phone: '',
      email: cleanEmail,
    });
    org = createdTenant.org;

    const randomPass = crypto.randomBytes(24).toString('hex');
    user = await db.create('users', {
      orgId: org._id,
      name: displayName,
      email: cleanEmail,
      phone: '',
      passwordHash: await bcrypt.hash(randomPass, 10),
      role: 'owner',
      branchId: createdTenant.branch._id,
      avatarUrl,
      authProvider: provider,
      oidcSub: sub || '',
      active: true,
    });
  } else {
    user = await db.updateById('users', user._id, {
      name: displayName || user.name,
      avatarUrl: picture || user.avatarUrl || buildDefaultAvatar(displayName),
      authProvider: provider,
      oidcSub: sub || user.oidcSub || '',
    });
    org = await db.findById('organizations', user.orgId);
    if (org && user.role === 'owner') {
      org = await db.updateById('organizations', org._id, {
        ownerName: user.name,
        ownerPicture: user.avatarUrl,
      });
    }
  }

  return { user, org };
}

function formatUser(user) {
  return {
    id: user._id,
    orgId: user.orgId || '',
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    phone: user.phone || '',
    avatarUrl: user.avatarUrl || buildDefaultAvatar(user.name),
    authProvider: user.authProvider || 'local',
  };
}

// Public provider discovery for LoginPage
router.get('/providers', async (_req, res) => {
  const cfg = await getAuthConfig();
  const demoEnabled = String(process.env.SEED_DEMO_DATA || 'false').toLowerCase() === 'true';
  res.json({
    demoEnabled,
    google: {
      enabled: Boolean(cfg.googleClientId),
      clientId: cfg.googleClientId || null,
    },
    oidc: {
      enabled: Boolean(cfg.oidcIssuer && cfg.oidcClientId),
      issuer: cfg.oidcIssuer || null,
      redirectUri: cfg.oidcRedirectUri,
    },
  });
});

// Register new shop owner account -> FRESH ISOLATED SHOP (NO DUMMY DATA!)
router.post('/register', async (req, res) => {
  const { name, shopName, shopTier, email, phone, password, avatarUrl } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Owner name, email, and password are required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const existing = await db.findOne('users', { email: cleanEmail });
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  const cleanName = String(name).trim();
  const pic = String(avatarUrl || '').trim() || buildDefaultAvatar(cleanName);

  const { org, branch } = await provisionFreshTenant({
    ownerName: cleanName,
    ownerPicture: pic,
    shopName,
    shopTier,
    phone,
    email: cleanEmail,
  });

  const user = await db.create('users', {
    orgId: org._id,
    name: cleanName,
    email: cleanEmail,
    phone: String(phone || '').trim(),
    passwordHash: await bcrypt.hash(String(password), 10),
    role: 'owner',
    branchId: branch._id,
    avatarUrl: pic,
    authProvider: 'local',
    oidcSub: '',
    active: true,
  });

  const token = signToken(user);
  await logAudit(formatUser(user), 'REGISTER_OWNER', 'Organization', org._id, `Created fresh shop workspace "${org.name}" for ${cleanName}`);

  res.status(201).json({
    token,
    user: formatUser(user),
    organization: maskOrgSecrets(org),
    branches: [branch],
  });
});

// Local email/password login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const user = await db.findOne('users', { email: String(email).trim().toLowerCase() });
  if (!user || !user.active) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signToken(user);
  const formatted = formatUser(user);
  await logAudit(formatted, 'LOGIN', 'User', user._id, `${user.name} signed in`);

  const org = user.orgId ? await db.findById('organizations', user.orgId) : (await db.find('organizations'))[0] || null;
  const branches = user.orgId ? await db.find('branches', { orgId: user.orgId }) : await db.find('branches');

  res.json({
    token,
    user: formatted,
    organization: maskOrgSecrets(org),
    branches,
  });
});

// Real Google Sign-In
router.post('/google', async (req, res) => {
  const { credential } = req.body || {};
  if (!credential) return res.status(400).json({ error: 'Google ID token (credential) is required' });

  const cfg = await getAuthConfig();
  if (!cfg.googleClientId) {
    return res.status(400).json({
      error: 'GOOGLE_CLIENT_ID is not configured yet. Add it in server/.env.',
    });
  }

  try {
    const verifyResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!verifyResp.ok) {
      return res.status(401).json({ error: 'Invalid or expired Google ID token' });
    }
    const claims = await verifyResp.json();

    if (claims.aud !== cfg.googleClientId) {
      return res.status(401).json({ error: 'Google token audience (aud) does not match GOOGLE_CLIENT_ID' });
    }
    if (String(claims.email_verified) !== 'true') {
      return res.status(401).json({ error: 'Google email is not verified' });
    }

    const { user, org } = await upsertOidcUser({
      email: claims.email,
      name: claims.name,
      picture: claims.picture,
      sub: claims.sub,
      provider: 'google',
    });

    const token = signToken(user);
    const formatted = formatUser(user);
    await logAudit(formatted, 'LOGIN_GOOGLE', 'User', user._id, `${user.name} signed in with Google`);
    const branches = await db.find('branches', { orgId: user.orgId });

    res.json({ token, user: formatted, organization: maskOrgSecrets(org), branches });
  } catch (err) {
    console.error('[Auth] Google OIDC verification error:', err.message);
    res.status(502).json({ error: `Could not verify Google token: ${err.message}` });
  }
});

// Standard OIDC Authorization Code Flow — Start
router.get('/oidc/login', async (_req, res) => {
  const cfg = await getAuthConfig();
  if (!cfg.oidcIssuer || !cfg.oidcClientId) {
    return res.status(400).json({ error: 'OIDC_ISSUER and OIDC_CLIENT_ID are not configured.' });
  }
  try {
    const discResp = await fetch(`${cfg.oidcIssuer}/.well-known/openid-configuration`);
    if (!discResp.ok) throw new Error(`Discovery failed (${discResp.status})`);
    const disc = await discResp.json();

    const state = crypto.randomBytes(16).toString('hex');
    const nonce = crypto.randomBytes(16).toString('hex');
    oidcStates.set(state, { createdAt: Date.now(), nonce });
    for (const [k, v] of oidcStates.entries()) {
      if (Date.now() - v.createdAt > 10 * 60 * 1000) oidcStates.delete(k);
    }

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.oidcClientId,
      redirect_uri: cfg.oidcRedirectUri,
      scope: 'openid profile email',
      state,
      nonce,
    });

    res.redirect(`${disc.authorization_endpoint}?${params.toString()}`);
  } catch (err) {
    console.error('[OIDC] Login init error:', err.message);
    res.status(500).json({ error: `OIDC discovery failed: ${err.message}` });
  }
});

// Standard OIDC Authorization Code Flow — Callback
router.get('/oidc/callback', async (req, res) => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`${clientUrl}/?authError=${encodeURIComponent(String(error))}`);
  }
  if (!code || !state || !oidcStates.has(String(state))) {
    return res.redirect(`${clientUrl}/?authError=${encodeURIComponent('Invalid or expired OIDC state')}`);
  }
  oidcStates.delete(String(state));

  const cfg = await getAuthConfig();
  try {
    const discResp = await fetch(`${cfg.oidcIssuer}/.well-known/openid-configuration`);
    const disc = await discResp.json();

    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      code: String(code),
      redirect_uri: cfg.oidcRedirectUri,
      client_id: cfg.oidcClientId,
      client_secret: cfg.oidcClientSecret,
    });

    const tokenResp = await fetch(disc.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });
    if (!tokenResp.ok) throw new Error(`Token exchange failed (${tokenResp.status})`);
    const tokens = await tokenResp.json();

    let claims = {};
    if (disc.userinfo_endpoint && tokens.access_token) {
      const uiResp = await fetch(disc.userinfo_endpoint, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (uiResp.ok) claims = await uiResp.json();
    }
    if (!claims.email && tokens.id_token) {
      const payloadB64 = tokens.id_token.split('.')[1];
      claims = { ...JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')), ...claims };
    }

    const { user } = await upsertOidcUser({
      email: claims.email,
      name: claims.name || claims.preferred_username,
      picture: claims.picture,
      sub: claims.sub,
      provider: 'oidc',
    });

    const jwtToken = signToken(user);
    await logAudit(formatUser(user), 'LOGIN_OIDC', 'User', user._id, `${user.name} signed in via OIDC`);
    res.redirect(`${clientUrl}/?authToken=${encodeURIComponent(jwtToken)}`);
  } catch (err) {
    console.error('[OIDC] Callback error:', err.message);
    res.redirect(`${clientUrl}/?authError=${encodeURIComponent(err.message)}`);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  const org = await req.tdb.findById('organizations', req.user.orgId);
  const branches = await req.tdb.find('branches');
  res.json({
    user: {
      ...req.user,
      avatarUrl: req.user.avatarUrl || buildDefaultAvatar(req.user.name),
    },
    organization: maskOrgSecrets(org),
    branches,
  });
});

router.get('/demo-accounts', async (_req, res) => {
  if (String(process.env.SEED_DEMO_DATA || 'false').toLowerCase() !== 'true') {
    return res.json([]);
  }
  const users = await db.find('users');
  res.json(
    users.slice(0, 4).map((u) => ({
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.avatarUrl || buildDefaultAvatar(u.name),
      passwordHint: u.role === 'owner' ? 'admin123' : 'staff123',
    }))
  );
});

export default router;
