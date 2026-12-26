// A player over all their matches: the six skills after every match, what got better, what to work on, and the plan.
import { readFile } from '../reading/matchFiles.js';
import { reportOf } from '../report/playerReport.js';
import { candidates, pick } from './nextSteps.js';

export const SKILLS = ['reaction', 'footwork', 'technique', 'grip', 'endurance', 'deception'];
export const SURE_AFTER = 5; // matches until a profile is called sure
const DRIFT = 6; // points a player may change by from one match to the next: older matches count less
const FADES = 0.8; // what a finding of the match before still counts
const CLEAR = 1.3; // times the error: a change that is said out loud

export const playedOn = (match) => match.playedAt || match.createdAt;

// { points, off } of several measurements of the same thing, oldest first. The newest counts most, unless it is a rough one.
export function level(rows) {
  const seen = rows.map((r, i) => r && r.points != null && { ...r, w: 1 / ((r.off ?? 15) ** 2 + (DRIFT * (rows.length - 1 - i)) ** 2) }).filter(Boolean);
  if (!seen.length) return null;
  const sum = seen.reduce((s, r) => s + r.w, 0);
  return { points: Math.round(seen.reduce((s, r) => s + r.w * r.points, 0) / sum), off: Math.round(Math.sqrt(1 / sum)), matches: seen.length };
}

// The last match against everything before it: 1 better, -1 worse, 0 about the same or not to be told.
export function change(rows) {
  const last = rows.at(-1);
  const before = level(rows.slice(0, -1));
  if (last?.points == null || !before) return null;
  const by = last.points - before.points;
  return { by, way: Math.abs(by) > CLEAR * Math.hypot(last.off ?? 15, before.off) ? Math.sign(by) : 0 };
}

// How the points ended. lost: own mistakes by their kind, winners of the other one, and what nobody saw; won: the same for theirs.
export function endingsOf(book, side) {
  const out = { lost: { net: 0, out: 0, winner: 0, unseen: 0 }, won: { mistake: 0, winner: 0, unseen: 0 } };
  for (const { point, winner, ending } of book?.points || []) {
    if (!point || !winner) continue;
    if (winner === side) out.won[ending.mistake ? 'mistake' : ending.kind === 'unseen' ? 'unseen' : 'winner'] += 1;
    else out.lost[!ending.mistake ? (ending.kind === 'unseen' ? 'unseen' : 'winner') : ending.kind === 'net' ? 'net' : 'out'] += 1;
  }
  return out;
}

// What is taken from one match.
export function matchRow(match, { report = reportOf(match), skills = readFile(match, 'skills.json'), book = readFile(match, 'match.json') } = {}) {
  const side = match.playerSide === 'far' ? 'far' : 'near';
  const mine = skills?.players?.[side];
  const games = report.score.sure ? report.score.games : [];
  const over = games.filter((g) => g.over);
  const [won, lost] = [over.filter((g) => g.won).length, over.filter((g) => !g.won).length];
  const measures = {};
  for (const name of SKILLS) for (const r of mine?.skills?.[name]?.rows || []) if (r.points != null) measures[r.key] = { skill: name, ...r, off: r.pointsOff };
  return {
    id: match.id,
    title: match.title,
    date: playedOn(match),
    games: games.map(({ you, them, over: done }) => ({ you, them, over: done })),
    won: won === lost ? null : won > lost,
    rallies: { won: report.score.won, lost: report.score.lost, all: report.facts.rallies },
    ranM: report.facts.ranM,
    perRallyM: report.facts.perRallyM,
    topKmh: report.facts.topKmh,
    playSec: report.facts.playSec,
    strokes: report.rallies.reduce((n, r) => n + (r.shots || 0), 0),
    skills: Object.fromEntries(SKILLS.map((name) => [name, mine?.skills?.[name]?.points != null ? { points: mine.skills[name].points, off: mine.skills[name].off } : null])),
    measures,
    findings: candidates({ player: mine, notes: report.notes, book, side }),
    strong: mine?.strong || [],
    endings: endingsOf(book, side),
    seen: Boolean(mine),
  };
}

