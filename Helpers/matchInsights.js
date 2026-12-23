import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR } from '../Utils/paths.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

function loadArtifact(matchId, name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ARTIFACTS_DIR, matchId, name), 'utf8'));
  } catch {
    return null;
  }
}

function buildRallyContext(match) {
  const shots = loadArtifact(match.id, 'shots.json');
  const points = loadArtifact(match.id, 'points.json');
  if (!shots?.rallies?.length) return null;

  const corrections = match.pointCorrections || {};
  const winnerOf = {};
  const summary = { near: 0, far: 0, unknown: 0 };
  for (const p of points?.points || []) {
    const winner = corrections[String(p.rallyId)] ?? p.winner;
    winnerOf[p.rallyId] = winner;
    summary[winner || 'unknown'] += 1;
  }

  const digest = shots.rallies.slice(0, 40).map((rally) => ({
    rally: rally.id + 1,
    durationSec: Math.round((rally.endSec - rally.startSec) * 10) / 10,
    winner: winnerOf[rally.id] || 'unknown',
    corrected: corrections[String(rally.id)] !== undefined,
    sequence: rally.shots.map(
      (s) => `${s.player} ${s.stroke}${s.direction && s.direction !== 'straight' ? ` (${s.direction})` : ''}${s.hand === 'backhand' ? ' [bh]' : ''}`
    ),
  }));

  return {
    rallyCount: shots.rallies.length,
    shuttleCoverage: shots.shuttleCoverage,
    strokeMix: shots.strokeSummary,
    pointSummary: points ? summary : null,
    corrected: Object.keys(corrections).length,
    digest,
  };
}

