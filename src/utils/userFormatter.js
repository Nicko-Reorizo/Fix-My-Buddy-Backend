export function formatUser(row) {
  if (!row) return null;
  const hasContact = Boolean(
    row.emergency_contact_name &&
      row.emergency_contact_phone &&
      row.emergency_contact_relationship,
  );
  return {
    id: String(row.id),
    role: row.role || 'customer',
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    phoneVerified: Boolean(row.phone_verified),
    emergencyContact: hasContact
      ? {
          name: row.emergency_contact_name,
          phone: row.emergency_contact_phone,
          relationship: row.emergency_contact_relationship,
        }
      : null,
  };
}
