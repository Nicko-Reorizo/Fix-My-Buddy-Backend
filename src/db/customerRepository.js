import { query } from './pool.js';

export function disableTripSharing(userId) {
  return query(
    `UPDATE bookings SET sharing_enabled = FALSE WHERE customer_id = $1`,
    [userId],
  );
}

export function updateCustomer(userId, { name, emergencyContact }) {
  const updates = [];
  const values = [];
  if (name !== undefined) {
    values.push(name);
    updates.push(`name = $${values.length}`);
  }
  if (emergencyContact === null) {
    updates.push('emergency_contact_name = NULL, emergency_contact_phone = NULL, emergency_contact_relationship = NULL');
  } else if (emergencyContact !== undefined) {
    values.push(emergencyContact.name, emergencyContact.phone, emergencyContact.relationship);
    updates.push(
      `emergency_contact_name = $${values.length - 2}`,
      `emergency_contact_phone = $${values.length - 1}`,
      `emergency_contact_relationship = $${values.length}`,
    );
  }
  values.push(userId);
  return query(
    `UPDATE users SET ${updates.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values,
  );
}
