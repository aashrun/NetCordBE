// The mistakes that come back again and again, as notes for the report, each with something to practise.

const INTO = { net: 'into the net', long: 'too long', wide: 'wide', short: 'too short' };
const MANY = { smash: 'smashes', 'push or drive': 'flat shots' };

// what to practise, by the family of the stroke (NetCordML/rally/strokes.py) and the kind of mistake
const LONG_HIGH = 'count on the draught in the hall and aim half a metre inside the baseline.';
const WIDE_HIGH = 'aim for the corner of the singles court, not for the outer line.';
const PRACTISE = {
  block: { net: 'Defence against smashes: racket out in front of the body, loose grip, and push the shuttle up over the tape instead of only holding the racket still.' },
  'net shot': { net: 'Net shots: get there earlier and take the shuttle near the tape. The later you take it, the higher it has to go.' },
  smash: {
    net: 'Smashes: hit the shuttle further in front of you, and from a jump or a high arm. When it is behind you, play a clear or a drop.',
    long: 'Smashes: hit the shuttle further in front of you, so it goes down and not out.',
    wide: 'Smashes: aim half a metre inside the side line. The opponent has hardly more time for it.',
  },
  drop: { net: 'Drops: aim a little higher over the tape, and use the same swing as for a clear.' },
  clear: { long: `Clears: ${LONG_HIGH}`, wide: `Clears: ${WIDE_HIGH}` },
  lift: { long: `Lifts: ${LONG_HIGH}`, wide: `Lifts: ${WIDE_HIGH}`, net: 'Lifts: get lower with the legs and swing up from under the shuttle.' },
  'push or drive': { net: 'Flat shots: hold the racket up in front of the chest, and keep the swing short.', long: 'Flat shots: swing shorter; the shuttle has to drop before the baseline.' },
  serve: { net: 'Serve: thirty low serves in a row before every training, over a string a hand above the tape.', short: 'Serve: thirty low serves in a row before every training, onto a towel right behind the service line.' },
};

export const practise = (stroke, kind) => PRACTISE[stroke]?.[kind] || null;

const ENOUGH = 3; // so many of one sort before it is worth a note

export function mistakeNotes(book, side, voice) {
  const mine = (book?.points || []).filter((p) => p.point && p.ending.mistake === side && p.ending.family);
  const sorts = new Map();
  for (const p of mine) {
    const key = `${p.ending.family}|${p.ending.kind}`;
    sorts.set(key, [...(sorts.get(key) || []), p]);
  }
  return [...sorts.entries()]
    .filter(([, points]) => points.length >= ENOUGH)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 2)
    .map(([key, points]) => {
      const [stroke, kind] = key.split('|');
      const under = points.filter((p) => p.ending.under).length;
      const pressed = under >= 0.6 * points.length ? ` Mostly under pressure (${under} of ${points.length}).` : under === 0 ? ' None of them was forced.' : '';
      return {
        key: `mistakes_${stroke.replace(/\W+/g, '_')}_${kind}`,
        tone: 'watch',
        title: `${stroke[0].toUpperCase()}${stroke.slice(1)} ${INTO[kind]}`,
        goal: `Fewer ${MANY[stroke] || `${stroke}s`} ${INTO[kind]}`, // as something to work on
        text: `${points.length} of ${voice.self ? 'your' : `${voice.You}'s`} ${mine.length} mistakes were a ${stroke} ${INTO[kind]}.${pressed}`,
        work: practise(stroke, kind),
      };
    });
}
