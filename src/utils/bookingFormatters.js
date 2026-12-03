import { calculateCommissionBreakdown } from './pricing.js';
import { buildEmvcoQrPhPayload } from './paymentGateway.js';
import { haversineKm } from './validation.js';

export function formatVehicleRow(row) {
  return { id: String(row.id), type: row.type, make: row.make, model: row.model, year: Number(row.year), color: row.color, plate: row.plate || '' };
}

export function formatReminderRow(row) {
  return {
    id: String(row.id), title: row.title, vehicleId: String(row.vehicle_id),
    dueDate: row.due_date ? new Date(row.due_date).toISOString().slice(0, 10) : '',
    targetMileage: row.target_mileage != null ? Number(row.target_mileage) : null,
    currentMileage: row.current_mileage != null ? Number(row.current_mileage) : null,
    notes: row.notes || '', completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
  };
}

export function formatBookingPayload(row, { providerProfile, policy, reviewRow, positionFallbackAt }) {
  const preDispatch =
    ['requested', 'pending', 'confirmed', 'accepted', 'scheduled'].includes(row.status) &&
    !row.dispatched_at;

  const hasPickupCoords =
    row.pickup_lat != null &&
    row.pickup_lng != null &&
    Number.isFinite(Number(row.pickup_lat)) &&
    Number.isFinite(Number(row.pickup_lng));

  const hasProviderCoords =
    providerProfile?.latitude != null &&
    providerProfile?.longitude != null &&
    Number.isFinite(Number(providerProfile.latitude)) &&
    Number.isFinite(Number(providerProfile.longitude));

  const liveDistanceKm =
    hasPickupCoords && hasProviderCoords
      ? haversineKm(
          Number(row.pickup_lat),
          Number(row.pickup_lng),
          Number(providerProfile.latitude),
          Number(providerProfile.longitude),
        )
      : null;

  const liveDistanceMeters =
    liveDistanceKm != null ? Math.max(0, Math.round(liveDistanceKm * 1000)) : null;

  const liveEtaMinutes =
    liveDistanceKm != null ? Math.max(1, Math.round(liveDistanceKm * 4)) : null;

  const providerSummary = providerProfile
    ? {
        id: String(providerProfile.id),
        name: providerProfile.display_name,
        verified: Boolean(providerProfile.verified),
        rating: Number(providerProfile.reviews_count) > 0 ? Number(providerProfile.rating) : null,
        reviewsCount: Number(providerProfile.reviews_count || 0),
        chatEnabled: true,
        ...(providerProfile.provider_phone ? { phone: providerProfile.provider_phone } : {}),
        ...(hasProviderCoords
          ? {
              position: {
                latitude: Number(providerProfile.latitude),
                longitude: Number(providerProfile.longitude),
                updatedAt: providerProfile.position_updated_at
                  ? new Date(providerProfile.position_updated_at).toISOString()
                  : positionFallbackAt,
              },
            }
          : {}),
      }
    : null;

  const mechanicState =
    row.service_type === 'mechanic'
      ? {
          status: row.mechanic_state?.status || row.status,
          updatedAt: row.mechanic_state?.updatedAt || new Date(row.updated_at).toISOString(),
          ...(providerSummary ? { provider: providerSummary } : {}),
          etaMinutes:
            row.mechanic_state?.etaMinutes != null
              ? Number(row.mechanic_state.etaMinutes)
              : liveEtaMinutes ?? 10,
          ...(liveDistanceMeters != null ? { distanceMeters: liveDistanceMeters } : {}),
          ...(liveDistanceKm != null ? { distanceKm: liveDistanceKm } : {}),
          ...(providerSummary?.position ? { position: providerSummary.position } : {}),
          arrivalPinAvailable:
            !row.arrival_verified_at &&
            Boolean(row.arrival_pin_plain) &&
            !['completed', 'cancelled', 'rejected'].includes(row.status),
          workPaused: Boolean(row.mechanic_state?.workPaused),
          ...(row.mechanic_state?.estimatedFinishAt
            ? { estimatedFinishAt: row.mechanic_state.estimatedFinishAt }
            : {}),
          ...(row.mechanic_state?.diagnosis ? { diagnosis: row.mechanic_state.diagnosis } : {}),
          timeline: Array.isArray(row.mechanic_state?.timeline)
            ? row.mechanic_state.timeline
            : [
                {
                  id: 'confirmed',
                  label: 'Booking confirmed',
                  status: 'completed',
                  at: new Date(row.created_at).toISOString(),
                },
                {
                  id: 'service',
                  label: 'Roadside service in progress',
                  status: row.status === 'completed' ? 'completed' : 'current',
                },
              ],
          updates: Array.isArray(row.mechanic_state?.updates)
            ? row.mechanic_state.updates
            : [],
        }
      : undefined;

  const towingState =
    row.service_type === 'towing'
      ? {
          status: row.towing_state?.status || row.status || 'en_route',
          destinationAddress: row.destination_address || 'Destination repair shop',
          distanceKm: liveDistanceKm ?? row.towing_route?.distanceKm ?? 5,
          ...(liveDistanceMeters != null ? { distanceMeters: liveDistanceMeters } : {}),
          etaMinutes: row.towing_state?.etaMinutes ?? liveEtaMinutes ?? 15,
          equipment: row.towing_route?.equipment || 'Flatbed tow truck',
          provider: providerSummary || {
            name: 'Assigned Towing Provider',
            chatEnabled: true,
          },
          canConfirmHandover:
            row.towing_state?.status === 'at_destination' &&
            row.towing_state?.handover?.status !== 'confirmed',
          handover: row.towing_state?.handover || {
            requiresPin: true,
          },
        }
      : undefined;

  const grossAmount = Number(row.paid_amount ?? row.quoted_amount ?? 0);
  const commissionInfo = calculateCommissionBreakdown(grossAmount);

  return {
    id: String(row.id),
    reference: row.reference,
    version: Number(row.version || 1),
    serviceType: row.service_type,
    issueType: row.issue_type,
    vehicleId: row.vehicle_id ? String(row.vehicle_id) : '',
    vehicleLabel: row.vehicle_label,
    pickup: hasPickupCoords
      ? {
          latitude: Number(row.pickup_lat),
          longitude: Number(row.pickup_lng),
          address: row.pickup_address || 'Pickup location',
        }
      : null,
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
    dispatchedAt: row.dispatched_at ? new Date(row.dispatched_at).toISOString() : null,
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    status: row.status,
    providerName: providerProfile?.display_name || 'FixMyBuddy Pro',
    quotedAmount: Number(row.quoted_amount || 0),
    ...(row.paid_amount != null ? { paidAmount: Number(row.paid_amount) } : {}),
    notes: row.notes || '',
    canCancel: preDispatch,
    canReschedule: preDispatch,
    ...(policy ? { cancellationPolicy: { id: String(policy.id), text: policy.text } } : {}),
    payment: {
      status: row.payment_status || 'unverified',
      ...(providerProfile?.payment_qr_url ? { qrUrl: providerProfile.payment_qr_url } : {}),
      payeeName:
        providerProfile?.payee_name ||
        providerProfile?.display_name ||
        'FixMyBuddy Provider',
      payeePhone: providerProfile?.provider_phone || '+639170000111',
      reference: row.payment_reference || '',
      reportable: row.payment_status === 'unverified',
      methods: ['gcash', 'qrph'],
      qrPayload: buildEmvcoQrPhPayload({
        reference: row.reference,
        payeeName:
          providerProfile?.payee_name ||
          providerProfile?.display_name ||
          'FixMyBuddy Provider',
        amount: Number(row.paid_amount ?? row.quoted_amount ?? 0),
      }),
      ...commissionInfo,
    },
    receiptAvailable: Boolean(row.receipt_available && row.payment_status === 'verified'),
    ...(row.initial_estimate ? { initialEstimate: row.initial_estimate } : {}),
    ...(row.repair_estimate ? { repairEstimate: row.repair_estimate } : {}),
    ...(row.approved_quote ? { approvedQuote: row.approved_quote } : {}),
    ...(row.pending_revision ? { pendingRevision: row.pending_revision } : {}),
    ...(row.decline_payable_estimate
      ? { declinePayableEstimate: row.decline_payable_estimate }
      : {}),
    ...(row.repair_approval_status
      ? { repairApprovalStatus: row.repair_approval_status }
      : {}),
    ...(row.revision_status ? { revisionStatus: row.revision_status } : {}),
    ...(row.inspection_status ? { inspectionStatus: row.inspection_status } : {}),
    sharing: {
      enabled: Boolean(row.sharing_enabled),
    },
    ...(mechanicState ? { mechanic: mechanicState } : {}),
    ...(towingState ? { towing: towingState } : {}),
    ...(reviewRow
      ? {
          review: {
            id: String(reviewRow.id),
            bookingId: String(row.id),
            rating: Number(reviewRow.rating),
            body: reviewRow.body || '',
            version: Number(reviewRow.version || 1),
          },
          canReview: true,
          canEditReview: true,
        }
      : {
          canReview: row.status === 'completed',
          canEditReview: row.status === 'completed',
        }),
    warranties: Array.isArray(row.warranties) ? row.warranties : [],
  };
}
