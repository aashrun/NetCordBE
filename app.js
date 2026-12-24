import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { ARTIFACTS_DIR } from './Utils/paths.js';
import { initDb } from './Models/index.js';
import setupRoutes from './Routes/setupRoutes.js';
import playerRoutes from './Routes/playerRoutes.js';
import matchRoutes from './Routes/matchRoutes.js';
import trainingRoutes from './Routes/trainingRoutes.js';
import testingRoutes from './Routes/testingRoutes.js';
import { recoverOnBoot } from './Helpers/reading/jobs.js';
import { requireAuth } from './Auth/index.js';

const app = express();
const PORT = process.env.PORT || 7005;

const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].filter(Boolean);

const checkCorsOrigin = (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(null, false);
};

app.set('trust proxy', 1);
app.use(
  cors({
    origin: checkCorsOrigin,
    credentials: true,
    methods: 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use('/artifacts', express.static(ARTIFACTS_DIR));

function mountApi(basePath) {
  app.get(`${basePath}/health`, (req, res) => res.json({ ok: true, service: 'netcord-api' }));
  app.use(basePath, requireAuth);
  app.use(basePath, setupRoutes);
  app.use(`${basePath}/players`, playerRoutes);
  app.use(`${basePath}/matches`, matchRoutes);
  app.use(`${basePath}/training`, trainingRoutes);
  app.use(`${basePath}/testing`, testingRoutes);
}

mountApi('/api');
mountApi('/netcord/v1');

app.use((req, res) => {
  res.status(404).json({ error: { message: 'Resource not found', status: 404 } });
});

app.use((err, req, res, next) => {
  const code = err.status || err.statusCode || 500;
  let message = err.message || 'Internal error';

  if (err.name === 'SequelizeUniqueConstraintError') {
    message = 'A record with these details already exists.';
  } else if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeForeignKeyConstraintError') {
    message = err.errors?.[0]?.message || 'Invalid input.';
  } else if (err.name === 'MulterError') {
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large.' : `Upload error: ${err.message}`;
  }

  if (code >= 500) console.error(err);
  return res.status(code).json({ error: message });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`NetCord API listening on http://localhost:${PORT}`);
      recoverOnBoot();
    });
  })
  .catch((err) => {
    console.error('Database connection failed:', err.message);
    console.error('Local dev needs `brew services start postgresql@17` and a `netcord` database,');
    console.error('or set DATABASE_URL in NetCordBE/.env (e.g. your Neon connection string).');
    process.exit(1);
  });

export default app;
