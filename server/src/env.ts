import 'dotenv/config';

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var ${name}`);
  return v;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: required('JWT_SECRET', 'dev-secret-change-me'),
  dbPath: required('DB_PATH', './data/twiggy.db'),
  datasetDir: required('DATASET_DIR', '../dataset'),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  // Compressed order-lifecycle timing so demos/evals don't wait real minutes.
  simStageSeconds: Number(process.env.SIM_STAGE_SECONDS ?? 6),
};
