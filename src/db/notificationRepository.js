import { query } from './pool.js';

export function insertBookingNotification(userId, bookingId, title, message) {
  return query(
    `INSERT INTO notifications (user_id, booking_id, type, title, message)
       VALUES ($1, $2, 'booking_confirmed', $3, $4)`,
    [userId, bookingId, title, message],
  );
}

export function insertPaymentNotification(userId, bookingId, title, message) {
  return query(
    `INSERT INTO notifications (user_id, booking_id, type, title, message)
       VALUES ($1, $2, 'payment_verified', $3, $4)`,
    [userId, bookingId, title, message],
  );
}

export function findCustomerNotifications(userId) {
  return query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
}

export function markNotificationsRead(userId, ids) {
  return query(
    `UPDATE notifications
       SET read = TRUE, read_at = NOW()
       WHERE user_id = $1 AND id::text = ANY($2::text[])
       RETURNING id`,
    [userId, ids],
  );
}

export function insertCompletionNotification(userId, bookingId, title, message) {
  return query(
    `INSERT INTO notifications (user_id, booking_id, type, title, message)
       VALUES ($1, $2, 'service_completed', $3, $4)`,
    [userId, bookingId, title, message],
  );
}

export function findMechanicNotifications(userId) {
  return query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
    [userId],
  );
}
