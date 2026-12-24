// A workspace of the Lab: a folder with a frozen copy of what one stage gets, a candidate that may be changed, and what it
// has written. data/testing/<match>/<stage>/<experiment>/
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, DATA_DIR } from '../../Utils/paths.js';
import { LAB_STAGES, folderOf } from './stages.js';
import { CANDIDATE, README, REVIEW } from './templates.js';

const TESTING_DIR = path.join(DATA_DIR, 'testing');
const PROMOTION_RULE = 'Port approved behavior into production and run the full regression set. Production must never import candidate.py.';
const fromProject = (file) => path.relative(path.resolve(DATA_DIR, '..'), file);
const TYPES = {
  image: ['.png', '.jpg', '.jpeg', '.webp'],
  video: ['.mp4', '.mov', '.webm'],
  json: ['.json'],
  text: ['.md', '.txt', '.log'],
};

function readJsonIfPresent(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// The folder of a workspace, or null. The name comes from an address, so it must be a name and not a way somewhere else.
export function findWorkspace(matchId, stageId, experimentId) {
  if (!LAB_STAGES[stageId] || !experimentId || path.basename(experimentId) !== experimentId) return null;
  const workspace = path.join(TESTING_DIR, matchId, folderOf(stageId), experimentId);
  return fs.existsSync(workspace) ? workspace : null;
}

function outputsOf(baseUrl, workspace, manifest, stageId) {
  const folder = path.join(workspace, 'outputs');
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ name }) => ({
      name,
      type: Object.keys(TYPES).find((type) => TYPES[type].includes(path.extname(name).toLowerCase())) || 'file',
      size: fs.statSync(path.join(folder, name)).size,
      url: `${baseUrl}/matches/${manifest.matchId}/workspaces/${manifest.experimentId}/artifacts/${encodeURIComponent(name)}?stage=${stageId}`,
    }))
    .sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
}

// A workspace the way the app shows it. baseUrl: the address of the Lab in this backend
export function describe(baseUrl, workspace, stageId) {
  const read = (...name) => readJsonIfPresent(path.join(workspace, ...name));
  const manifest = read('manifest.json');
  if (!manifest) return null;
  return {
    ...manifest,
    workspace: fromProject(workspace),
    candidate: fromProject(path.join(workspace, 'candidate.py')),
    artifacts: outputsOf(baseUrl, workspace, manifest, stageId),
    candidateResult: read('outputs', 'candidate_result.json'),
    validation: read('outputs', 'validation.json'),
    operatorReview: read('operator_review.json'),
    operatorLabels: read('operator_labels.json'),
  };
}

// All workspaces of a match for one stage, the newest first.
export function listWorkspaces(baseUrl, matchId, stageId) {
  const root = path.join(TESTING_DIR, matchId, folderOf(stageId));
  if (!fs.existsSync(root)) return [];
  const one = (name) => {
    try {
      return describe(baseUrl, path.join(root, name), stageId);
    } catch {
      return null;                                         // a folder somebody is just writing
    }
  };
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => one(entry.name))
    .filter(Boolean)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Copies what the stage needs. The video is not copied, only linked.
function snapshotInputs(match, workspace, stage) {
  const inputDir = path.join(workspace, 'inputs');
  const artifactDir = path.join(ARTIFACTS_DIR, match.id);
  const present = [];
  const missing = [];

  for (const name of stage.inputs) {
    if (name === 'video') {
      if (fs.existsSync(match.videoPath)) {
        const target = path.join(inputDir, `source${path.extname(match.videoPath) || '.mp4'}`);
        fs.symlinkSync(match.videoPath, target);
        present.push(path.basename(target));
      } else {
        missing.push('video');
      }
      continue;
    }

    const source = path.join(artifactDir, name);
    if (!fs.existsSync(source)) {
      missing.push(name);
      continue;
    }
    fs.copyFileSync(source, path.join(inputDir, name));
    present.push(name);
  }

  return { present, missing };
}

export function makeWorkspace(match, stageId) {
  const stage = LAB_STAGES[stageId];
  const experimentId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 8)}`;
  const workspace = path.join(TESTING_DIR, match.id, folderOf(stageId), experimentId);
  for (const folder of ['inputs', 'outputs']) fs.mkdirSync(path.join(workspace, folder), { recursive: true });

  const manifest = {
    version: 1,
    experimentId,
    matchId: match.id,
    matchTitle: match.title,
    stage: stageId,
    slug: stage.slug,
    title: stage.title,
    status: 'draft',
    createdAt: new Date().toISOString(),
    inputs: snapshotInputs(match, workspace, stage),
    productionTargets: stage.productionTargets,
    promotionRule: PROMOTION_RULE,
  };
  const write = (name, text) => fs.writeFileSync(path.join(workspace, name), text);
  write('manifest.json', JSON.stringify(manifest, null, 2));
  write('candidate.py', CANDIDATE({ ...stage, id: stageId }));
  write('README.md', README({ ...stage, id: stageId }, workspace));
  write('review.md', REVIEW);
  return { ...manifest, workspace: fromProject(workspace), candidate: fromProject(path.join(workspace, 'candidate.py')) };
}

const save = (workspace, name, said) => {
  const kept = { ...said, updatedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(workspace, name), JSON.stringify(kept, null, 2));
  return kept;
};
export const saveReview = (workspace, review) => save(workspace, 'operator_review.json', review);
export const saveLabels = (workspace, labels) => save(workspace, 'operator_labels.json', { version: 1, ...labels });
