import { withBookingMessageTransaction } from '../db/bookingMessageRepository.js';
import { appError } from '../utils/appError.js';

function formatMessage(row) {
  return {
    id: String(row.id),
    sender: row.sender,
    body: row.body,
    clientId: row.client_id.replace(/^(customer|provider):/, ''),
    createdAt: new Date(row.created_at).toISOString(),
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
  };
}

async function assertConversationAccess(transaction, { bookingId, channel, userId, role }) {
  const booking = await transaction.findAccessibleBooking(bookingId, userId, role);
  if (!booking || booking.service_type !== channel) {
    throw appError(404, 'Booking conversation not found.');
  }
}

export function getMessages(context) {
  const { bookingId, channel, role } = context;
  const sender = role === 'customer' ? 'customer' : 'provider';
  return withBookingMessageTransaction(async (transaction) => {
    await assertConversationAccess(transaction, context);
    await transaction.markIncomingMessagesRead(bookingId, channel, sender);
    const messages = await transaction.findMessages(bookingId, channel);
    return messages.map(formatMessage);
  });
}

export function sendMessage(context, body, clientId) {
  if (typeof body !== 'string' || !body.trim() || body.trim().length > 2000 ||
      typeof clientId !== 'string' || !clientId.trim() || clientId.length > 128) {
    throw appError(400, 'A message up to 2000 characters and a valid clientId are required.');
  }
  const { bookingId, channel, role } = context;
  const sender = role === 'customer' ? 'customer' : 'provider';
  const cleanBody = body.trim();
  const key = `${sender}:${clientId}`;
  return withBookingMessageTransaction(async (transaction) => {
    await assertConversationAccess(transaction, context);
    const row = await transaction.insertMessage(bookingId, channel, sender, cleanBody, key)
      || await transaction.findMessageByClientId(bookingId, channel, key);
    if (row.sender !== sender || row.body !== cleanBody) {
      throw appError(409, 'This message ID was already used.');
    }
    return formatMessage(row);
  });
}
