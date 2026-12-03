import process from 'node:process';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import express from 'express';
import { loadEnv } from './utils/env.js';
import { isDbConfigured } from './db/pool.js';
import { attachSession, securityHeadersAndCsrf } from './middleware/security.js';
import { authRouter, mechanicAuthRouter } from './routes/authRoutes.js';
import { attachTrackingGateway } from './ws/gateway.js';
import { corsMiddleware } from './middleware/cors.js';
import { parseEvidenceMultipart } from './middleware/multipart.js';
import { getHealth } from './controllers/healthController.js';
import { isAllowedOrigin } from './utils/origins.js';
import { errorHandler } from './middleware/errorHandler.js';
import { providerRouter } from './routes/providerRoutes.js';
import { customerRouter } from './routes/customerRoutes.js';
import { mechanicRouter } from './routes/mechanicRoutes.js';

loadEnv();

export function createApp() {
  const app = express();

  app.use(corsMiddleware());

  app.use(securityHeadersAndCsrf(isAllowedOrigin));
  app.use(express.json({ limit: '1mb' }));

  app.use(parseEvidenceMultipart);

  app.use(attachSession);

  // Health & Database connectivity status
  app.get(['/health', '/api/health'], getHealth);

  // Mount routes under both root (/) and (/api) so VITE_API_BASE_URL works with or without /api
  for (const prefix of ['', '/api']) {
    app.use(`${prefix}/auth`, authRouter);
    app.use(`${prefix}/mechanics/auth`, mechanicAuthRouter);
    app.use(prefix, providerRouter);
    app.use(prefix, customerRouter);
    app.use(prefix, mechanicRouter);
  }

  // Error handler
  app.use(errorHandler);

  return app;
}
export default createApp();
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  const server = createServer(app);
  attachTrackingGateway(server, { allowedOrigin: isAllowedOrigin });
  server.listen(port, () => {
    console.log(`FixMyBuddy backend listening on http://localhost:${port}`);
    if (!isDbConfigured()) {
      console.warn(
        'WARNING: DATABASE_URL still has [YOUR-PASSWORD]. Update backend/.env and run `npm run db:migrate`.',
      );
    }
  });
}
