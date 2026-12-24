// One sentence above the report: the score if it is sure, else what else is worth saying first.
import { scoreSentence } from './scoreLine.js';

export function headline({ games, won, lost, scoreKnown, more, rallies, enough, ran, seen, v }) {
  const score = scoreSentence(games, v.You);
  if (score) return score;
  if (!seen) return 'We could not follow the player well enough in this video.';
  if (scoreKnown) return `${v.You} won ${won} of ${won + lost} rallies.`;
  if (more.them) return `${v.You} made ${v.them} run ${more.them}% more.`;
  if (more.you) return `${v.You} ran ${more.you}% more than ${v.them}.`;
  if (rallies && !enough) return `A short clip with ${rallies === 1 ? 'one rally' : `${rallies} rallies`}.`;
  if (rallies) return `${rallies} rallies, and both players ran about the same.`;
  return `${v.You} ran ${ran} metres.`;
}
