import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, ML_DIR, PYTHON_BIN } from '../Utils/paths.js';

const MIN_LABELS = 50;

// Count operator stroke corrections across all analyzed matches — these are
// the training labels. Read straight from the artifact files the FE writes via
// the correction endpoint, so no DB round-trip is needed.
function countLabels() {
  let total = 0;
  const byStroke = {};
  if (!fs.existsSync(ARTIFACTS_DIR)) return { total, byStroke };
  for (const dir of fs.readdirSync(ARTIFACTS_DIR)) {
    const file = path.join(ARTIFACTS_DIR, dir, 'stroke_corrections.json');
    if (!fs.existsSync(file)) continue;
    try {
      const corrections = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const label of Object.values(corrections)) {
        total += 1;
        byStroke[label] = (byStroke[label] || 0) + 1;
      }
    } catch {
      // skip unreadable files
    }
  }
  return { total, byStroke };
}

export function getTrainingStatus(req, res) {
  const { total, byStroke } = countLabels();
  const modelExists = fs.existsSync(path.join(ML_DIR, 'models', 'stroke_clf.joblib'));
  res.json({
    labelCount: total,
    labelsByStroke: byStroke,
    minLabels: MIN_LABELS,
    ready: total >= MIN_LABELS,
    remaining: Math.max(0, MIN_LABELS - total),
    modelTrained: modelExists,
  });
}

export function trainStrokeClassifier(req, res, next) {
  try {
    const { total } = countLabels();
    if (total < MIN_LABELS) {
      return res.status(400).json({
        error: `Need ${MIN_LABELS} corrected strokes to train — you have ${total}. Relabel more strokes in the rally breakdown.`,
        labelCount: total,
      });
    }
    if (!fs.existsSync(PYTHON_BIN)) {
      return res.status(500).json({ error: 'Python env missing in NetCordML' });
    }

    const child = spawn(PYTHON_BIN, ['scripts/train_strokes.py'], { cwd: ML_DIR });
    let out = '';
    child.stdout.on('data', (b) => (out += b.toString()));
    child.stderr.on('data', (b) => (out += b.toString()));
    child.on('close', (code) => {
      const accMatch = out.match(/Cross-validated accuracy:\s*([\d.]+%)/);
      if (code === 0) {
        return res.json({
          ok: true,
          accuracy: accMatch ? accMatch[1] : null,
          log: out.trim().split('\n').slice(-6).join('\n'),
        });
      }
      return res.status(500).json({ error: 'Training failed', log: out.trim().slice(-600) });
    });
    child.on('error', (err) => next(err));
  } catch (error) {
    next(error);
  }
}
