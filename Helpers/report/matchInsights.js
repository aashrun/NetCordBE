import { readArtifact } from '../../Utils/paths.js';
import { NO_POINT } from '../reading/told.js';
import { buildPlayerReport } from './playerReport.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Rallies for the coach's note. Stroke names are only passed on where they were
// tested (a high broadcast-like camera); a guess would become confident advice.
function buildRallyContext(match, shots, points) {
  if (!shots?.rallies?.length) return null;
  const trusted = shots.strokeNames === 'tested';

  const corrections = match.pointCorrections || {};
  const winnerOf = {};
  const summary = { near: 0, far: 0, unknown: 0 };
  for (const p of points?.points || []) {
    const said = corrections[String(p.rallyId)];
    const winner = said === NO_POINT ? null : said ?? p.winner;
    winnerOf[p.rallyId] = winner;
    summary[winner || 'unknown'] += 1;
  }

  const digest = shots.rallies.slice(0, 40).map((rally) => ({
    rally: rally.id + 1,
    durationSec: Math.round((rally.endSec - rally.startSec) * 10) / 10,
    winner: winnerOf[rally.id] || 'unknown',
    shots: rally.shots.length,
    corrected: corrections[String(rally.id)] !== undefined,
    ...(trusted
      ? { sequence: rally.shots.map((s) => `${s.player} ${s.stroke}${s.direction && s.direction !== 'straight' ? ` (${s.direction})` : ''}${s.hand === 'backhand' ? ' [bh]' : ''}`) }
      : {}),
  }));

  return {
    rallyCount: shots.rallies.length,
    shuttleCoverage: shots.shuttleCoverage,
    strokeNames: trusted ? 'tested' : 'guess',
    strokeMix: trusted ? shots.strokeSummary : null,
    pointSummary: points ? summary : null,
    corrected: Object.keys(corrections).length,
    digest,
  };
}

// Compact, evidence-carrying view of brain.json for the report + LLM prompt.
function buildBrainContext(match, shots) {
  const brain = shots?.strokeNames === 'tested' ? readArtifact(match.id, 'brain.json') : null;
  if (!brain?.players) return null;
  const focusSide = match.playerSide || 'near';
  const oppSide = focusSide === 'near' ? 'far' : 'near';
  const pick = (side) => {
    const p = brain.players[side];
    if (!p) return null;
    const findings = [
      ...(p.movement?.findings || []),
      ...(p.footwork?.findings || []),
      ...(p.technique?.findings || []),
    ].map((f) => ({ text: f.text, evidence: f.evidence, severity: f.severity }));
    return {
      shots: p.shots,
      handedness: p.handedness?.hand || null,
      style: p.style
        ? { primary: p.style.primary, headline: p.style.headline, traits: (p.style.traits || []).slice(0, 3).map((t) => t.text) }
        : null,
      patterns: (p.patterns || [])
        .filter((x) => x.confidence !== 'low')
        .slice(0, 5)
        .map((x) => ({ text: x.text, support: x.support, confidence: x.confidence })),
      predictability: p.predictions?.predictability || null,
      findings: findings.slice(0, 5),
    };
  };
  return {
    focus: pick(focusSide),
    opponent: pick(oppSide),
    gamePlan: (brain.gamePlan?.[focusSide] || []).map((g) => ({ text: g.text, why: g.why })),
    quality: brain.quality || null,
  };
}

function round(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Number(Number(value).toFixed(digits));
}

function zoneTotal(zones, keys) {
  return round(keys.reduce((sum, key) => sum + Number(zones?.[key] || 0), 0), 1);
}

function playerLabel(match, player) {
  if (!player) return 'Unknown player';
  if (player.side === match.playerSide) {
    if (match.analysisSubject === 'self') return match.player?.name || 'You';
    return match.focusLabel || 'Focus player';
  }
  return 'Opponent';
}

function profilePlayer(match, player) {
  const zones = player?.zones || {};
  const left = zoneTotal(zones, ['front_left', 'mid_left', 'rear_left']);
  const right = zoneTotal(zones, ['front_right', 'mid_right', 'rear_right']);
  const front = zoneTotal(zones, ['front_left', 'front_right']);
  const mid = zoneTotal(zones, ['mid_left', 'mid_right']);
  const rear = zoneTotal(zones, ['rear_left', 'rear_right']);
  const sideGap = left !== null && right !== null ? round(Math.abs(left - right), 1) : null;

  return {
    id: player.id,
    side: player.side,
    label: playerLabel(match, player),
    coveragePercent: round(player.coverage_percent),
    distanceM: round(player.distance_m),
    workRateMPerMin: round(player.distance_m_per_min),
    avgSpeedMps: round(player.avg_speed_mps),
    topSpeedMps: round(player.top_speed_mps),
    presence: round((player.presence || 0) * 100),
    zones: {
      front,
      mid,
      rear,
      left,
      right,
      sideGap,
      raw: zones,
    },
  };
}

