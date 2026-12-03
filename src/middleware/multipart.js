import { Buffer } from 'node:buffer';

export async function parseEvidenceMultipart(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) return next();
  try {
    const chunks = [];
    let totalSize = 0;
    for await (const chunk of req) {
      totalSize += chunk.length;
      if (totalSize > 120 * 1024 * 1024) {
        return res.status(413).json({ error: 'Uploaded files exceed maximum size limit.' });
      }
      chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks);
    const form = await new Response(raw, { headers: { 'Content-Type': contentType } }).formData();
    const detailsRaw = form.get('details');
    req.body = { details: detailsRaw ? JSON.parse(String(detailsRaw)) : {} };
    req.evidenceFiles = form.getAll('evidence').map((file) => ({
      name: String(file.name || 'evidence').replace(/[^\w.-]/g, '_'),
      type: String(file.type || 'application/octet-stream'),
      size: Number(file.size || 0),
    }));
    return next();
  } catch {
    return res.status(400).json({ error: 'Invalid multipart upload.' });
  }
}
