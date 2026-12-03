import { query, withTransaction } from './pool.js';

function lockCustomerBooking(execute, bookingId, userId) {
  return execute(
    'SELECT * FROM bookings WHERE id=$1 AND customer_id=$2 FOR UPDATE',
    [bookingId, userId],
  );
}

function lockReviewProvider(execute, providerId) {
  return execute(
    'SELECT id FROM mechanic_profiles WHERE id=$1 FOR UPDATE',
    [providerId],
  );
}

function findBookingReview(execute, bookingId) {
  return execute(
    'SELECT * FROM booking_reviews WHERE booking_id=$1',
    [bookingId],
  );
}

function upsertBookingReview(execute, { bookingId, customerId, providerId, rating, body, clientId }) {
  return execute(
    `INSERT INTO booking_reviews (booking_id,customer_id,provider_id,rating,body,version,client_id)
        VALUES ($1,$2,$3,$4,$5,1,$6)
        ON CONFLICT (booking_id) DO UPDATE SET rating=EXCLUDED.rating,body=EXCLUDED.body,
          client_id=EXCLUDED.client_id,version=booking_reviews.version+1,updated_at=NOW()
        RETURNING *`,
    [bookingId, customerId, providerId, rating, body, clientId],
  );
}

function refreshProviderRating(execute, providerId) {
  return execute(
    `UPDATE mechanic_profiles SET rating=(SELECT round(avg(rating),2) FROM booking_reviews WHERE provider_id=$1),
        reviews_count=(SELECT count(*) FROM booking_reviews WHERE provider_id=$1) WHERE id=$1`,
    [providerId],
  );
}

export function getReviewStats(providerId) {
  return query(
    'SELECT avg(rating) AS rating, count(*) AS reviews_count FROM booking_reviews WHERE provider_id=$1',
    [providerId],
  );
}

export function findMechanicReviews(providerId) {
  return query(
    `SELECT r.*, u.name AS customer_name FROM booking_reviews r JOIN users u ON u.id=r.customer_id WHERE r.provider_id=$1 ORDER BY r.updated_at DESC LIMIT 100`,
    [providerId],
  );
}

export function withReviewTransaction(operation) {
  return withTransaction((client) => {
    const execute = client.query.bind(client);
    return operation({
      lockCustomerBooking: (...args) => lockCustomerBooking(execute, ...args),
      lockReviewProvider: (...args) => lockReviewProvider(execute, ...args),
      findBookingReview: (...args) => findBookingReview(execute, ...args),
      upsertBookingReview: (...args) => upsertBookingReview(execute, ...args),
      refreshProviderRating: (...args) => refreshProviderRating(execute, ...args),
    });
  });
}