// Compact, evidence-carrying view of brain.json for the report + LLM prompt.
function buildBrainContext(match) {
  const brain = loadArtifact(match.id, 'brain.json');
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

function buildRallyWeaknesses(match, rallyContext, focusLabel) {
  if (!rallyContext) return [];
  const weaknesses = [];
  const focusSide = match.playerSide;
  const isSelf = match.analysisSubject === 'self';
  const pronoun = isSelf ? 'You' : focusLabel || 'The focus player';

  const lost = rallyContext.digest.filter(
    (r) => r.winner && r.winner !== 'unknown' && r.winner !== focusSide
  );
  if (lost.length >= 3) {
    const finalStrokes = {};
    for (const rally of lost) {
      const own = rally.sequence.filter((s) => s.startsWith(focusSide));
      if (!own.length) continue;
      const stroke = own[own.length - 1].replace(`${focusSide} `, '').split(' (')[0].split(' [')[0];
      finalStrokes[stroke] = (finalStrokes[stroke] || 0) + 1;
    }
    const [topStroke, count] = Object.entries(finalStrokes).sort((a, b) => b[1] - a[1])[0] || [];
    if (topStroke && count / lost.length >= 0.5 && topStroke !== 'unclear') {
      weaknesses.push({
        metric: 'losing_pattern',
        severity: count / lost.length >= 0.7 ? 'high' : 'medium',
        text: `${pronoun} lost ${count} of ${lost.length} decided rallies right after playing a ${topStroke}.`,
        evidence: 'Pattern from rally-level stroke sequencing; verify the linked rallies in the breakdown.',
      });
    }
  }

  if (rallyContext.pointSummary) {
    const won = rallyContext.pointSummary[focusSide] || 0;
    const lostPts = rallyContext.pointSummary[focusSide === 'near' ? 'far' : 'near'] || 0;
    if (won + lostPts >= 4 && lostPts > won) {
      weaknesses.push({
        metric: 'point_deficit',
        severity: 'medium',
        text: `${pronoun} lost the tracked points ${lostPts}–${won}.`,
        evidence: `Auto-attributed rally winners${rallyContext.corrected ? ` with ${rallyContext.corrected} operator corrections` : ''}; confidence depends on shuttle-track coverage (${Math.round((rallyContext.shuttleCoverage || 0) * 100)}%).`,
      });
    }
  }

  return weaknesses;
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
  return player.side === 'near' ? 'Near player' : 'Far player';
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

function addWeakness(weaknesses, metric, severity, text, evidence) {
  weaknesses.push({ metric, severity, text, evidence });
}

function buildLocalWeaknesses(match, focus, opponent) {
  if (!focus) return [];

  const weaknesses = [];
  const z = focus.zones;
  const isSelf = match.analysisSubject === 'self';
  const pronoun = isSelf ? 'You' : focus.label;

  if (focus.coveragePercent !== null && focus.coveragePercent < 14) {
    addWeakness(
      weaknesses,
      'court_coverage',
      focus.coveragePercent < 10 ? 'high' : 'medium',
      `${pronoun} covered only ${focus.coveragePercent}% of the court area.`,
      'Low court coverage usually means the player is getting held in predictable lanes or is late recovering to base.'
    );
  }

  if (opponent?.coveragePercent && focus.coveragePercent !== null) {
    const gap = round(opponent.coveragePercent - focus.coveragePercent);
    if (gap >= 5) {
      addWeakness(
        weaknesses,
        'coverage_gap',
        gap >= 10 ? 'high' : 'medium',
        `${pronoun} covered ${gap}% less court than the opposite player.`,
        'A large coverage gap can point to weaker recovery after shots, weaker directional changes, or shorter rally control.'
      );
    }
  }

  if (z.rear !== null && z.rear < 18) {
    addWeakness(
      weaknesses,
      'rear_court',
      z.rear < 10 ? 'high' : 'medium',
      `${pronoun} spent only ${z.rear}% of tracked time in the rear court.`,
      'This often points to trouble moving back for clears, lifts, and deep pressure.'
    );
  }

  if (z.front !== null && z.front < 10) {
    addWeakness(
      weaknesses,
      'front_court',
      'medium',
      `${pronoun} spent only ${z.front}% of tracked time in the front court.`,
      'Low front-court presence can mean late net coverage or missed chances to pressure short replies.'
    );
  }

  if (z.sideGap !== null && z.sideGap > 35) {
    addWeakness(
      weaknesses,
      'side_bias',
      z.sideGap > 50 ? 'high' : 'medium',
      `${pronoun} had a ${z.sideGap}% left-right court-positioning gap.`,
      'A heavy side bias can expose one wing and may show avoidance of a weaker side.'
    );
  }

  if (focus.presence !== null && focus.presence < 80) {
    addWeakness(
      weaknesses,
      'tracking_quality',
      'low',
      `${pronoun} was tracked in ${focus.presence}% of processed frames.`,
      'Treat this readout carefully; camera angle, occlusion, or calibration can reduce tracking confidence.'
    );
  }

  if (weaknesses.length === 0) {
    addWeakness(
      weaknesses,
      'balance',
      'low',
      `${pronoun} did not show an obvious coverage weakness in this analysis.`,
      'Look at shot quality and tactical decisions next; movement coverage alone may not explain the rally pattern.'
    );
  }

  return weaknesses.slice(0, 5);
}

function buildLocalSummary(match, focus, opponent, weaknesses) {
  const isSelf = match.analysisSubject === 'self';
  const subject = isSelf ? 'your' : `${focus?.label || 'the focus player'}'s`;
  const coverage = focus?.coveragePercent ?? 'unknown';
  const oppCoverage = opponent?.coveragePercent ?? 'unknown';
  const primary = weaknesses[0]?.metric?.replace(/_/g, ' ') || 'movement balance';

  return `Singles analysis focused on ${subject} ${match.playerSide} side. Coverage was ${coverage}% versus ${oppCoverage}% for the other tracked player. The clearest movement signal is ${primary}.`;
}

function buildPrompt(match, profiles, weaknesses, rallyContext, brainContext) {
  const focus = profiles.find((player) => player.side === match.playerSide);
  const opponent = profiles.find((player) => player.side !== match.playerSide);

  return [
    {
      role: 'system',
      content:
        'You are a badminton singles performance analyst. Use only the supplied movement metrics, rally data and brain analysis. Stroke labels, rally winners, patterns and technique indicators are automated estimates — treat low-coverage data cautiously. The gamePlan items are computed from measured evidence: you may rephrase or merge them, but never add tactics, shots or numbers that are not in the data. Never base a weakness on a single rally. When citing a rally, reference it as "rally N". Return concise JSON only.',
    },
    {
      role: 'user',
      content: JSON.stringify({
        task:
          'Write a short, practical weakness readout for the focus player after a singles match analysis.',
        match: {
          title: match.title,
          analysisSubject: match.analysisSubject,
          focusSide: match.playerSide,
          identityMethod: match.identityMethod,
          note:
            'Identity is chosen by side selection before upload; this is not face recognition.',
        },
        focus,
        opponent,
        rallies: rallyContext,
        localWeaknesses: weaknesses,
        brain: brainContext,
        outputShape: {
          coachSummary: 'one paragraph, 45 words max',
          priorities: ['three short action priorities; cite rally numbers where the rally data supports it'],
          gamePlan: ['up to four plain-language tactics against this opponent, ONLY from brain.gamePlan'],
          techniqueFocus: ['up to two technique or footwork cues, ONLY from brain.focus.findings; empty if none'],
          caveat: 'one sentence about camera/calibration/shuttle-tracking limits if relevant',
        },
      }),
    },
  ];
}

async function fetchOpenRouterCoachReadout(match, profiles, weaknesses, rallyContext, brainContext) {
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
      messages: buildPrompt(match, profiles, weaknesses, rallyContext, brainContext),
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
    return { model: data.model || model, coachSummary: content, priorities: [], caveat: null };
  }
}

export async function buildMatchInsightReport(matchLike) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const players = match.stats?.players || [];
  const profiles = players.map((player) => profilePlayer(match, player));
  const focus = profiles.find((player) => player.side === match.playerSide) || profiles[0] || null;
  const opponent = profiles.find((player) => player.side !== focus?.side) || null;
  const rallyContext = buildRallyContext(match);
  const brainContext = buildBrainContext(match);
  const weaknesses = [
    ...buildRallyWeaknesses(match, rallyContext, focus?.label),
    ...buildLocalWeaknesses(match, focus, opponent),
  ].slice(0, 6);
  const summary = buildLocalSummary(match, focus, opponent, weaknesses);

  const report = {
    version: 3,
    generatedAt: new Date().toISOString(),
    scope: 'singles',
    analysisSubject: match.analysisSubject || 'self',
    identityMethod: match.identityMethod || 'side_selection',
    focusSide: match.playerSide,
    focusLabel: focus?.label || match.focusLabel || null,
    summary,
    players: profiles,
    weaknesses,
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
    const coach = await fetchOpenRouterCoachReadout(match, profiles, weaknesses, rallyContext, brainContext);
    if (coach) {
      report.coach = coach;
      report.source = 'openrouter';
    }
  } catch (error) {
    report.coach = {
      error: error.message,
      coachSummary: null,
      priorities: [],
      caveat: 'AI coach summary was unavailable; local movement metrics are still shown.',
    };
    report.source = 'local_with_openrouter_error';
  }

  return report;
}
