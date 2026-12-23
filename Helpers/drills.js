// What the report found -> an exercise. Fixed and explainable: every exercise
// says which finding put it on the plan. Keys are the notes of playerReport.js
// and the trends of insights.js.

const DRILL_LIBRARY = {
  ran_more: {
    title: 'Make them run',
    protocol: 'Play games to 11 where you may only aim at the four corners. Step back to the middle after every shot.',
    why: 'You ran clearly more than your opponent.',
    weight: 3,
  },
  rear_court: {
    title: 'Get to the back corners',
    protocol: '4 rounds of 2 minutes: a partner feeds to your two back corners in turn. Back to the middle after every shot. 1 minute rest.',
    why: 'You were hardly ever at the back of the court.',
    weight: 3,
  },
  pushed_back: {
    title: 'Back, then straight to the middle',
    protocol: '3 rounds of 10 high shots to the back. After each one, step forward and touch the middle before the next.',
    why: 'You spent a lot of the rally time at the back.',
    weight: 3,
  },
  side_bias: {
    title: 'Work on the open side',
    protocol: '3 rounds of 10 shots on the side you use less, then 2 minutes of footwork to that side without a shuttle.',
    why: 'You stayed mostly on one side of the court.',
    weight: 3,
  },
  tired: {
    title: 'Fast to the end',
    protocol: '8 rounds: 30 seconds of fast footwork to all six corners, 30 seconds rest. Add one round every week.',
    why: 'You moved slower at the end than at the start.',
    weight: 3,
  },
  short_rallies: {
    title: 'The first four shots',
    protocol: '20 serves and 20 returns, then play points that stop after the fourth shot.',
    why: 'You lost most of the short rallies.',
    weight: 3,
  },
  long_rallies: {
    title: 'Win the long ones',
    protocol: 'Play points to 5 where a point only counts after eight shots. When under pressure, play high and deep.',
    why: 'You lost most of the long rallies.',
    weight: 3,
  },
  serve_loses: {
    title: 'Serve, then be ready',
    protocol: '30 low serves over a string 10 cm above the net. Then play points to 5 on your serve only.',
    why: 'You lost most of the rallies you served.',
    weight: 3,
  },
  return_loses: {
    title: 'Attack the serve',
    protocol: 'A partner serves 30 times. Step in early and place the return into one of the four corners, never back to the middle.',
    why: 'You lost most of the rallies in which you received.',
    weight: 3,
  },
  point_deficit: {
    title: 'Close out the game',
    protocol: 'Play games that start at 17-17. Count how often you win them.',
    why: 'You lost more rallies than you won.',
    weight: 2,
  },
  avgSpeed: {
    title: 'Quick first step',
    protocol: '10 short sprints from the middle to a corner, started by a partner calling the corner. Small hop just before you go.',
    why: 'Your usual speed on court is going down.',
    weight: 2,
  },
  topSpeed: {
    title: 'Strong lunges',
    protocol: '4 rounds of 6 lunges to the front corners as fast as you can, with a full rest in between.',
    why: 'Your fastest moves are getting slower.',
    weight: 1,
  },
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
