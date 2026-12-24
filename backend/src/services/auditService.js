const crypto = require("crypto");

/**
 * Ghi nhận Audit Log trong cùng transaction với thao tác nghiệp vụ.
 */
async function logAction(conn, { actor, action, entityType, entityId, details = null }) {
  await conn.query(
    `INSERT INTO audit_logs (id, actor_id, actor_username, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      actor.id,
      actor.username,
      action,
      entityType,
      String(entityId),
      details ? JSON.stringify(details) : null,
    ]
  );
}

module.exports = { logAction };
