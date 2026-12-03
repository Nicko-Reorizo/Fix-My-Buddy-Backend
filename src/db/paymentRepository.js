import { query } from './pool.js';

export function verifyCustomerPayment(reference, bookingId, userId) {
  return query(
    `UPDATE bookings
       SET payment_status = 'verified',
           paid_amount = quoted_amount,
           payment_reference = $1,
           receipt_available = TRUE,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2 AND customer_id = $3
       RETURNING *`,
    [reference, bookingId, userId],
  );
}

export function setPaymentReport(reference, bookingId, userId) {
  return query(
    `UPDATE bookings
       SET payment_status = 'pending_verification',
           payment_reference = $1,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2 AND customer_id = $3
       RETURNING payment_status`,
    [reference, bookingId, userId],
  );
}

export function verifyMechanicPayment(reference, bookingId) {
  return query(
    `UPDATE bookings
         SET payment_status = 'verified',
             paid_amount = quoted_amount,
             payment_reference = $1,
             receipt_available = TRUE,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
    [reference, bookingId],
  );
}

export function findMechanicEarnings(providerId) {
  return query(
    `SELECT * FROM bookings WHERE provider_id = $1 ORDER BY created_at DESC LIMIT 30`,
    [providerId],
  );
}
