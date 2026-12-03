import {
  findMechanicJobs,
  findMechanicJobDetails,
  findTrackedJobDetails,
  withJobDispatchTransaction,
  rejectJob,
  findMechanicJob,
  verifyJobArrival,
  saveDiagnosis,
  saveRepairQuote,
  saveAdditionalWork,
  saveJobProgress,
  saveMechanicHandover,
  markJobCompleted,
} from '../db/bookingRepository.js';
import { incrementCompletedJobs } from '../db/mechanicRepository.js';
import { insertBookingNotification, insertCompletionNotification } from '../db/notificationRepository.js';
import { trackingService } from '../realtime/tracking.js';
import { appError } from '../utils/appError.js';
import { verifyTokenHash } from '../utils/crypto.js';
import { formatMechanicJobRow } from '../utils/mechanicFormatters.js';
import { ensureMechanicProfile } from './mechanicProfileService.js';

export async function listJobs(user, status) {
  const profile = await ensureMechanicProfile(user);
  const statusFilter = status ? String(status) : null;

  const result = await findMechanicJobs(profile.id, statusFilter);
  const jobs = result.rows.map((r) =>
    formatMechanicJobRow(
      r,
      {
        name: r.customer_name,
        phone_verified: r.customer_verified,
      },
      profile,
    ),
  );
  return { jobs };
}

export async function getJob(user, jobId) {
  const profile = await ensureMechanicProfile(user);
  const result = await findMechanicJobDetails(jobId, profile.id);
  if (result.rows.length === 0) {
    throw appError(404, 'Job not found or not assigned to your account.');
  }
  const r = result.rows[0];
  return {
    job: formatMechanicJobRow(
      r,
      {
        name: r.customer_name,
        phone_verified: r.customer_verified,
      },
      profile,
    ),
  };
}

export async function updateJobLocation(user, jobId, payload) {
  await trackingService.update(user, jobId, payload);
  const profile = await ensureMechanicProfile(user);
  const result = await findTrackedJobDetails(jobId, profile.id);
  const row = result.rows[0];
  return { job: formatMechanicJobRow(row, { name: row.customer_name, phone_verified: row.customer_verified }, profile) };
}

