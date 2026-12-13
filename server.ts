import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import Database from 'better-sqlite3';
import { getRequestListener } from '@hono/node-server';
import { createDbFromSqlite } from './src/db/index.ts';
import { runSqliteMigrations } from './src/db/migrate.ts';
import { seedDatabaseIfEmpty } from './src/db/seed.ts';
import { createClassFlowApp } from './src/server/app.ts';
import { createLocalStorageAdapter } from './src/server/services/storage.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'classflow.db');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

async function startServer() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const sqlite = new Database(DB_PATH);
  runSqliteMigrations(sqlite);
  const db = createDbFromSqlite(sqlite);
  await seedDatabaseIfEmpty(db, { uploadsDir: UPLOADS_DIR });

  const storage = createLocalStorageAdapter(UPLOADS_DIR);

  const honoApp = createClassFlowApp({
    getRuntime(req) {
      const reqUrl = new URL(req.url);
      const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : reqUrl.origin;
      return {
        db,
        storage,
        baseUrl,
        authSecret: process.env.BETTER_AUTH_SECRET,
        geminiApiKey: process.env.GEMINI_API_KEY,
      };
    },
  });

  const honoListener = getRequestListener(honoApp.fetch);

  const expressApp = express();
  expressApp.set('trust proxy', true);

  // Route all /api/* requests directly to the unified Hono + Better Auth server
  expressApp.use('/api', (req, res) => {
    // Reconstruct originalUrl so Hono sees /api/...
    req.url = req.originalUrl;
    return honoListener(req, res);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    expressApp.use(express.static(distDir));
    expressApp.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    expressApp.use(vite.middlewares);
  }

  expressApp.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassFlow server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassFlow server:', err);
  process.exit(1);
});
