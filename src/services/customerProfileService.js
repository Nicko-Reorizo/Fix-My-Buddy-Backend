import process from 'node:process';
import { disableTripSharing, updateCustomer } from '../db/customerRepository.js';
import { appError } from '../utils/appError.js';
import { formatUser } from '../utils/userFormatter.js';
import { normalizePhone } from '../utils/validation.js';

export function getSupportConfig() {
  return {
    phone: process.env.SUPPORT_PHONE || '+639170000111',
    email: process.env.SUPPORT_EMAIL || 'support@fixmybuddy.ph',
  };
}

export async function updateCustomerProfile(user, payload) {
  const { name, emergencyContact } = payload || {};
  const updates = {};

  if (name !== undefined) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (cleanName.length < 2) {
      throw appError(400, 'Enter your full name.');
    }
    updates.name = cleanName;
  }

  if (emergencyContact !== undefined) {
    if (emergencyContact === null) {
      updates.emergencyContact = null;
      await disableTripSharing(user.id);
    } else {
      const cName = typeof emergencyContact.name === 'string' ? emergencyContact.name.trim() : '';
      const cPhone = normalizePhone(emergencyContact.phone);
      const cRel = typeof emergencyContact.relationship === 'string'
        ? emergencyContact.relationship.trim()
        : '';
      if (cName.length < 2 || !cPhone || !cRel) {
        throw appError(400, 'Invalid emergency contact details.');
      }
      if (cPhone === normalizePhone(user.phone || '')) {
        throw appError(400, 'Choose someone other than yourself.');
      }
      updates.emergencyContact = { name: cName, phone: cPhone, relationship: cRel };
    }
  }

  if (Object.keys(updates).length === 0) {
    return { user };
  }

  const result = await updateCustomer(user.id, updates);
  return { user: formatUser(result.rows[0]) };
}
