// The training plan of a player: three things at a time, each with an exercise, the days it was done, and what the matches
// since then say about it. Kept with the player:
//   { items: [{ key, by: 'netcord' | 'coach', since, start: { match, value, points }, days: ['2026-12-26', ...] }], done: [{ key, since, until }] }
import { STEPS, pick } from './nextSteps.js';
import { LIBRARY } from './library.js';

export const REACHED = 62; // points from which on a measure is no longer something to work on
const MOVED = 5; // points: less is "about the same"

const newest = (profile, key) => profile.measures[key]?.history.at(-1) || null;
const levelOf = (profile, key) => profile.measures[key]?.now?.points ?? null;

function item(profile, key, by, now) {
  const last = newest(profile, key);
  return { key, by, since: now, start: { match: profile.matches.at(-1)?.id ?? null, value: last?.value ?? null, points: levelOf(profile, key) }, days: [] };
}

// Brings the plan up to date with the matches: what has been reached makes room for the next thing. What NetCord has put in and
// nobody has begun with follows the newest match; what the coach has put in, or what has been trained, stays.
export function renewed(plan, profile, now = new Date().toISOString()) {
  if (!profile.findings.length && !plan?.items?.length) return plan || { items: [], done: [] };
  const last = profile.matches.at(-1)?.id;
  const done = [...(plan?.done || [])];
  let items = (plan?.items || []).filter((i) => {
    const reached = i.start?.points != null && i.start.match !== last && (levelOf(profile, i.key) ?? 0) >= REACHED;
    if (reached) done.push({ key: i.key, since: i.since, until: now });
    return !reached;
  });
  items = items.filter((i) => i.by === 'coach' || i.days.length || i.start?.match === last);
  if (!plan?.fixed) {
    for (const f of pick(profile.findings, STEPS + items.length)) {
      if (items.length >= STEPS) break;
      if (!items.some((i) => i.key === f.key)) items.push(item(profile, f.key, 'netcord', now));
    }
  }
  return { ...(plan || {}), items: items.slice(0, STEPS), done: done.slice(-30) };
}

// The coach picks what is in it; what was in it before keeps its days.
export function chosen(plan, profile, keys, now = new Date().toISOString()) {
  const known = keys.filter((k) => LIBRARY[k]).slice(0, STEPS);
  return { ...(plan || {}), done: plan?.done || [], items: known.map((k) => ({ ...(plan?.items?.find((i) => i.key === k) || item(profile, k, 'coach', now)), by: 'coach' })), fixed: true };
}

export function ticked(plan, key, day, on) {
  return { ...plan, items: plan.items.map((i) => (i.key !== key ? i : { ...i, days: on ? [...new Set([...i.days, day])].sort() : i.days.filter((d) => d !== day) })) };
}

// The plan as the page shows it.
export function shownPlan(plan, profile) {
  return {
    fixed: Boolean(plan?.fixed),
    done: (plan?.done || []).map((d) => ({ ...d, title: profile.measures[d.key]?.name || LIBRARY[d.key]?.title || d.key })),
    items: (plan?.items || []).map((i) => {
      const m = profile.measures[i.key];
      const f = profile.findings.find((x) => x.key === i.key);
      const points = levelOf(profile, i.key);
      const newer = Boolean(m && i.start.match && newest(profile, i.key)?.match !== i.start.match);
      const by = newer && i.start.points != null ? points - i.start.points : null;
      return {
        ...i,
        title: f?.title || m?.name || LIBRARY[i.key]?.title,
        say: f?.say || null,
        skill: m?.skill || f?.skill || 'game',
        exercise: LIBRARY[i.key] || null,
        match: f?.match || null,
        proof: f?.proof?.length || 0,
        seen: f ? { in: f.in, of: f.of } : null,
        measure: m ? { unit: m.unit, digits: m.digits, better: m.better, low: m.low, high: m.high, value: newest(profile, i.key).value, points } : null,
        state: by == null ? 'waiting' : by >= MOVED ? 'better' : by <= -MOVED ? 'worse' : 'same',
      };
    }),
    // what else could be worked on, for the coach to choose from
    others: profile.findings.filter((f) => LIBRARY[f.key] && !plan?.items?.some((i) => i.key === f.key)).slice(0, 8).map(({ key, title, skill, weight }) => ({ key, title, skill, weight })),
  };
}
