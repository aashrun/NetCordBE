// The games of a match as its player sees them, and the sentence that says how it went.
import { forPlayer } from '../reading/told.js';

const SURE = 0.8; // from here on a score is said as a fact

export function gamesOf(match, book) {
  const side = match.playerSide || 'near';
  return (book?.games || []).map((g) => {
    const [you, them] = forPlayer([g.near, g.far], side);
    return { game: g.game, from: forPlayer(g.from, side), you, them, over: g.over, sure: g.sure, won: g.over ? you > them : null };
  });
}

export const isSure = (games) => games.length > 0 && games.every((g) => g.sure >= SURE);

// "You won 21-17, 21-19." or null when the score is not sure enough to be said like that.
export function scoreSentence(games, You) {
  if (!isSure(games)) return null;
  const line = games.map((g) => `${g.you}–${g.them}`).join(', ');
  const over = games.filter((g) => g.over);
  const [won, lost] = [over.filter((g) => g.won).length, over.filter((g) => !g.won).length];
  if (over.length < games.length) return `The score when the video ends: ${line}.`;
  if (won === lost) return `One game each: ${line}.`;
  return `${You} ${won > lost ? 'won' : 'lost'} ${line}.`;
}
