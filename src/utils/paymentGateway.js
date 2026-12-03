import crypto from 'node:crypto';

/**
 * Builds an EMVCo-style QRPh payload string for dynamic amount & booking reference.
 */
export function buildEmvcoQrPhPayload({ reference, payeeName, amount }) {
  const cleanRef = String(reference || 'FMB-0000').replace(/[^A-Za-z0-9-]/g, '');
  const cleanPayee = String(payeeName || 'FixMyBuddy Roadside')
    .replace(/[^A-Za-z0-9 .-]/g, '')
    .slice(0, 25);
  const formattedAmount = Number(amount || 0).toFixed(2);
  const crcSeed = `${cleanRef}|${cleanPayee}|${formattedAmount}`;
  const crc = crypto
    .createHash('sha256')
    .update(crcSeed)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();

  return `00020101021226580014ph.ppmi.p2m0111FIXMYBUDDY0212${cleanRef}52047538530360854${String(
    formattedAmount.length,
  ).padStart(2, '0')}${formattedAmount}5802PH59${String(cleanPayee.length).padStart(
    2,
    '0',
  )}${cleanPayee}6011MetroManila6304${crc}`;
}
