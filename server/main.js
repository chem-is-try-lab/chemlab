import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { examDate as DEFAULT_EXAM_DATE, QUESTION_DB_PATH as DEFAULT_QUESTION_PATH } from '../config/gameConfig.js';
import { openDatabase, openDatabaseWithRetry } from './db.js';
import { assertProductionPaths, importQuestionsFromFile } from './services/import.js';
import { loadMcqBank } from './services/mcqBank.js';
import { loadDailyChallengeBank } from './services/dailyChallengeBank.js';
import { createGithubBackupManager } from './services/githubBackup.js';
import { ApiError } from './services/transactions.js';
import authRoutes from './routes/auth.js';
import classroomRoutes from './routes/classroom.js';
import studyRoutes from './routes/study.js';
import labRoutes from './routes/labs.js';
import visitRoutes from './routes/visits.js';
import questRoutes from './routes/quests.js';
import experimentRoutes from './routes/experiments.js';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_DIR = join(PROJECT_ROOT, 'dist');
const MODELS_DIR = join(PROJECT_ROOT, 'assets', 'models');
const THUMBNAILS_DIR = join(PROJECT_ROOT, 'assets', 'thumbnails');
const PREVIEWS_DIR = join(PROJECT_ROOT, 'assets', 'previews');
const VIDEOS_DIR = join(PROJECT_ROOT, 'assets', 'videos');

