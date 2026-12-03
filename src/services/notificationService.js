import { findCustomerNotifications, markNotificationsRead, findMechanicNotifications } from '../db/notificationRepository.js';

export async function listCustomerUpdates(userId) {
  const result = await findCustomerNotifications(userId);
  return {
    updates: result.rows.map((u) => ({
      id: String(u.id),
      type: u.type,
      title: u.title,
      message: u.message,
      bookingId: u.booking_id || undefined,
      read: Boolean(u.read),
      readAt: u.read_at ? new Date(u.read_at).toISOString() : null,
      createdAt: new Date(u.created_at).toISOString(),
    })),
  };
}

export async function markUpdatesRead(userId, payload) {
  const ids = Array.isArray(payload?.ids) ? payload.ids.map(String) : [];
  if (ids.length === 0) return { readIds: [] };

  const result = await markNotificationsRead(userId, ids);
  return { readIds: result.rows.map((r) => String(r.id)) };
}

export async function listMechanicUpdates(userId) {
  const result = await findMechanicNotifications(userId);
  return {
    updates: result.rows.map((u) => ({
      id: String(u.id),
      type: u.type,
      title: u.title,
      message: u.message,
      jobId: u.booking_id || undefined,
      time: new Date(u.created_at).toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      }),
    })),
  };
}
