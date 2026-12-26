// Step 8 of the scorecard: what was found is in the database and not in the files of the match.
export function coachResult(match) {
  const insights = match.aiInsights || null;
  const guardedPatterns = (insights?.weaknesses || []).filter(
    (item) => item.metric === 'losing_pattern'
  ).length;

  return {
    step: 8,
    name: 'Coach insights',
    status: insights ? 'pass' : 'fail',
    metrics: {
      source: insights?.source || 'none',
      weakness_count: insights?.weaknesses?.length || 0,
      rally_count: insights?.rallies?.count || 0,
      guarded_losing_patterns: guardedPatterns,
    },
    notes: insights
      ? 'Insights exist. Read them next to the report: they may only say what the report says.'
      : 'No insight report has been generated for this match.',
  };
}
