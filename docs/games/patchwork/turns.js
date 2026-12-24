// Everybody in the order in which they come, from whoever's turn it is, without those who are skipped for now.
export function inTurn(players, { turn, skipped }) {
  const first = players.findIndex((p) => p.id === turn);
  return [...players.slice(first), ...players.slice(0, first)].filter((p) => !skipped.includes(p.id));
}
