import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(__dirname, '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const VIDEOS_DIR = path.join(DATA_DIR, 'videos');
export const ARTIFACTS_DIR = path.join(DATA_DIR, 'artifacts');
export const ML_DIR = path.join(ROOT, 'NetCordML');
export const PYTHON_BIN = path.join(ML_DIR, 'venv', 'bin', 'python');

export function ensureDataDirectories() {
  for (const dir of [DATA_DIR, VIDEOS_DIR, ARTIFACTS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
