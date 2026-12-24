// What stands out in how a player moved and where they stood. Every comparison has to be clearly
// larger than the measuring error of this very camera; if it is not, nothing is said about it.
import { realChange } from './numbers.js';

// Share of the rally time (%) professional singles players spend at the back, measured
// with the same pipeline (six players, three matches). Inside is simply a style; only
// clearly outside is worth a word. The net is left out: they are there for 1 to 5% of
// the time, too little to tell players apart. side: left against right.
export const PRO = { back: [17, 38], clearly: 6, side: 30 };

const little = (p) => (p < 1 ? 'hardly any' : `only ${p}%`);

// more: { you, them } by how many % one of the two clearly ran more; zones: where the player usually stood, or null
export function movementNotes({ more, zones, rallies, v }) {
  const notes = [];
  const add = (key, tone, title, text, work = null) => notes.push({ key, tone, title, text, work });

  if (more.you) {
    add('ran_more', 'watch', `${v.You} had to run more`,
      `${v.You} ran ${more.you}% more than ${v.them}. That usually means the other player decided where the rally went.`,
      'Aim for the corners furthest away from the opponent, and step back to the middle after every shot.');
  } else if (more.them) {
    add('ran_less', 'good', v.self ? 'You made them run' : `${v.You} made the opponent run`,
      `${v.Them} ran ${more.them}% more than ${v.you}. That usually means ${v.you} decided where the rally went.`);
  }

  if (zones && zones.back < PRO.back[0] - PRO.clearly) {
    add('rear_court', 'watch', 'Hardly any time at the back',
      `${v.You} spent ${little(zones.back)} of the rally time in the back part of the court. Top players: ${PRO.back[0]} to ${PRO.back[1]}%.`,
      'Move behind the shuttle early on high shots, so it is in front of you when you hit it.');
  } else if (zones && zones.back > PRO.back[1] + PRO.clearly) {
    add('pushed_back', 'watch', 'Pushed to the back',
      `${v.You} spent ${zones.back}% of the rally time in the back part of the court. Top players: ${PRO.back[0]} to ${PRO.back[1]}%.`,
      'After a shot from the back, step forward to the middle right away.');
  }
  if (zones && Math.abs(zones.left - zones.right) > PRO.side) {
    const side = zones.left > zones.right ? 'left' : 'right';
    add('side_bias', 'watch', `Mostly on the ${side} side`,
      `${v.You} spent ${Math.max(zones.left, zones.right)}% of the rally time on ${v.your} ${side} side, so the other side is open more often.`,
      'Come back to the centre line after every shot, not to where the last shot was played.');
  }

  const timed = rallies.filter((r) => r.youRanM != null && r.seconds >= 2);
  if (timed.length >= 15) {
    const third = Math.floor(timed.length / 3);
    const pace = (rows) => rows.map((r) => r.youRanM / r.seconds);
    const change = realChange(pace(timed.slice(0, third)), pace(timed.slice(-third)), 0.1);
    if (change != null && change < 0) {
      add('tired', 'watch', 'Slower at the end',
        `In the last third of the rallies ${v.you} moved ${Math.round(-change * 100)}% slower than in the first third.`,
        'Train short, fast bursts with short breaks, so the end of a match feels like the start.');
    } else if (change != null) {
      add('fresh', 'good', 'Still fast at the end',
        `In the last third of the rallies ${v.you} moved ${Math.round(change * 100)}% faster than in the first third.`);
    }
  }
  return notes;
}