// What to work on, from all matches together: what comes back in every match counts more than what was seen once.
export function findingsOver(rows) {
  const fade = rows.map((_, i) => FADES ** (rows.length - 1 - i));
  const all = fade.reduce((a, b) => a + b, 0);
  const keys = new Map();
  rows.forEach((row, i) => {
    for (const f of row.findings) {
      const k = keys.get(f.key) || { weight: 0, in: 0 };
      keys.set(f.key, { ...f, weight: k.weight + (f.weight * fade[i]) / all, in: k.in + 1, match: row.id }); // the words and the proof of the newest match
    }
  });
  return [...keys.values()].map((k) => ({ ...k, weight: Math.round(k.weight * 10) / 10, of: rows.length })).sort((a, b) => b.weight - a.weight);
}

function measuresOver(rows) {
  const out = {};
  for (const row of rows) for (const [key, m] of Object.entries(row.measures)) out[key] = { ...m, history: [...(out[key]?.history || []), { match: row.id, date: row.date, value: m.value, points: m.points, off: m.off }] };
  for (const m of Object.values(out)) {
    m.now = level(m.history);
    m.change = change(m.history);
    delete m.worst;
    delete m.best;
  }
  return out;
}

const total = (rows, of) => rows.reduce((s, r) => s + (of(r) || 0), 0);
const together = (list) => list.reduce((all, one) => { for (const [k, n] of Object.entries(one)) all[k] = (all[k] || 0) + n; return all; }, {});

// rows: matchRow() of every match, oldest first
export function profileOf(rows) {
  const seen = rows.filter((r) => r.seen);
  const over = Object.fromEntries(SKILLS.map((name) => {
    const list = seen.map((r) => r.skills[name]);
    return [name, { now: level(list), change: change(list.filter(Boolean)) }];
  }));
  const measures = measuresOver(seen);
  const moved = Object.values(measures).filter((m) => m.change?.way).map((m) => ({ key: m.key, skill: m.skill, name: m.name, unit: m.unit, digits: m.digits, way: m.change.way, by: m.change.by, from: m.history.at(-2).value, to: m.history.at(-1).value }));
  return {
    // the line of the chart: the level after each match, not the match alone - one match is a rough measurement
    matches: rows.map((r) => {
      const { measures: _, findings: __, strong: ___, ...rest } = r;
      const upTo = seen.slice(0, seen.indexOf(r) + 1);
      return { ...rest, level: r.seen ? Object.fromEntries(SKILLS.map((name) => [name, level(upTo.map((x) => x.skills[name]))?.points ?? null])) : null };
    }),
    skills: over,
    measures,
    better: moved.filter((m) => m.way > 0).sort((a, b) => b.by - a.by),
    worse: moved.filter((m) => m.way < 0).sort((a, b) => a.by - b.by),
    findings: findingsOver(seen.length ? seen : rows),
    strong: seen.at(-1)?.strong || [],
    sure: { matches: seen.length, of: SURE_AFTER },
    totals: {
      matches: rows.length,
      won: rows.filter((r) => r.won === true).length,
      lost: rows.filter((r) => r.won === false).length,
      rallies: total(rows, (r) => r.rallies.all),
      ralliesWon: total(rows, (r) => r.rallies.won),
      ralliesLost: total(rows, (r) => r.rallies.lost),
      metres: Math.round(total(rows, (r) => r.ranM)),
      playSec: Math.round(total(rows, (r) => r.playSec)),
      strokes: total(rows, (r) => r.strokes),
      lost_by: together(rows.map((r) => r.endings.lost)),
      won_by: together(rows.map((r) => r.endings.won)),
    },
  };
}

export const suggested = (profile) => pick(profile.findings);

// Matches that count: read, about the player themselves, and by a version that measured metres correctly; oldest first.
export function counted(matches) {
  const done = matches.filter((m) => m.status === 'done' && m.stats && m.analysisSubject !== 'other');
  return { use: done.filter((m) => m.court?.report).sort((a, b) => new Date(playedOn(a)) - new Date(playedOn(b))), older: done.filter((m) => !m.court?.report).length };
}
