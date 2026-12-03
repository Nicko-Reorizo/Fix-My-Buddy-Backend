import { query } from './pool.js';

const availableMechanicSql = `
  SELECT mp.*,
    (SELECT avg(r.rating) FROM booking_reviews r WHERE r.provider_id=mp.id) AS rating,
    (SELECT count(*) FROM booking_reviews r WHERE r.provider_id=mp.id) AS reviews_count,
    (SELECT count(*) FROM bookings completed WHERE completed.provider_id=mp.id AND completed.status='completed') AS jobs_completed
  FROM mechanic_profiles mp JOIN users u ON u.id = mp.user_id
  WHERE u.role = 'mechanic' AND u.phone_verified = TRUE
    AND NOT (lower(u.email) = ANY($1::text[]))
    AND mp.online = TRUE AND mp.latitude IS NOT NULL AND mp.longitude IS NOT NULL
    AND mp.position_updated_at > NOW() - ($2::int * interval '1 second')
    AND EXISTS (SELECT 1 FROM auth_sessions s WHERE s.user_id = u.id
      AND s.revoked_at IS NULL AND s.expires_at > NOW())
    AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.provider_id = mp.id
      AND b.status IN ('accepted', 'en_route', 'arrived', 'in_progress'))
`;

export function findAvailableProviders(excludedEmails, maxPresenceAge) {
  return query(
    `${availableMechanicSql} ORDER BY mp.rating DESC, mp.jobs_completed DESC`,
    [excludedEmails, maxPresenceAge],
  );
}

export function findAvailableProvider(excludedEmails, maxPresenceAge, providerId) {
  return query(
    `${availableMechanicSql} AND mp.id = $3 LIMIT 1`,
    [excludedEmails, maxPresenceAge, providerId],
  );
}

export const findActiveRepairShops = () => query('SELECT * FROM repair_shops WHERE active = TRUE ORDER BY name ASC');
export const findCancellationPolicy = (id) => query('SELECT id, text FROM cancellation_policies WHERE id = $1 LIMIT 1', [id]);
export function findProviderReviews(id) {
  return query(
    `SELECT r.id, r.rating, r.body AS text, r.created_at, u.name AS author_name
     FROM booking_reviews r JOIN users u ON u.id = r.customer_id
     WHERE r.provider_id = $1 ORDER BY r.created_at DESC LIMIT 10`, [id],
  );
}
