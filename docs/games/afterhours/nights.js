// How hard each night is. A night is five rooms, and every pair of numbers runs from its first room to its last.
// speed: of the ghosts, where 1 is as fast as a plushie. brave: seconds of courage from a drink.
export const NIGHTS = [
  { ghosts: [1, 2, 2, 3, 3], speed: [0.5, 0.66], brave: [10, 8] },
  { ghosts: [2, 2, 3, 3, 4], speed: [0.6, 0.76], brave: [9, 7] },
  { ghosts: [2, 3, 3, 4, 4], speed: [0.68, 0.84], brave: [8, 6] },
  { ghosts: [3, 3, 4, 4, 4], speed: [0.76, 0.9], brave: [7, 5] },
  { ghosts: [3, 4, 4, 4, 4], speed: [0.82, 0.95], brave: [6, 4] },
  { ghosts: [4, 4, 4, 4, 4], speed: [0.88, 1], brave: [5, 3] },
];
export const ROOMS = 5;
export const CANDLES = 3;
export const SNACKS = [
  { picture: 'cherries', points: 100 },
  { picture: 'strawberry', points: 300 },
  { picture: 'tangerine', points: 500 },
  { picture: 'red-apple', points: 700 },
  { picture: 'pineapple', points: 1000 },
];

const between = ([from, to], room) => from + ((to - from) * room) / (ROOMS - 1);

export function rulesFor(level, room) {
  const { ghosts, speed, brave } = NIGHTS[level];
  return { ghosts: ghosts[room], speed: between(speed, room), brave: between(brave, room) };
}
