import { query } from './pool.js';

export function insertSession({ userId, tokenHash, role, ipAddress, userAgent, expiresAt }, runQuery = query) {
  return runQuery(
    `INSERT INTO auth_sessions (user_id, token_hash, role, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, tokenHash, role, ipAddress, userAgent, expiresAt],
  );
}

export function revokeSession(tokenHash) {
  return query(
    'UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
    [tokenHash],
  );
}

export function findActiveSession(tokenHash, runQuery = query) {
  return runQuery(
    `SELECT u.*, s.id AS session_id
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );
}
