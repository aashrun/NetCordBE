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

// Videos are stored with their full path. When the project folder moves, that
// path is wrong but the file is still in the videos folder under the same name.
export function findVideo(storedPath) {
  if (!storedPath) return null;
  if (fs.existsSync(storedPath)) return storedPath;
  const here = path.join(VIDEOS_DIR, path.basename(storedPath));
  return fs.existsSync(here) ? here : null;
}

export function readArtifact(matchId, name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ARTIFACTS_DIR, matchId, name), 'utf8'));
  } catch {
    return null;
  }
}
