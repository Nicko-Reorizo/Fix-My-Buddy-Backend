import { Buffer } from 'node:buffer';
import { calculateCommissionBreakdown } from './pricing.js';

export function generatePdfBuffer(booking) {
  const paid = Number(booking.paid_amount || booking.quoted_amount || 0);
  const { commission, net } = calculateCommissionBreakdown(paid);
  const ref = booking.payment_reference || 'VERIFIED';
  const text = `FixMyBuddy Verified Receipt | Booking: ${booking.reference} | Ref: ${ref} | Total Paid: PHP ${paid.toFixed(2)} (Includes 5% Platform Fee: PHP ${commission.toFixed(2)} | Provider Net: PHP ${net.toFixed(2)})`;
  const stream = `BT /F1 11 Tf 32 730 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}
