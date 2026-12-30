import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'url';
import { db } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const KEY_PAIR_FILE = path.join(DATA_DIR, 'oidc-rsa-keys.json');

// Auto-generate and persist an RSA-2048 keypair for real RS256 OIDC ID tokens & JWKS
function getRsaKeyPair() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(KEY_PAIR_FILE)) {
    return JSON.parse(fs.readFileSync(KEY_PAIR_FILE, 'utf8'));
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const kid = `agrishield-key-${Date.now().toString(36)}`;
  const jwk = crypto.createPublicKey(publicKey).export({ format: 'jwk' });
  const data = {
    kid,
    publicKey,
    privateKey,
    jwk: { ...jwk, kid, use: 'sig', alg: 'RS256' },
  };
  fs.writeFileSync(KEY_PAIR_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
  return data;
}

const rsaKeys = getRsaKeyPair();
const authCodes = new Map(); // code -> { userId, clientId, redirectUri, scope, nonce, codeChallenge, expiresAt }
const accessTokens = new Map(); // token -> { userId, scope, clientId, expiresAt }

function getIssuer(req) {
  const base = process.env.OIDC_SELF_ISSUER || `${req.protocol}://${req.get('host')}/oidc`;
  return base.replace(/\/+$/, '');
}

const router = express.Router();

// 1. Standard OIDC Discovery Document
router.get('/.well-known/openid-configuration', (req, res) => {
  const issuer = getIssuer(req);
  res.json({
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    userinfo_endpoint: `${issuer}/userinfo`,
    jwks_uri: `${issuer}/jwks.json`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: ['openid', 'profile', 'email'],
    token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
    code_challenge_methods_supported: ['S256', 'plain'],
    claims_supported: ['sub', 'name', 'email', 'email_verified', 'picture', 'role', 'org_id'],
  });
});

// 2. Public JWKS Endpoint for verifying RS256 ID Tokens
router.get('/jwks.json', (_req, res) => {
  res.json({ keys: [rsaKeys.jwk] });
});

// 3. Hosted Authorization / Login Consent Page (GET)
router.get('/authorize', async (req, res) => {
  const { client_id, redirect_uri, response_type, scope = 'openid profile email', state = '', nonce = '', code_challenge = '', error = '' } = req.query;
  if (response_type !== 'code') {
    return res.status(400).send('Unsupported response_type. Only "code" is supported.');
  }
  const client = await db.findOne('oidcClients', { clientId: String(client_id || ''), active: true });
  if (!client) {
    return res.status(400).send('Invalid or inactive client_id.');
  }
  if (!redirect_uri || !(client.redirectUris || []).includes(String(redirect_uri))) {
    return res.status(400).send('Invalid redirect_uri for this OIDC client.');
  }

  const esc = (s) => String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Sign in — AgriShield Self-Hosted OIDC</title>
  <style>
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:#0f172a; color:#f8fafc; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:16px; }
    .card { width:100%; max-width:400px; background:#1e293b; border:1px solid #334155; border-radius:20px; padding:28px; box-shadow:0 20px 50px rgba(0,0,0,.45); }
    .badge { display:inline-block; background:#065f46; color:#a7f3d0; font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; margin-bottom:12px; }
    h1 { margin:0 0 6px; font-size:20px; }
    p { margin:0 0 18px; font-size:13px; color:#94a3b8; }
    label { display:block; font-size:12px; font-weight:600; margin-bottom:6px; color:#cbd5e1; }
    input { width:100%; box-sizing:border-box; padding:10px 12px; border-radius:10px; border:1px solid #475569; background:#0f172a; color:#fff; margin-bottom:14px; font-size:14px; }
    button { width:100%; padding:11px; border:none; border-radius:10px; background:#059669; color:#fff; font-weight:700; font-size:14px; cursor:pointer; }
    button:hover { background:#047857; }
    .err { background:#7f1d1d; color:#fecaca; padding:10px; border-radius:10px; font-size:12px; margin-bottom:14px; }
    .scopes { font-size:11px; color:#94a3b8; margin-top:14px; text-align:center; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Self-Hosted OIDC Provider</span>
    <h1>Sign in to ${esc(client.name)}</h1>
    <p>Authenticate using your AgriShield account (Zero third-party fees).</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ''}
    <form method="POST" action="/oidc/authorize">
      <input type="hidden" name="client_id" value="${esc(client_id)}" />
      <input type="hidden" name="redirect_uri" value="${esc(redirect_uri)}" />
      <input type="hidden" name="scope" value="${esc(scope)}" />
      <input type="hidden" name="state" value="${esc(state)}" />
      <input type="hidden" name="nonce" value="${esc(nonce)}" />
      <input type="hidden" name="code_challenge" value="${esc(code_challenge)}" />
      <label>Email</label>
      <input type="email" name="email" required placeholder="you@shop.in" />
      <label>Password</label>
      <input type="password" name="password" required placeholder="••••••••" />
      <button type="submit">Authorize & Continue</button>
    </form>
    <div class="scopes">Requested scopes: <code>${esc(scope)}</code></div>
  </div>
</body>
</html>`);
});

// 4. Handle Authorization Login POST -> Redirect with Authorization Code
router.post('/authorize', express.urlencoded({ extended: false }), async (req, res) => {
  const { client_id, redirect_uri, scope = 'openid profile email', state = '', nonce = '', code_challenge = '', email, password } = req.body || {};
  const client = await db.findOne('oidcClients', { clientId: String(client_id || ''), active: true });
  if (!client || !(client.redirectUris || []).includes(String(redirect_uri))) {
    return res.status(400).send('Invalid client or redirect_uri.');
  }

  const user = await db.findOne('users', { email: String(email || '').trim().toLowerCase() });
  if (!user || !user.active || !(await bcrypt.compare(String(password || ''), user.passwordHash))) {
    const qs = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: 'code',
      scope,
      state,
      nonce,
      code_challenge,
      error: 'Invalid email or password',
    });
    return res.redirect(`/oidc/authorize?${qs.toString()}`);
  }

  const code = crypto.randomBytes(24).toString('hex');
  authCodes.set(code, {
    userId: user._id,
    clientId: client.clientId,
    redirectUri: redirect_uri,
    scope,
    nonce,
    codeChallenge: code_challenge,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  const redirect = new URL(redirect_uri);
  redirect.searchParams.set('code', code);
  if (state) redirect.searchParams.set('state', state);
  res.redirect(redirect.toString());
});

// 5. Token Endpoint (Exchanges auth code for RS256 id_token + access_token)
router.post('/token', express.urlencoded({ extended: false }), async (req, res) => {
  let { grant_type, code, redirect_uri, client_id, client_secret, code_verifier } = req.body || {};

  // Support HTTP Basic auth for client_id & client_secret
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Basic ')) {
    const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
    const [cid, csec] = decoded.split(':');
    client_id = client_id || cid;
    client_secret = client_secret || csec;
  }

  if (grant_type !== 'authorization_code') {
    return res.status(400).json({ error: 'unsupported_grant_type' });
  }
  const entry = authCodes.get(String(code || ''));
  if (!entry || entry.expiresAt < Date.now()) {
    return res.status(400).json({ error: 'invalid_grant', error_description: 'Code invalid or expired' });
  }
  authCodes.delete(String(code));

  const client = await db.findOne('oidcClients', { clientId: String(client_id || ''), active: true });
  if (!client || client.clientId !== entry.clientId || client.clientSecret !== client_secret) {
    return res.status(401).json({ error: 'invalid_client' });
  }
  if (redirect_uri && redirect_uri !== entry.redirectUri) {
    return res.status(400).json({ error: 'invalid_grant', error_description: 'redirect_uri mismatch' });
  }
  if (entry.codeChallenge && code_verifier) {
    const s256 = crypto.createHash('sha256').update(code_verifier).digest('base64url');
    if (s256 !== entry.codeChallenge && code_verifier !== entry.codeChallenge) {
      return res.status(400).json({ error: 'invalid_grant', error_description: 'PKCE verification failed' });
    }
  }

  const user = await db.findById('users', entry.userId);
  if (!user) return res.status(400).json({ error: 'invalid_grant' });

  const issuer = getIssuer(req);
  const nowSec = Math.floor(Date.now() / 1000);
  const idTokenPayload = {
    iss: issuer,
    sub: user._id,
    aud: client.clientId,
    iat: nowSec,
    exp: nowSec + 3600,
    name: user.name,
    email: user.email,
    email_verified: true,
    picture: user.avatarUrl || '',
    role: user.role,
    org_id: user.orgId || '',
    ...(entry.nonce ? { nonce: entry.nonce } : {}),
  };

  const idToken = jwt.sign(idTokenPayload, rsaKeys.privateKey, {
    algorithm: 'RS256',
    keyid: rsaKeys.kid,
  });
  const accessToken = crypto.randomBytes(32).toString('hex');
  accessTokens.set(accessToken, {
    userId: user._id,
    scope: entry.scope,
    clientId: client.clientId,
    expiresAt: Date.now() + 3600 * 1000,
  });

  res.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: 3600,
    id_token: idToken,
    scope: entry.scope,
  });
});

// 6. Standard UserInfo Endpoint
router.get('/userinfo', async (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const session = accessTokens.get(token);
  if (!session || session.expiresAt < Date.now()) {
    return res.status(401).json({ error: 'invalid_token' });
  }
  const user = await db.findById('users', session.userId);
  if (!user) return res.status(404).json({ error: 'user_not_found' });

  res.json({
    sub: user._id,
    name: user.name,
    email: user.email,
    email_verified: true,
    picture: user.avatarUrl || '',
    role: user.role,
    org_id: user.orgId || '',
  });
});

// --- Management API for Owners to Create & Distribute OIDC Clients ---
router.get('/clients', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const clients = await req.tdb.find('oidcClients');
  res.json({
    issuer: getIssuer(req),
    discoveryUrl: `${getIssuer(req)}/.well-known/openid-configuration`,
    jwksUrl: `${getIssuer(req)}/jwks.json`,
    clients,
  });
});

router.post('/clients', requireAuth, requireRole('owner'), async (req, res) => {
  const { name, redirectUris } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Application name is required' });
  const uris = Array.isArray(redirectUris)
    ? redirectUris
    : String(redirectUris || 'http://localhost:5000/api/auth/oidc/callback')
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

  const client = await req.tdb.create('oidcClients', {
    name: String(name).trim(),
    clientId: `as_client_${crypto.randomBytes(8).toString('hex')}`,
    clientSecret: `as_sec_${crypto.randomBytes(20).toString('hex')}`,
    redirectUris: uris,
    scopes: ['openid', 'profile', 'email'],
    active: true,
    createdBy: req.user.name,
  });
  await logAudit(req.user, 'OIDC_CLIENT_CREATED', 'OidcClient', client._id, `Issued OIDC client "${client.name}"`);
  res.status(201).json(client);
});

router.delete('/clients/:id', requireAuth, requireRole('owner'), async (req, res) => {
  const ok = await req.tdb.deleteById('oidcClients', req.params.id);
  if (!ok) return res.status(404).json({ error: 'OIDC client not found' });
  await logAudit(req.user, 'OIDC_CLIENT_DELETED', 'OidcClient', req.params.id, 'Revoked OIDC client');
  res.json({ ok: true });
});

export default router;
