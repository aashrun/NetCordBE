// Step 8 of the scorecard: the coach's note is in the database and not in the files of the match.
export function coachResult(match) {
  const insights = match.aiInsights || null;
  const priorities = insights?.coach?.priorities || [];
  const citedPriorities = priorities.filter((item) => /rally\s+\d+/i.test(item)).length;
  const guardedPatterns = (insights?.weaknesses || []).filter(
    (item) => item.metric === 'losing_pattern'
  ).length;

  return {
    step: 8,
    name: 'Coach insights',
    status: insights ? 'pass' : 'fail',
    metrics: {
      source: insights?.source || 'none',
      has_coach: Boolean(insights?.coach),
      weakness_count: insights?.weaknesses?.length || 0,
      rally_count: insights?.rallies?.count || 0,
      rally_citations: citedPriorities,
      guarded_losing_patterns: guardedPatterns,
    },
    notes: insights
      ? 'Insights exist. Human review should confirm every tactical claim is supported by the cited rallies.'
      : 'No insight report has been generated for this match.',
  };
}
