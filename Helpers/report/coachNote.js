// The coach's note: a language model puts what the report found into two or three friendly sentences. It gets the numbers of
// the report, what went well and the three things to work on, and is asked to add nothing. No name and no video leaves this
// computer for it. Without a key (OPENROUTER_API_KEY) the report goes without the note.
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const LONGEST_MS = 60_000; // after that the report goes without it

function buildPrompt(report, wentWell) {
  return [
    {
      role: 'system',
      content:
        'You are a badminton coach who sums up a match for somebody who is not used to statistics. Two or three short sentences, 45 words at most: what kind of match it was, what went well, and the first thing to work on. Use short everyday words: no technical terms, no units except metres and seconds, no mention of tracking, data or software. Use only what is supplied; never add advice, tactics, shots or numbers that are not in it. Do not mention the score, it may still be corrected. Return JSON only.',
    },
    {
      role: 'user',
      content: JSON.stringify({
        task: report.self ? 'Write to the player ("you").' : 'Write about the player ("they"), for somebody who will play against them or coach them.',
        numbers: report.facts,
        wentWell,
        toWorkOn: report.steps.map(({ title, say }) => ({ title, say })),
        outputShape: { coachSummary: 'the two or three sentences' },
      }),
    },
  ];
}

export const coachIsThere = () => Boolean(process.env.OPENROUTER_API_KEY);

export async function fetchCoachNote(report, wentWell) {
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
      messages: buildPrompt(report, wentWell),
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
    return { model: data.model || model, coachSummary: content };
  }
}
