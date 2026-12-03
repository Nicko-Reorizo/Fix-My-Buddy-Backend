import { findCustomerBooking, findBookingProvider, findMechanicJob } from '../db/bookingRepository.js';
import { findProviderUserId } from '../db/mechanicRepository.js';
import { insertPaymentNotification } from '../db/notificationRepository.js';
import { verifyCustomerPayment, setPaymentReport, verifyMechanicPayment, findMechanicEarnings } from '../db/paymentRepository.js';
import { appError } from '../utils/appError.js';
import { formatMechanicJobRow } from '../utils/mechanicFormatters.js';
import { calculateCommissionBreakdown } from '../utils/pricing.js';
import { generatePdfBuffer } from '../utils/receiptPdf.js';
import { createPaymentCheckoutSession } from './checkoutSessionService.js';
import { buildFormattedBooking } from './bookingService.js';
import { ensureMechanicProfile } from './mechanicProfileService.js';

export async function createCheckoutSession(user, bookingId, payload) {
  const { method = 'gcash', phone = '' } = payload || {};
  const bookRes = await findCustomerBooking(bookingId, user.id);
  if (bookRes.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = bookRes.rows[0];
  let providerProfile = null;
  if (row.provider_id) {
    const provRes = await findBookingProvider(row.provider_id);
    providerProfile = provRes.rows[0] || null;
  }

  const session = await createPaymentCheckoutSession({
    booking: row,
    providerProfile,
    method,
    phone: phone || user.phone || '',
  });

  return { session };
}

export async function payForBooking(userId, bookingId, payload) {
  const { method = 'gcash', phone = '', reference = '' } = payload || {};
  const cleanMethod = ['gcash', 'qrph'].includes(String(method).toLowerCase())
    ? String(method).toLowerCase()
    : 'gcash';

  const bookRes = await findCustomerBooking(bookingId, userId);
  if (bookRes.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = bookRes.rows[0];
  if (row.payment_status === 'verified') {
    return { booking: await buildFormattedBooking(row) };
  }

  const amountDue = Number(row.quoted_amount || 0);
  const { commission, net } = calculateCommissionBreakdown(amountDue);
  const prefix = cleanMethod === 'qrph' ? 'QRPH' : 'GCASH';
  const txRef =
    String(reference || '').trim() ||
    `${prefix}-${Date.now().toString().slice(-8)}`;

  const updated = await verifyCustomerPayment(txRef, row.id, userId);

  const updatedRow = updated.rows[0];

  await insertPaymentNotification(userId, row.id, `Payment confirmed (${txRef})`, `Your ${prefix} payment of ₱${amountDue.toFixed(2)} for ${row.reference} is verified. Includes 5% platform fee (₱${commission.toFixed(2)}).`);

  if (row.provider_id) {
    const provUserRes = await findProviderUserId(row.provider_id);
    if (provUserRes.rows[0]?.user_id) {
      await insertPaymentNotification(provUserRes.rows[0].user_id, row.id, `${prefix} payment received (${row.reference})`, `Gross paid: ₱${amountDue.toFixed(2)} · 5% platform commission: ₱${commission.toFixed(2)} · Your net payout: ₱${net.toFixed(2)} (Ref: ${txRef}${phone ? ` · ${phone}` : ''}).`);
    }
  }

  return {
    booking: await buildFormattedBooking(updatedRow),
    payment: {
      status: 'verified',
      reference: txRef,
      method: cleanMethod,
      gross: amountDue,
      commission,
      net,
    },
  };
}

export async function reportPayment(userId, bookingId, payload) {
  const { reference = '' } = payload || {};
  const updated = await setPaymentReport(String(reference).trim() || `QRPH-${Date.now().toString().slice(-6)}`, bookingId, userId);
  if (updated.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  return { payment: { status: 'pending_verification' } };
}

export async function getReceipt(userId, bookingId) {
  const result = await findCustomerBooking(bookingId, userId);
  if (result.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = result.rows[0];
  if (row.payment_status !== 'verified' || !row.receipt_available) {
    throw appError(403, 'Verified receipt is not available for this booking.');
  }
  const pdf = generatePdfBuffer(row);
  return pdf;
}

export async function confirmMechanicPayment(user, jobId) {
  const profile = await ensureMechanicProfile(user);
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  const amountDue = Number(job.quoted_amount || 0);
  const { commission, net } = calculateCommissionBreakdown(amountDue);
  const ref =
    job.payment_reference || `QRPH-${Date.now().toString().slice(-8)}`;

  const updated = await verifyMechanicPayment(ref, job.id);

  await insertPaymentNotification(job.customer_id, job.id, `Payment verified (${job.reference})`, `Your provider confirmed receipt of ₱${amountDue.toFixed(2)} (Ref: ${ref}). Your verified PDF receipt is now ready.`);

  await insertPaymentNotification(user.id, job.id, `Earnings recorded (${job.reference})`, `Gross: ₱${amountDue.toFixed(2)} · 5% Platform Commission: ₱${commission.toFixed(2)} · Net Payout: ₱${net.toFixed(2)}.`);

  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}

export async function getMechanicEarnings(user) {
  const profile = await ensureMechanicProfile(user);
  const result = await findMechanicEarnings(profile.id);

  const completed = result.rows.filter((r) => r.status === 'completed');
  const grossCollected = completed.reduce(
    (sum, r) =>
      sum + (r.payment_status === 'verified' ? Number(r.paid_amount || r.quoted_amount || 0) : 0),
    0,
  );
  const { commissionRate, commission, net } =
    calculateCommissionBreakdown(grossCollected);

  return {
    earnings: {
      currency: 'PHP',
      grossCollected,
      platformFeeRate: commissionRate,
      platformCommission: commission,
      netEarnings: net,
      completedJobs: completed.length,
      history: result.rows.map((r) => {
        const isPaid = r.payment_status === 'verified';
        const gross = isPaid ? Number(r.paid_amount || r.quoted_amount || 0) : Number(r.quoted_amount || 0);
        const itemBreakdown = calculateCommissionBreakdown(gross);
        return {
          jobId: String(r.id),
          reference: r.reference,
          service: r.issue_type,
          date: new Date(r.created_at).toISOString().slice(0, 10),
          status: r.status,
          paymentStatus: r.payment_status || 'unverified',
          paymentReference: r.payment_reference || '',
          gross: isPaid ? gross : 0,
          quotedGross: gross,
          commission: isPaid ? itemBreakdown.commission : 0,
          net: isPaid ? itemBreakdown.net : 0,
        };
      }),
    },
  };
}
