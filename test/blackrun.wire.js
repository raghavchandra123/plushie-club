import { Game } from '../docs/games/blackrun/logic.js';
import { createRider } from '../docs/games/blackrun/riders.js';
import { createMirror } from '../docs/shared/mirror.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { Bot, PEOPLE } from './blackrun.bots.js';

const PLUSHIES = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const FRAME = 1000 / 60;

// A club without a TV: the first phone runs the game, and whatever goes to another phone or comes from there takes a while.
export function wire(people, { delay, seed = 1, often = 100 }) {
  const players = people.map((_, i) => `p${i}`);
  const make = (salt) => new Game({ players, plushies: PLUSHIES.slice(0, people.length), rng: mulberry32(seed + salt), keepsake: null });
  const host = make(0);
  const table = { now: 1_000_000, here: players, host, events: [], longest: 0 };
  const clock = () => Math.floor(table.now);
  const post = [];
  const later = (does) => post.push({ at: table.now + delay, does });
  host.tick(clock(), players);

  // The first phone draws the game itself, and every other one its mirror.
  table.phones = players.map((id, seat) => {
    const phone = { seat, here: players, heard: [], game: seat ? make(seat * 100) : host, hill: null, riders: players.map((_, i) => createRider({ seat: i }, {}, {})) };
    phone.mirror = seat ? createMirror(phone.game, { me: id, now: clock, here: () => phone.here }) : null;
    phone.live = () => (seat ? phone.mirror.live() : host);
    phone.bot = new Bot(phone.game, seat, PEOPLE[people[seat]], mulberry32(seed * 31 + seat));
    return phone;
  });
  const guests = table.phones.slice(1);

  function thumb(seat, x, tuck) {
    const msg = { do: 'ride', x: Math.max(-1, Math.min(1, x)), tuck, n: clock() };
    if (!seat) return host.act(players[seat], msg);
    table.phones[seat].mirror.act(msg);
    later(() => host.act(players[seat], msg));
  }

  let lookedAt = 0;
  function frame() {
    table.now += FRAME;
    post.sort((a, b) => a.at - b.at);
    while (post[0]?.at <= table.now) post.shift().does();
    host.tick(clock(), table.here);
    const events = host.events.splice(0);
    const [glimpse, at, here] = [table.now - lookedAt >= often && !host.over ? JSON.stringify(host.glimpse()) : null, host.clock, table.here];
    table.events.push(...events);
    if (glimpse) [lookedAt, table.longest] = [table.now, Math.max(table.longest, glimpse.length)];
    for (const phone of guests) later(() => {
      phone.here = here;
      phone.heard.push(...events);
      if (glimpse) phone.mirror.hear({ at, glimpse: JSON.parse(glimpse) });
    });
    for (const phone of table.phones) {
      const game = phone.live();
      if (!game) continue;
      if (phone.hill !== game.hill) phone.riders.forEach((rider) => rider.restart());
      phone.hill = game.hill;
      const { phase, sleds, alone } = game.state;
      phone.riders.forEach((rider, seat) => rider.move(sleds[seat], phase === 'gate' || alone ? 0 : Math.min(0.02, game.spare), FRAME / 1000, game.hill.things));
      phone.bot.step(FRAME / 1000, table.now / 1000, thumb);
    }
  }

  table.go = (seconds, each = () => {}) => {
    for (let left = Math.round(seconds * 60); left > 0 && !host.over; left--) {
      frame();
      each(table);
    }
    return table;
  };
  return table;
}
