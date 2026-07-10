// Weakness metric -> drill library. Deterministic and explainable: every
// drill cites which detected signal put it on the plan. The LLM coach can
// phrase advice, but the training plan itself stays rule-based.

const DRILL_LIBRARY = {
  rear_court: {
    title: 'Rear-court depth circuit',
    protocol: '4x2min multi-shuttle: alternate deep forehand/backhand corners, recover to base between feeds. 60s rest.',
    why: 'Low rear-court presence — opponents can pin you mid-court with length.',
    weight: 3,
  },
  backhand_side: {
    title: 'Backhand-corner ladder',
    protocol: '3x10 round-the-head clears from the backhand corner, then 3x10 backhand drops. Finish with 2min shadow footwork to that corner.',
    why: 'Positioning skews away from the backhand side.',
    weight: 3,
  },
  losing_pattern: {
    title: 'Pattern-breaking rally drill',
    protocol: 'Conditioned games: the stroke that keeps losing you rallies is banned — force yourself onto alternatives for 3 games to 11.',
    why: 'A single stroke precedes most of your lost rallies.',
    weight: 4,
  },
  point_deficit: {
    title: 'Rally-closing pressure sets',
    protocol: 'Play 5 points starting every rally at 8-8: serve, third-shot attack, finish. Track conversion.',
    why: 'Losing more tracked points than you win.',
    weight: 2,
  },
  coverage: {
    title: 'Six-corner shadow footwork',
    protocol: '5x45s shadow covering all six corners from base, split-step on every imaginary opponent contact. 45s rest.',
    why: 'Court coverage is trending down.',
    weight: 2,
  },
  distancePerMin: {
    title: 'Work-rate intervals',
    protocol: '8x30s fast multi-shuttle anywhere-feeds with 30s rest — sustain movement output across the set.',
    why: 'Work rate (distance per minute) is trending down.',
    weight: 2,
  },
  avgSpeed: {
    title: 'First-step acceleration drill',
    protocol: '10x baseline-to-net sprints triggered by a partner call, focus on split-step timing and first two steps.',
    why: 'Average movement speed is trending down.',
    weight: 2,
  },
  topSpeed: {
    title: 'Explosive lunge matrix',
    protocol: '4x6 max-effort lunges to alternating front corners with full recovery — quality over volume.',
    why: 'Top speed is trending down.',
    weight: 1,
  },
  calibration: null, // data-quality note, not trainable
};

export function buildDrillPlan(progressInsights, recentMatches) {
  const signals = new Map(); // metric -> {count, texts}

  const add = (metric, text) => {
    if (!DRILL_LIBRARY[metric]) return;
    const cur = signals.get(metric) || { count: 0, texts: [] };
    cur.count += 1;
    if (text && cur.texts.length < 2) cur.texts.push(text);
    signals.set(metric, cur);
  };

  for (const ins of progressInsights) {
    if (ins.kind === 'weakness' || ins.kind === 'regression') add(ins.metric, ins.text);
  }
  for (const match of recentMatches.slice(-3)) {
    for (const w of match.aiInsights?.weaknesses || []) {
      add(w.metric, w.text);
    }
  }

  const plan = [...signals.entries()]
    .map(([metric, sig]) => ({
      metric,
      ...DRILL_LIBRARY[metric],
      priority: sig.count * DRILL_LIBRARY[metric].weight,
      evidence: sig.texts,
      seenIn: sig.count,
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 5)
    .map((d, i) => ({ rank: i + 1, ...d }));

  return plan;
}
