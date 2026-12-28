import { newGhosts } from './ghosts.js';
import { DIRS, packMaze, platesOf, unpackMaze } from './maze.js';

// The whole game in a few hundred characters, because it goes to every phone many times a second.
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BITS = 6;
const COUNTS = ['level', 'room', 'helping', 'candles', 'chain', 'mood'];
const TIMES = ['timer', 'hold', 'brave', 'calm', 'moodLeft', 'snack'];
const PHASES = ['ready', 'play', 'lost', 'cleared'];
const STATES = ['den', 'out', 'roam', 'eyes', 'in'];
const WAYS = ['', ...Object.keys(DIRS)];

// Nothing is rounded onto the middle of a tile, because whoever is there has already chosen its way.
function brief(x) {
  const rounded = Math.round(x * 1e4) / 1e4;
  return Number.isInteger(rounded) ? x : rounded;
}
const bit = (isTrue) => (isTrue ? 1 : 0);
const wayOf = (dir) => WAYS.indexOf(dir ?? '');

// One bit for each tile that had something on it when the plates were full.
function packFood({ maze, food }) {
  const spots = platesOf(maze).flatMap((what, at) => (what ? [at] : []));
  let code = '';
  for (let i = 0; i < spots.length; i += BITS) code += DIGITS[spots.slice(i, i + BITS).reduce((sum, at, k) => sum + (bit(food[at]) << k), 0)];
  return code;
}
function unpackFood(code, maze) {
  let i = 0;
  return platesOf(maze).map((what) => {
    if (!what) return 0;
    const isThere = (DIGITS.indexOf(code[Math.floor(i / BITS)]) >> (i % BITS)) & 1;
    i++;
    return isThere ? what : 0;
  });
}

export function pack(state, clock) {
  return {
    maze: packMaze(state.maze),
    food: packFood(state),
    now: [PHASES.indexOf(state.phase), bit(state.paused), bit(state.alone), ...COUNTS.map((name) => state[name]), ...TIMES.map((name) => brief(state[name]))],
    toys: state.toys.map(({ x, y, dir, want, down, away, safe, points, heard }) => [brief(x), brief(y), wayOf(dir), wayOf(want), bit(down), bit(away), brief(safe), points, heard && Math.round(clock) - heard]),
    ghosts: state.ghosts.map(({ x, y, dir, state: is, wait, scared }) => [brief(x), brief(y), wayOf(dir), STATES.indexOf(is), brief(wait), bit(scared)]),
  };
}

// The state that a glimpse stands for. What has not changed since the last one stays the same thing, so that nobody draws it again.
export function unpack({ maze: code, food: left, now, toys, ghosts }, clock, last) {
  const isSameRoom = code === packMaze(last.maze);
  const maze = isSameRoom ? last.maze : unpackMaze(code, toys.length);
  const [phase, paused, alone, ...numbers] = now;
  const named = Object.fromEntries([...COUNTS, ...TIMES].map((name, i) => [name, numbers[i]]));
  const plates = unpackFood(left, maze);
  const food = isSameRoom && named.helping === last.helping ? Object.assign(last.food, plates) : plates;
  return {
    ...named,
    maze,
    food,
    left: food.filter(Boolean).length,
    served: platesOf(maze).filter(Boolean).length,
    bonus: 0,
    phase: PHASES[phase],
    paused: Boolean(paused),
    alone: Boolean(alone),
    toys: toys.map(([x, y, dir, want, down, away, safe, points, ago]) => ({
      points, heard: ago && Math.round(clock) - ago, away: Boolean(away), x, y, dir: WAYS[dir] || null, want: WAYS[want] || null, down: Boolean(down), safe,
    })),
    ghosts: newGhosts(ghosts.length).map((ghost, i) => {
      const [x, y, dir, is, wait, scared] = ghosts[i];
      return { ...ghost, x, y, dir: WAYS[dir], state: STATES[is], wait, scared: Boolean(scared) };
    }),
  };
}
