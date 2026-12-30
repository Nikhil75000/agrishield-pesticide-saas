import jwt from 'jsonwebtoken';
import { db, tenantDb } from '../config/db.js';

const SECRET = process.env.JWT_SECRET || 'agrishield-dev-secret-change-in-production';

export function signToken(user) {
  return jwt.sign(
    {
      id: user._id,
      orgId: user.orgId || '',
      email: user.email,
      name: user.name,
      role: user.role,
      branchId: user.branchId,
    },
    SECRET,
    { expiresIn: '7d' }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, SECRET);
    const user = await db.findById('users', payload.id);
    if (!user || !user.active) {
      return res.status(401).json({ error: 'User not active' });
    }
    const orgId = user.orgId || payload.orgId || 'org_agrishield_001';
    req.user = {
      id: user._id,
      orgId,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
      phone: user.phone || '',
      avatarUrl: user.avatarUrl || '',
      authProvider: user.authProvider || 'local',
    };
    req.tdb = tenantDb(orgId);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(', ')}` });
    }
    next();
  };
}
