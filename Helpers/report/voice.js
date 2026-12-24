// "You ran" or "Priya ran": the report talks to the player, or about somebody else.
export function voice(match) {
  if (match.analysisSubject === 'other') {
    const name = match.focusLabel || 'The player';
    const whose = `${name}${/s$/i.test(name) ? "'" : "'s"}`;
    return { self: false, You: name, you: name, Your: whose, your: 'their', them: 'the opponent', Them: 'The opponent', their: "the opponent's" };
  }
  return { self: true, You: 'You', you: 'you', Your: 'Your', your: 'your', them: 'your opponent', Them: 'Your opponent', their: "your opponent's" };
}
