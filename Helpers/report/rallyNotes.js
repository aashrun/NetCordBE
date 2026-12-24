// In which kind of rallies a player does better: long or short ones, serving or receiving.
import { wonMore } from './numbers.js';

const count = (rows) => `${rows.filter((r) => r.winner === 'you').length} of ${rows.length}`;

export function rallyNotes({ rallies, v }) {
  const notes = [];
  const add = (key, title, text, work) => notes.push({ key, tone: 'watch', title, text, work });
  const decided = rallies.filter((r) => r.winner);

  if (decided.length >= 12) {
    const middle = decided.map((r) => r.shots).sort((a, b) => a - b)[Math.floor(decided.length / 2)];
    const long = decided.filter((r) => r.shots >= middle);
    const short = decided.filter((r) => r.shots < middle);
    const which = wonMore(long, short);
    if (which) {
      add(which === 'first' ? 'short_rallies' : 'long_rallies', `Better in ${which === 'first' ? 'long' : 'short'} rallies`,
        `${v.You} won ${count(long)} rallies with ${middle} or more shots, and ${count(short)} of the shorter ones.`,
        which === 'first'
          ? 'The first four shots cost points: practise the serve, the return and the shot after it.'
          : 'Long rallies cost points: be patient, play high and deep when under pressure, and wait for a short shot.');
    }
  }

  const serving = decided.filter((r) => r.served === 'you');
  const receiving = decided.filter((r) => r.served === 'them');
  const which = wonMore(serving, receiving);
  if (which) {
    const bad = which === 'first' ? 'return' : 'serve';
    add(`${bad}_loses`, which === 'first' ? 'Better when serving' : 'Better when receiving',
      `${v.You} won ${count(serving)} rallies on ${v.your} own serve, and ${count(receiving)} when ${v.them} served.`,
      bad === 'return'
        ? 'Practise the return: move in early, take the serve high, and place it away from the middle.'
        : 'Practise the serve and the shot after it: low and close to the net, or high to the back line, and then be ready.');
  }
  return notes;
}
