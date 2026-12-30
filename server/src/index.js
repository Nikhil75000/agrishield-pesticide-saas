import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import http from 'http';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { connectDB, getDbMode } from './config/db.js';
import { processChatMessage } from './services/aiService.js';

import authRoutes from './routes/auth.js';
import searchRoutes from './routes/search.js';
import dashboardRoutes from './routes/dashboard.js';
import productRoutes from './routes/products.js';
import purchaseRoutes from './routes/purchases.js';
import salesRoutes from './routes/sales.js';
import customerRoutes from './routes/customers.js';
import complianceRoutes from './routes/compliance.js';
import accountsRoutes from './routes/accounts.js';
import aiRoutes from './routes/ai.js';
import branchRoutes from './routes/branches.js';
import systemRoutes from './routes/system.js';
import oidcProviderRoutes from './routes/oidcProvider.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET || 'agrishield-dev-secret-change-in-production';
const IS_PROD = process.env.NODE_ENV === 'production';

await connectDB();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
});

// Production security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self)');
  next();
});

// Lightweight in-memory rate limiter for auth endpoints (100 req / 15 min per IP)
const authHits = new Map();
function authRateLimit(req, res, next) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = authHits.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  authHits.set(ip, entry);
  if (entry.count > 100) {
    return res.status(429).json({ error: 'Too many authentication attempts. Please try again later.' });
  }
  next();
}

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'AgriShield Pesticide SaaS API',
    env: IS_PROD ? 'production' : 'development',
    dbMode: getDbMode(),
  });
});

app.use('/api/auth', authRateLimit, authRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/products', productRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/compliance', complianceRoutes);
app.use('/api/accounts', accountsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/system', systemRoutes);
app.use('/oidc', oidcProviderRoutes);
app.use('/api/oidc', oidcProviderRoutes);

// Serve built React frontend automatically in production (or whenever client/dist exists)
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/oidc') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// Authenticated Real-time Socket.IO Chatbot (scoped strictly to user's orgId)
io.on('connection', (socket) => {
  socket.on('chat:send', async (payload = {}) => {
    try {
      const token = payload.token || socket.handshake.auth?.token;
      let verifiedUser = null;
      if (token) {
        try {
          verifiedUser = jwt.verify(token, JWT_SECRET);
        } catch {
          return socket.emit('chat:error', { error: 'Session expired. Please sign in again.' });
        }
      }
      if (!verifiedUser?.orgId) {
        return socket.emit('chat:error', { error: 'Authentication required for realtime chatbot.' });
      }
      const reply = await processChatMessage(
        payload.message || '',
        verifiedUser,
        payload.sessionId || 'default'
      );
      socket.emit('chat:reply', reply);
    } catch (err) {
      socket.emit('chat:error', { error: err.message });
    }
  });
});

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: IS_PROD ? 'Internal server error' : err.message || 'Internal server error' });
});

server.listen(PORT, () => {
  console.log(`[AgriShield] API + Realtime Chatbot listening on http://localhost:${PORT} (DB: ${getDbMode()}, ENV: ${IS_PROD ? 'production' : 'development'})`);
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
