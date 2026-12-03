import process from 'node:process';

export function locationIsValid(location) {
  return typeof location?.latitude === 'number' && Number.isFinite(location.latitude)
    && Math.abs(location.latitude) <= 90 && typeof location?.longitude === 'number'
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180;
}

export function presenceMaxAgeSeconds() {
  const value = Number(process.env.MECHANIC_PRESENCE_MAX_AGE_S || 120);
  return Number.isFinite(value) && value >= 30 ? value : 120;
}

// These shipped accounts are examples, never customers' real matching candidates.
export const demoEmails = ['miguel.santos@example.com', 'alex.reyes@example.com'];
