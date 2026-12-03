import { findSupportMessages, upsertSupportMessage, findDisputes, upsertDispute } from '../db/supportRepository.js';
import { appError } from '../utils/appError.js';
import crypto from 'node:crypto';

export async function listSupportMessages(userId) {
  const result = await findSupportMessages(userId);
  return {
    messages: result.rows.map((m) => ({
      id: String(m.id),
      sender: m.sender,
      body: m.body,
      clientId: m.client_id,
      createdAt: new Date(m.created_at).toISOString(),
    })),
  };
}

export async function sendSupportMessage(userId, payload) {
  const { body, clientId } = payload || {};
  const cleanBody = typeof body === 'string' ? body.trim() : '';
  if (!cleanBody || cleanBody.length > 2000 || !clientId) {
    throw appError(400, 'Message body and clientId are required.');
  }
  const result = await upsertSupportMessage(userId, cleanBody, String(clientId));
  const m = result.rows[0];
  return {
    message: {
      id: String(m.id),
      sender: m.sender,
      body: m.body,
      clientId: m.client_id,
      createdAt: new Date(m.created_at).toISOString(),
    },
  };
}

export async function listDisputes(userId) {
  const result = await findDisputes(userId);
  return {
    disputes: result.rows.map((d) => ({
      id: String(d.id),
      reference: d.reference,
      bookingId: d.booking_id || undefined,
      reason: d.reason,
      subject: d.subject,
      description: d.description,
      amountInQuestion: d.amount_in_question != null ? Number(d.amount_in_question) : null,
      currency: d.currency,
      status: d.status,
      updatedAt: new Date(d.updated_at).toISOString(),
    })),
  };
}

export async function fileDispute(userId, payload, evidenceFiles) {
  let details = payload?.details || payload || {};
  if (typeof details === 'string') {
    details = JSON.parse(details);
  }
  const {
    bookingId = null,
    reason = 'service',
    subject = '',
    description = '',
    amountInQuestion = null,
    clientId = crypto.randomUUID(),
  } = details;

  if (!subject.trim() || !description.trim()) {
    throw appError(400, 'Subject and description are required.');
  }

  const ref = `CL-${Math.floor(100 + Math.random() * 900)}`;
  const result = await upsertDispute({
    reference: ref,
    userId,
    bookingId: bookingId || null,
    reason,
    subject: subject.trim(),
    description: description.trim(),
    amountInQuestion: amountInQuestion != null && amountInQuestion !== '' ? Number(amountInQuestion) : null,
    clientId: String(clientId),
    evidence: JSON.stringify(evidenceFiles || []),
  });

  const d = result.rows[0];
  return {
    dispute: {
      id: String(d.id),
      reference: d.reference,
      bookingId: d.booking_id || undefined,
      reason: d.reason,
      subject: d.subject,
      description: d.description,
      amountInQuestion: d.amount_in_question != null ? Number(d.amount_in_question) : null,
      currency: d.currency,
      status: d.status,
      updatedAt: new Date(d.updated_at).toISOString(),
    },
  };
}
