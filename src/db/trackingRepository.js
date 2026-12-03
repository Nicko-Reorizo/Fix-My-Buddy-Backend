import { query, withTransaction } from './pool.js';

function findTrackingBooking(execute, bookingId, lock = false) {
  return execute(
    `SELECT b.*, p.user_id AS provider_user_id, p.latitude, p.longitude, p.position_updated_at, p.location_source
     FROM bookings b JOIN mechanic_profiles p ON p.id = b.provider_id WHERE b.id = $1${lock ? ' FOR UPDATE OF b' : ''}`,
    [bookingId],
  );
}

export function createTrackingRepository({ runQuery = query, transaction = withTransaction } = {}) {
  return {
    findBooking: (bookingId) => findTrackingBooking(runQuery, bookingId),
    withLocationUpdate(operation) {
      return transaction((client) => operation({
        findBooking: (bookingId) => findTrackingBooking(client.query.bind(client), bookingId, true),
        savePosition(providerId, { latitude, longitude }) {
          return client.query(
            `UPDATE mechanic_profiles SET latitude=$1, longitude=$2, location_source='gps', position_updated_at=NOW(), updated_at=NOW() WHERE id=$3 RETURNING position_updated_at`,
            [latitude, longitude, providerId],
          );
        },
      }));
    },
  };
}
