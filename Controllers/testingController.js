// The Lab: try something new for one stage of the pipeline without touching the real one (Helpers/lab).
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR } from '../Utils/paths.js';
import { coachResult } from '../Helpers/lab/coachCheck.js';
import { canEvaluate, canRunCandidates, evaluate, runCandidate } from '../Helpers/lab/runners.js';
import { LAB_STAGES } from '../Helpers/lab/stages.js';
import { describe, findWorkspace, listWorkspaces, makeWorkspace, saveLabels, saveReview } from '../Helpers/lab/workspace.js';

const DECISIONS = ['not_reviewed', 'accurate', 'needs_work'];
const LABELS_MB = 2;

export function labIsOpen(req, res, next) {
  if (process.env.NODE_ENV !== 'production' || process.env.TESTING_CONSOLE_ENABLED === 'true') return next();
  return res.status(404).json({ error: 'Testing console is disabled.' });
}

// ?stage= and the name of the experiment lead to req.workspace
export function ownWorkspace(req, res, next) {
  req.stageId = Number(req.query.stage);
  req.workspace = findWorkspace(req.match.id, req.stageId, req.params.experimentId);
  return req.workspace ? next() : res.status(404).json({ error: 'Testing workspace not found' });
}

const noStage = (res) => res.status(400).json({ error: 'stage must be an integer from 1 to 9' });

export async function listTestingWorkspaces(req, res) {
  const stageId = Number(req.query.stage);
  if (!LAB_STAGES[stageId]) return noStage(res);
  return res.json(listWorkspaces(req.baseUrl, req.match.id, stageId));
}

export async function createTestingWorkspace(req, res) {
  const stageId = Number(req.body?.stage);
  if (!LAB_STAGES[stageId]) return noStage(res);
  return res.status(201).json(makeWorkspace(req.match, stageId));
}

export async function getTestingArtifact(req, res) {
  const name = decodeURIComponent(req.params.name);
  if (!name || path.basename(name) !== name) return res.status(400).json({ error: 'Invalid artifact name' });
  const artifact = path.join(req.workspace, 'outputs', name);
  if (!fs.existsSync(artifact) || !fs.statSync(artifact).isFile()) return res.status(404).json({ error: 'Artifact not found' });
  return res.sendFile(artifact);
}

export async function saveTestingWorkspaceReview(req, res) {
  const { decision = 'not_reviewed', checks, notes } = req.body || {};
  if (!DECISIONS.includes(decision)) return res.status(400).json({ error: 'Invalid review decision' });
  return res.json(saveReview(req.workspace, {
    decision,
    checks: checks && typeof checks === 'object' ? checks : {},
    notes: String(notes || '').slice(0, 10_000),
  }));
}

export async function saveTestingWorkspaceLabels(req, res) {
  const labels = req.body;
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) return res.status(400).json({ error: 'Labels must be a JSON object' });
  if (Buffer.byteLength(JSON.stringify(labels, null, 2)) > LABELS_MB * 1024 * 1024) return res.status(413).json({ error: 'Label payload is too large' });
  return res.json(saveLabels(req.workspace, labels));
}

export async function runTestingWorkspace(req, res) {
  if (!canRunCandidates()) return res.status(503).json({ error: 'The local candidate runner is not available.' });
  await runCandidate(req.workspace);
  return res.json(describe(req.baseUrl, req.workspace, req.stageId));
}

export async function evaluateMatchPipeline(req, res) {
  const { match } = req;
  const step = req.body?.step == null ? null : Number(req.body.step);
  if (step !== null && !LAB_STAGES[step]) return res.status(400).json({ error: 'step must be an integer from 1 to 9' });
  if (!canEvaluate()) return res.status(503).json({ error: 'The local ML evaluator is not available.' });
  if (!fs.existsSync(path.join(ARTIFACTS_DIR, match.id))) return res.status(409).json({ error: 'This match does not have an artifact folder yet.' });

  const scorecard = await evaluate(match.id, step);
  scorecard.results = scorecard.results.map((result) => {
    if (result.step === 1) return { ...result, metrics: { match_row: true, status: match.status, ...result.metrics } };
    return result.step === 8 ? coachResult(match) : result;
  });
  if (step === 8 && scorecard.results.length === 0) scorecard.results = [coachResult(match)];
  return res.json(scorecard);
}
