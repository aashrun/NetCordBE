// The coach's note: a language model puts what was measured into a few friendly sentences. It gets facts only, and without a
// key for it (OPENROUTER_API_KEY) the report goes without the note.
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const LONGEST_MS = 60_000; // after that the report goes without it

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

export const coachIsThere = () => Boolean(process.env.OPENROUTER_API_KEY);

export async function fetchCoachNote(report, rallyContext, brainContext) {
  if (!coachIsThere()) return null;

  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(LONGEST_MS),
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
