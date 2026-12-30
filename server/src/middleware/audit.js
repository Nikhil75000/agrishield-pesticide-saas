import { db } from '../config/db.js';

export async function logAudit(user, action, entity, entityId, summary, details = {}) {
  try {
    await db.create('auditLogs', {
      orgId: user?.orgId || '',
      userId: user?.id || 'system',
      userName: user?.name || 'System Automation',
      role: user?.role || 'system',
      action,
      entity,
      entityId: String(entityId || ''),
      summary,
      details,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Audit] Failed to write log:', err.message);
  }
}
