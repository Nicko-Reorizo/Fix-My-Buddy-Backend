import { query } from './pool.js';

export function findSupportMessages(userId) {
  return query(
    `SELECT * FROM support_messages WHERE user_id = $1 ORDER BY created_at ASC`,
    [userId],
  );
}

export function upsertSupportMessage(userId, body, clientId) {
  return query(
    `INSERT INTO support_messages (user_id, sender, body, client_id)
       VALUES ($1, 'customer', $2, $3)
       ON CONFLICT (user_id, client_id) DO UPDATE SET body = EXCLUDED.body
       RETURNING *`,
    [userId, body, clientId],
  );
}

export function findDisputes(userId) {
  return query(
    `SELECT * FROM disputes WHERE user_id = $1 ORDER BY updated_at DESC`,
    [userId],
  );
}

export function upsertDispute({ reference, userId, bookingId, reason, subject, description, amountInQuestion, clientId, evidence }) {
  return query(
    `INSERT INTO disputes (
         reference, user_id, booking_id, reason, subject, description,
         amount_in_question, status, client_id, evidence
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'submitted', $8, $9::jsonb)
       ON CONFLICT (user_id, client_id) DO UPDATE SET updated_at = NOW()
       RETURNING *`,
    [reference, userId, bookingId, reason, subject, description, amountInQuestion, clientId, evidence],
  );
}