export async function buildApp(opts = {}) {
  const isProd = process.env.NODE_ENV === 'production';
  let dbPath = opts.dbPath ?? process.env.DB_PATH;
  let questionDbPath = opts.questionDbPath ?? process.env.QUESTION_DB_PATH;

  if (isProd && !opts.skipProdPathCheck) {
    const checked = assertProductionPaths(dbPath, questionDbPath);
    dbPath = checked.dbPath;
    questionDbPath = checked.questionDbPath;
  } else {
    dbPath = dbPath || join(PROJECT_ROOT, 'dev.sqlite');
    questionDbPath = questionDbPath || DEFAULT_QUESTION_PATH;
  }

  const db = opts.db ?? await openDatabaseWithRetry(dbPath);
  if (questionDbPath && !opts.skipQuestionImport) {
    importQuestionsFromFile(db, questionDbPath);
  }
  const mcqBank = loadMcqBank({ mcqBankDir: opts.mcqBankDir });
  const dailyChallengeBank = loadDailyChallengeBank({ filePath: opts.dailyChallengePath });

  const fastify = Fastify({
    logger: false,
    bodyLimit: 32 * 1024,
    trustProxy: opts.trustProxy ?? isProd
  });

  const examDate = opts.examDate ?? process.env.EXAM_DATE ?? DEFAULT_EXAM_DATE;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
    throw new Error(`Invalid EXAM_DATE format (expected YYYY-MM-DD): ${examDate}`);
  }

  fastify.decorate('db', db);
  fastify.decorate('mcqBank', mcqBank);
  fastify.decorate('dailyChallengeBank', dailyChallengeBank);
  fastify.decorate('now', opts.now ?? (() => Math.floor(Date.now() / 1000)));
  fastify.decorate('examDate', examDate);
  fastify.decorate('giftRollFn', opts.giftRollFn ?? null);

  await fastify.register(fastifyCookie);
  await fastify.register(fastifyRateLimit, {
    global: false
  });

  // Safe minimal request logging + optional EDGE_GATE_SECRET check (blocks direct tunnel bypass)
  const edgeSecret = opts.edgeGateSecret ?? process.env.EDGE_GATE_SECRET ?? '';
  const edgeSecretBuf = edgeSecret ? Buffer.from(edgeSecret, 'utf8') : null;

  fastify.addHook('onRequest', async (req, reply) => {
    req._startedAt = performance.now();
    if (edgeSecretBuf) {
      const provided = typeof req.headers['x-edge-secret'] === 'string' ? req.headers['x-edge-secret'] : '';
      const providedBuf = Buffer.from(provided, 'utf8');
      const ok = providedBuf.length === edgeSecretBuf.length && timingSafeEqual(providedBuf, edgeSecretBuf);
      if (!ok) {
        return reply.code(403).send({ error: { code: 'EDGE_GATE_REQUIRED' } });
      }
    }
  });

  fastify.addHook('onResponse', async (req, reply) => {
    if (opts.quiet) return;
    const ms = (performance.now() - (req._startedAt ?? performance.now())).toFixed(1);
    const pathOnly = req.url.split('?')[0];
    console.log(`${req.id} ${req.method} ${pathOnly} ${reply.statusCode} ${ms}ms`);
  });

  fastify.addHook('onSend', async (req, reply, payload) => {
    if (req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
    }
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    return payload;
  });

  fastify.setErrorHandler((err, _req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.status).send({
        error: { code: err.code, ...err.extra }
      });
    }
    if (err.statusCode === 400 || err.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST' } });
    }
    if (err.statusCode === 413 || err.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return reply.code(413).send({ error: { code: 'BODY_TOO_LARGE' } });
    }
    if (err.statusCode === 429) {
      return reply.code(429).send({ error: { code: 'RATE_LIMITED', retryAfter: 60 } });
    }
    const errMsg = String(err?.message || '');
    if (errMsg.includes('database is locked') || err?.code === 'SQLITE_BUSY' || err?.code === 'SQLITE_CANTOPEN') {
      return reply.code(503).send({ error: { code: 'DB_UNAVAILABLE', retryAfter: 3 } });
    }
    console.error('Unhandled server error:', err.message);
    return reply.code(500).send({ error: { code: 'INTERNAL_ERROR' } });
  });

  // Lightweight DB-free health endpoint for Render keep-alive & Cloudflare Cron pings
  fastify.get('/api/health', async () => ({ ok: true, service: 'chemlab', ts: Date.now() }));

  await fastify.register(
    async (api) => {
      api.get('/health', async () => ({ ok: true }));
      await api.register(authRoutes);
      await api.register(classroomRoutes);
      await api.register(studyRoutes);
      await api.register(labRoutes);
      await api.register(visitRoutes);
      await api.register(questRoutes);
      await api.register(experimentRoutes);
    },
    { prefix: '/api/v1' }
  );

  // Serve whitelisted .glb models & .png 3D thumbnails only (cached 1d for mobile & CDN performance)
  if (existsSync(MODELS_DIR)) {
    await fastify.register(fastifyStatic, {
      root: MODELS_DIR,
      prefix: '/assets/models/',
      decorateReply: false,
      maxAge: '1d',
      allowedPath: (pathName) => pathName.endsWith('.glb')
    });
  }
  if (existsSync(THUMBNAILS_DIR)) {
    await fastify.register(fastifyStatic, {
      root: THUMBNAILS_DIR,
      prefix: '/assets/thumbnails/',
      decorateReply: false,
      maxAge: '1d',
      allowedPath: (pathName) => pathName.endsWith('.png')
    });
  }
  if (existsSync(PREVIEWS_DIR)) {
    await fastify.register(fastifyStatic, {
      root: PREVIEWS_DIR,
      prefix: '/assets/previews/',
      decorateReply: false,
      maxAge: '1d',
      allowedPath: (pathName) => pathName.endsWith('.png')
    });
  }
  if (existsSync(VIDEOS_DIR)) {
    await fastify.register(fastifyStatic, {
      root: VIDEOS_DIR,
      prefix: '/assets/videos/',
      decorateReply: false,
      maxAge: '1d',
      allowedPath: (pathName) => pathName.endsWith('.mp4') || pathName.endsWith('.webm')
    });
  }
  // Serve ONLY tightly cropped ASTRA 6.3 assets (buttons/ and clips/) via /assets/mcq-figures/.
  // Raw full-page PDF scans (/assets/mcq/) and private/ files are NEVER exposed.
  if (mcqBank.figuresDir && existsSync(mcqBank.figuresDir)) {
    await fastify.register(fastifyStatic, {
      root: mcqBank.figuresDir,
      prefix: '/assets/mcq-figures/',
      decorateReply: false,
      maxAge: '1d',
      allowedPath: (pathName) => /^\/?(buttons|clips)\/[A-Za-z0-9._()~-]+\.(png|jpg|jpeg|webp)$/i.test(pathName)
    });
  }

  // Serve built Vite dist/ only
  if (existsSync(DIST_DIR)) {
    await fastify.register(fastifyStatic, {
      root: DIST_DIR,
      prefix: '/',
      decorateReply: true
    });
  }

  fastify.setNotFoundHandler((_req, reply) => {
    return reply.code(404).send({ error: { code: 'NOT_FOUND' } });
  });

  fastify.addHook('onClose', async () => {
    if (!opts.keepDbOpen) {
      db.close();
    }
  });

  return fastify;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3100);
  const app = await buildApp();
  await app.listen({ host, port });
  console.log(`ChemLab server listening on http://${host}:${port} (ASTRA 6.3 HKDSE MCQ bank: ${app.mcqBank?.size ?? 0} playable / ${app.mcqBank?.totalSize ?? 0} total)`);

  const ghRepo = process.env.GITHUB_BACKUP_REPO || '';
  const ghToken = process.env.GITHUB_BACKUP_TOKEN || '';
  const ghSecret = process.env.BACKUP_ENCRYPTION_KEY || process.env.EDGE_GATE_SECRET || '';
  let backupMgr = null;

  if (ghRepo.trim() && ghToken.trim() && ghSecret.trim()) {
    backupMgr = createGithubBackupManager({
      db: app.db,
      repo: ghRepo.trim(),
      token: ghToken.trim(),
      secret: ghSecret.trim(),
      intervalMs: 180_000
    });
    backupMgr.start();
    console.log(`[ChemLab CloudBackup] 3-minute encrypted sync enabled -> ${ghRepo.trim()}`);
  }

  let shuttingDown = false;
  const gracefulShutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[ChemLab] Received ${signal}, shutting down cleanly...`);
    if (backupMgr) {
      backupMgr.stop();
      try {
        const res = await Promise.race([
          backupMgr.syncNow(`shutdown:${signal}`),
          new Promise((resolve) => setTimeout(() => resolve({ timedOut: true }), 7000))
        ]);
        console.log('[ChemLab CloudBackup] Shutdown flush:', JSON.stringify(res));
      } catch (err) {
        console.error('[ChemLab CloudBackup] Shutdown flush error:', err?.message || err);
      }
    }
    await app.close().catch(() => {});
    process.exit(0);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}
