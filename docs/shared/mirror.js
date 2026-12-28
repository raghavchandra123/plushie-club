const LONGEST_MS = 200;

// A game that never stands still, on a phone that is not the host. The same rules run here too, and every glimpse of the
// host's game sets them right. So everybody sees everything at the same moment, and nobody waits for their own thumb.
// The game has to know glimpse(), take(glimpse, at) and heard(playerId), and what players do in it carries its time as n.
export function createMirror(game, { me, here, now }) {
  let isSet = false;
  let sent = [];
  let undone = [];

  function run(until) {
    while (game.clock < until) game.tick(Math.min(until, game.clock + LONGEST_MS), here());
    game.events.length = 0;
  }

  return {
    hear({ at, glimpse }) {
      game.take(glimpse, at);
      isSet = true;
      const heard = game.heard(me);
      sent = sent.filter(({ n }) => n > heard);
      undone = [...sent];
    },
    act(msg) {
      if (!Number.isFinite(msg.n)) return;
      sent.push(msg);
      undone.push(msg);
    },
    live() {
      if (!isSet) return null;
      for (const msg of undone.splice(0)) {
        run(msg.n);
        game.act(me, msg);
      }
      run(now());
      return game;
    },
  };
}
