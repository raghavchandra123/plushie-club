import { BACK, DEN, DIRS, DOOR, WIDE, isOpen, wrap } from './maze.js';

// Four members who never went home. Each has a corner to sulk in and its own way of hunting.
export const CORNERS = { colonel: { x: 25, y: 1 }, dowager: { x: 1, y: 1 }, judge: { x: 25, y: 16 }, butler: { x: 1, y: 16 } };
const KINDS = Object.keys(CORNERS);
const SPOTS = [DOOR.x, DEN.x, DEN.x - 1.4, DEN.x + 1.4];
const WAITS = [0, 1.5, 5, 9, 3, 7, 11, 13];
const SHY = 7;
const HAIR = 1e-6;

// The first is already out and about, and the others leave the den one by one. After four they come in twos.
export const newGhosts = (count) => WAITS.slice(0, count).map((wait, i) => ({
  id: i, kind: KINDS[i % KINDS.length], x: SPOTS[i % SPOTS.length], y: i ? DEN.y : DOOR.y, dir: i ? 'up' : 'left', state: i ? 'den' : 'roam', wait, scared: false,
}));

const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (from, toys) => toys.reduce((best, toy) => (apart(from, toy) < apart(from, best) ? toy : best));
const ahead = ({ x, y, dir }, tiles) => {
  const [dx, dy] = DIRS[dir] ?? [0, 0];
  return { x: x + dx * tiles, y: y + dy * tiles };
};

const HUNTS = {
  colonel: (me, { up }) => nearest(me, up),
  // Goes for whoever the colonel is not after, and tries to get there first.
  dowager: (me, { up, colonel }) => ahead(up.find((toy) => toy !== nearest(colonel, up)) ?? up[0], 4),
  // Aims for the far side of a plushie as seen from the colonel, so the two of them close in together.
  judge(me, { up, colonel }) {
    const spot = ahead(nearest(me, up), 2);
    return { x: 2 * spot.x - colonel.x, y: 2 * spot.y - colonel.y };
  },
  butler(me, { up }) {
    const toy = nearest(me, up);
    return apart(me, toy) < SHY ? CORNERS.butler : toy;
  },
};

export function aim(me, { toys, ghosts }) {
  const { x, y } = HUNTS[me.kind](me, { up: toys.filter((toy) => !toy.down && !toy.away), colonel: ghosts[0] });
  return { x, y };
}

export function choices(maze, { x, y, dir }) {
  const open = Object.keys(DIRS).filter((d) => isOpen(maze, x + DIRS[d][0], y + DIRS[d][1]));
  return open.filter((d) => d !== BACK[dir]);
}

// Moves a ghost along the corridors, and asks which way to go each time it reaches the middle of a tile.
// A hair short of the middle counts as there: rounding could otherwise put it on the spot without being asked.
export function walk(ghost, length, choose) {
  for (let left = length; left > 0;) {
    const [dx, dy] = DIRS[ghost.dir];
    const axis = dx ? 'x' : 'y';
    const way = dx + dy;
    const next = way > 0 ? Math.floor(ghost[axis]) + 1 : Math.ceil(ghost[axis]) - 1;
    const gap = Math.abs(next - ghost[axis]);
    if (left < gap - HAIR) {
      ghost[axis] += way * left;
      return;
    }
    left -= gap;
    ghost[axis] = next;
    if (axis === 'x') ghost.x = wrap(ghost.x);
    const dir = choose(ghost);
    if (!dir) return;
    ghost.dir = dir;
  }
}

export const inCurtains = ({ curtains }, { x, y }) => curtains.includes(y) && (x < 2 || x > WIDE - 3);