export async function acceptJob(user, jobId) {
  const profile = await ensureMechanicProfile(user);
  const nowIso = new Date().toISOString();
  const updated = await withJobDispatchTransaction(async (transaction) => {
    await transaction.lockMechanicProfile(profile.id);
    const busy = await transaction.findActiveJob(profile.id);
    if (busy.rows.length) {
      throw appError(409, 'Finish your current job before accepting another request.');
    }
    return transaction.dispatchJob(jobId, profile.id);
  });
  if (updated.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const row = updated.rows[0];
  await insertBookingNotification(
    row.customer_id,
    row.id,
    `${profile.display_name} is on the way`,
    `Your provider accepted booking ${row.reference} at ${nowIso.slice(11, 16)}.`,
  );
  return { job: formatMechanicJobRow(row, null, profile) };
}

export async function declineJob(user, jobId) {
  const profile = await ensureMechanicProfile(user);
  const updated = await rejectJob(jobId, profile.id);
  if (updated.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}

export async function verifyArrivalPin(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { pin } = payload || {};
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];

  const cleanPin = String(pin || '').trim();
  if (job.status !== 'en_route')
    throw appError(409, 'Accept this job before verifying arrival.');
  const validPin =
    cleanPin === job.arrival_pin_plain ||
    (job.arrival_pin_hash && verifyTokenHash(cleanPin, job.arrival_pin_hash));

  if (!validPin) {
    throw appError(409, 'Incorrect arrival PIN.');
  }

  const nextMechanicState = {
    ...(job.mechanic_state || {}),
    status: 'inspecting',
    arrivalPinAvailable: false,
    updatedAt: new Date().toISOString(),
  };

  const updated = await verifyJobArrival(JSON.stringify(nextMechanicState), job.id);
  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}

export async function submitDiagnosis(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { findings = '', checklist = [] } = payload || {};
  if (!String(findings).trim()) {
    throw appError(400, 'Diagnosis findings are required.');
  }

  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  const diagnosis = {
    summary: String(findings).trim(),
    checklist,
    createdAt: new Date().toISOString(),
  };
  const nextMechanicState = {
    ...(job.mechanic_state || {}),
    status: 'diagnosed',
    diagnosis,
    updatedAt: diagnosis.createdAt,
  };

  await saveDiagnosis(JSON.stringify(nextMechanicState), job.id);
  return { diagnosis };
}

export async function createRepairQuote(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { items = [], warrantySummary = '' } = payload || {};
  if (!Array.isArray(items) || items.length === 0) {
    throw appError(400, 'Quote items are required.');
  }

  const normalizedItems = items.map((item) => ({
    label: String(item.label || item.name || 'Service item').trim(),
    amount: Number(item.amount || 0),
  }));
  const total = normalizedItems.reduce((sum, i) => sum + i.amount, 0);
  const quote = {
    id: `QUOTE-${jobId}`,
    version: 1,
    currency: 'PHP',
    items: normalizedItems,
    total,
    ...(warrantySummary ? { warrantySummary: String(warrantySummary) } : {}),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };

  const updated = await saveRepairQuote(JSON.stringify(quote), jobId, profile.id);
  if (updated.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  return { quote };
}

export async function requestAdditionalWork(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { reason = '', items = [] } = payload || {};
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  const baseQuote =
    job.approved_quote || job.repair_estimate || job.initial_estimate;
  const extraItems =
    Array.isArray(items) && items.length
      ? items.map((i) => ({ label: String(i.label), amount: Number(i.amount) }))
      : [{ label: 'Additional terminal & fitting', amount: 200 }];

  const combinedItems = [...(baseQuote?.items || []), ...extraItems];
  const total = combinedItems.reduce((sum, i) => sum + i.amount, 0);
  const revision = {
    id: `${baseQuote?.id || `QUOTE-${job.id}`}-REV`,
    version: Number(baseQuote?.version || 1) + 1,
    currency: 'PHP',
    items: combinedItems,
    total,
    baseQuoteId: baseQuote?.id || `QUOTE-${job.id}`,
    baseQuoteVersion: Number(baseQuote?.version || 1),
    reasonForExtraWork: String(reason),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  };

  const nextMechanicState = {
    ...(job.mechanic_state || {}),
    status: 'awaiting_approval',
    workPaused: true,
    updatedAt: new Date().toISOString(),
  };

  await saveAdditionalWork(JSON.stringify(revision), JSON.stringify(nextMechanicState), job.id);

  return { request: revision };
}

export async function updateJobProgress(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { message, steps } = payload || {};
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  const nowIso = new Date().toISOString();
  const existingUpdates = Array.isArray(job.mechanic_state?.updates)
    ? job.mechanic_state.updates
    : [];
  const nextUpdates = message
    ? [
        ...existingUpdates,
        {
          id: `UPD-${existingUpdates.length + 1}`,
          title: 'Mechanic progress update',
          body: String(message),
          createdAt: nowIso,
        },
      ]
    : existingUpdates;

  const nextMechanicState = {
    ...(job.mechanic_state || {}),
    status: 'repairing',
    workPaused: false,
    updatedAt: nowIso,
    ...(Array.isArray(steps) ? { timeline: steps } : {}),
    updates: nextUpdates,
  };

  const updated = await saveJobProgress(JSON.stringify(nextMechanicState), job.id);
  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}

export async function confirmMechanicHandover(user, jobId, payload) {
  const profile = await ensureMechanicProfile(user);
  const { pin } = payload || {};
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  const cleanPin = String(pin || '').trim();
  const validPin =
    !job.handover_pin_plain ||
    cleanPin === job.handover_pin_plain ||
    (job.handover_pin_hash && verifyTokenHash(cleanPin, job.handover_pin_hash));

  if (!validPin) {
    throw appError(409, 'Incorrect handover PIN.');
  }

  const nextTowingState = {
    ...(job.towing_state || {}),
    status: 'at_destination',
    canConfirmHandover: true,
    handover: {
      id: `HO-${job.id}`,
      status: 'confirmed',
      condition: 'no_new_damage',
      keysReceived: true,
      vehicleReceived: true,
    },
  };

  const updated = await saveMechanicHandover(JSON.stringify(nextTowingState), job.id);
  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}

export async function completeJob(user, jobId) {
  const profile = await ensureMechanicProfile(user);
  const jobRes = await findMechanicJob(jobId, profile.id);
  if (jobRes.rows.length === 0) {
    throw appError(404, 'Job not found.');
  }
  const job = jobRes.rows[0];
  if (job.status !== 'in_progress')
    throw appError(409, 'Only an in-progress job can be completed.');
  if (job.repair_estimate && !job.repairs_approved)
    throw appError(409, 'The customer must approve the repair quote before completion.');

  const updated = await markJobCompleted(job.id, profile.id);
  if (!updated.rows.length)
    throw appError(409, 'This job has already changed.');

  await incrementCompletedJobs(profile.id);

  await insertCompletionNotification(job.customer_id, job.id, `Service completed (${job.reference})`, 'The mechanic marked your service completed. You can now complete payment via GCash or QRPh.');

  return { job: formatMechanicJobRow(updated.rows[0], null, profile) };
}
