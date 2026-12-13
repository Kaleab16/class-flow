import { createDbFromD1 } from './db/index.ts';
import { createClassFlowApp } from './server/app.ts';
import { createR2StorageAdapter } from './server/services/storage.ts';
import type { AppBindings } from './server/types.ts';

const workerApp = createClassFlowApp({
  getRuntime(req, env) {
    if (!env?.DB || !env?.FILES) {
      throw new Error('Cloudflare D1 (DB) and R2 (FILES) bindings are required in Workers runtime.');
    }
    const origin = new URL(req.url).origin;
    return {
      db: createDbFromD1(env.DB),
      storage: createR2StorageAdapter(env.FILES),
      baseUrl: env.APP_URL || origin,
      authSecret: env.BETTER_AUTH_SECRET,
      geminiApiKey: env.GEMINI_API_KEY,
    };
  },
});

export default {
  fetch(request: Request, env: AppBindings, ctx: ExecutionContext) {
    return workerApp.fetch(request, env, ctx);
  },
};
