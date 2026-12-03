import { withTransaction } from './pool.js';

export function withBookingMessageTransaction(operation) {
  return withTransaction((client) => operation({
    async findAccessibleBooking(bookingId, userId, role) {
      const result = await client.query(
        role === 'customer'
          ? 'SELECT service_type FROM bookings WHERE id=$1 AND customer_id=$2'
          : 'SELECT b.service_type FROM bookings b JOIN mechanic_profiles p ON p.id=b.provider_id WHERE b.id=$1 AND p.user_id=$2',
        [bookingId, userId],
      );
      return result.rows[0];
    },
    markIncomingMessagesRead(bookingId, channel, sender) {
      return client.query(
        'UPDATE booking_messages SET read_at=NOW() WHERE booking_id=$1 AND channel=$2 AND sender<>$3 AND read_at IS NULL',
        [bookingId, channel, sender],
      );
    },
    async findMessages(bookingId, channel) {
      const result = await client.query(
        'SELECT * FROM booking_messages WHERE booking_id=$1 AND channel=$2 ORDER BY created_at,id',
        [bookingId, channel],
      );
      return result.rows;
    },
    async insertMessage(bookingId, channel, sender, body, key) {
      const result = await client.query(
        `INSERT INTO booking_messages (booking_id,channel,sender,body,client_id)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (booking_id,channel,client_id) DO NOTHING RETURNING *`,
        [bookingId, channel, sender, body, key],
      );
      return result.rows[0];
    },
    async findMessageByClientId(bookingId, channel, key) {
      const result = await client.query(
        'SELECT * FROM booking_messages WHERE booking_id=$1 AND channel=$2 AND client_id=$3',
        [bookingId, channel, key],
      );
      return result.rows[0];
    },
  }));
}
