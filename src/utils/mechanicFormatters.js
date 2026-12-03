import { haversineKm } from './validation.js';
import { PLATFORM_COMMISSION_RATE, calculateCommissionBreakdown } from './pricing.js';

export function formatMechanicProfile(profile, user) {
  const initials = (profile.display_name || user.name || 'MP')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return {
    id: String(profile.id),
    name: profile.display_name || user.name,
    initials,
    email: user.email,
    mobile: user.phone || '',
    identityVerified: Boolean(profile.verified),
    credentials: Array.isArray(profile.credentials) ? profile.credentials : [],
    online: Boolean(profile.online),
    serviceRadiusKm: Number(profile.service_radius_km || 15),
    workingHours: profile.working_hours || 'Mon–Sat · 8 AM–6 PM',
    flatbedCapability: profile.flatbed_capability || '',
    specialties: Array.isArray(profile.specialties) ? profile.specialties : [],
    location:
      profile.latitude == null
        ? null
        : {
            latitude: Number(profile.latitude),
            longitude: Number(profile.longitude),
            source: profile.location_source || 'gps',
            address: profile.location_address || '',
          },
    positionUpdatedAt: profile.position_updated_at,
    baseVisitFee: Number(profile.base_visit_fee),
    diagnosisFee: Number(profile.diagnosis_fee),
    rating: Number(profile.reviews_count) > 0 ? Number(profile.rating) : null,
    reviewsCount: Number(profile.reviews_count || 0),
  };
}

export function formatMechanicJobRow(row, customerRow, profile = null) {
  const visitEstimate = Number(row.quoted_amount || 0);
  const { commission, net } = calculateCommissionBreakdown(visitEstimate);
  const custName = customerRow?.name || 'Customer';
  const initials = custName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const liveDistKm =
    profile?.latitude != null &&
    profile?.longitude != null &&
    row.pickup_lat != null &&
    row.pickup_lng != null
      ? haversineKm(
          Number(profile.latitude),
          Number(profile.longitude),
          Number(row.pickup_lat),
          Number(row.pickup_lng),
        )
      : null;

  return {
    id: String(row.id),
    reference: row.reference,
    version: Number(row.version || 1),
    type: row.service_type === 'towing' ? 'towing' : 'repair',
    service: row.issue_type || 'Roadside assistance',
    status: row.status,
    customer: {
      name: custName,
      initials,
      verified: Boolean(customerRow?.phone_verified),
    },
    vehicle: row.vehicle_label || 'Customer vehicle',
    description: `${row.pickup_address} · ${row.notes || row.issue_type}`,
    location: row.landmark || row.pickup_address,
    pickup: { latitude: row.pickup_lat, longitude: row.pickup_lng, address: row.pickup_address },
    ...(profile?.latitude != null && profile?.longitude != null
      ? {
          providerLocation: {
            latitude: Number(profile.latitude),
            longitude: Number(profile.longitude),
            updatedAt: profile.position_updated_at
              ? new Date(profile.position_updated_at).toISOString()
              : null,
          },
        }
      : {}),
    ...(liveDistKm != null
      ? {
          distanceMeters: Math.max(0, Math.round(liveDistKm * 1000)),
          etaMinutes: Math.max(1, Math.round(liveDistKm * 4)),
        }
      : {}),
    visitEstimate,
    platformCommissionRate: PLATFORM_COMMISSION_RATE,
    platformCommission: commission,
    estimatedNet: net,
    paymentStatus: row.payment_status || 'unverified',
    paymentReference: row.payment_reference || '',
    paidAmount: row.paid_amount != null ? Number(row.paid_amount) : null,
    initialEstimate: row.initial_estimate || null,
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
    mechanicState: row.mechanic_state || {},
    towingState: row.towing_state || {},
    repairEstimate: row.repair_estimate || null,
    approvedQuote: row.approved_quote || null,
    pendingRevision: row.pending_revision || null,
  };
}