function buildPrompt(report, rallyContext, brainContext) {
  return [
    {
      role: 'system',
      content:
        'You are a badminton coach writing a short note to a singles player who is not used to statistics. Use short everyday words and short sentences: no technical terms, no units except metres and seconds, no mention of tracking, data or software. Use only the facts supplied; never add tactics, shots or numbers that are not in them. If a list is empty, do not invent something to fill it. Never judge from a single rally, and do not mention the score, it may still be corrected. Return JSON only.',
    },
    {
      role: 'user',
      content: JSON.stringify({
        task: report.self
          ? 'Write the note to the player ("you").'
          : `Write the note about ${report.name || 'the player'}, for the person who will play against or coach them.`,
        facts: report.facts,
        timeOnCourtPercent: report.zones,
        whatStandsOut: report.notes.map(({ title, text, work }) => ({ title, text, work })),
        rallies: rallyContext,
        shotsAndHabits: brainContext,
        outputShape: {
          coachSummary: 'two or three sentences, 45 words at most',
          priorities: ['up to three things to work on, at most 15 words each, ONLY from whatStandsOut.work or shotsAndHabits; empty if there are none'],
          gamePlan: ['up to three plain tactics, ONLY from shotsAndHabits.gamePlan; empty if none'],
        },
      }),
    },
  ];
}

async function fetchCoachNote(report, rallyContext, brainContext) {
  if (!process.env.OPENROUTER_API_KEY) return null;

  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:7006',
      'X-OpenRouter-Title': process.env.OPENROUTER_APP_TITLE || 'NetCord',
    },
    body: JSON.stringify({
      model,
      messages: buildPrompt(report, rallyContext, brainContext),
      temperature: 0.25,
      // Reasoning models (gpt-oss etc.) spend tokens thinking before emitting
      // content; a tight budget returns an empty message. Keep headroom.
      max_tokens: 2500,
      reasoning: { effort: 'low' },
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`OpenRouter ${response.status}: ${body.slice(0, 300)}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    return { model: data.model || model, ...JSON.parse(content) };
  } catch {
    return { model: data.model || model, coachSummary: content, priorities: [] };
  }
}

export async function buildMatchInsightReport(matchLike) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const shots = readArtifact(match.id, 'shots.json');
  const points = readArtifact(match.id, 'points.json');
  const plain = buildPlayerReport(match, { shots, points, book: readArtifact(match.id, 'match.json') });
  const profiles = (match.stats?.players || []).map((player) => profilePlayer(match, player));
  const focus = profiles.find((player) => player.side === match.playerSide) || profiles[0] || null;
  const rallyContext = buildRallyContext(match, shots, points);
  const brainContext = buildBrainContext(match, shots);

  const report = {
    version: 4,
    generatedAt: new Date().toISOString(),
    scope: 'singles',
    analysisSubject: match.analysisSubject || 'self',
    identityMethod: match.identityMethod || 'side_selection',
    focusSide: match.playerSide,
    focusLabel: focus?.label || match.focusLabel || null,
    summary: plain.headline,
    players: profiles,
    // read by the training plan (drills.js)
    weaknesses: plain.notes.filter((n) => n.tone === 'watch').map((n) => ({ metric: n.key, severity: 'medium', text: n.text, evidence: null })),
    rallies: rallyContext
      ? {
          count: rallyContext.rallyCount,
          pointSummary: rallyContext.pointSummary,
          strokeMix: rallyContext.strokeMix,
          shuttleCoverage: rallyContext.shuttleCoverage,
        }
      : null,
    brain: brainContext,
    coach: null,
    source: 'local',
  };

  try {
    const coach = await fetchCoachNote(plain, rallyContext, brainContext);
    if (coach) {
      report.coach = coach;
      report.source = 'openrouter';
    }
  } catch (error) {
    // The report is complete without the note.
    console.error(`Coach note unavailable: ${error.message}`);
    report.source = 'local_with_openrouter_error';
  }

  return report;
}
