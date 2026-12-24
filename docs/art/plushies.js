export const PLUSHIES = [
  { id: 'henry', name: 'Mr. Henry', kind: 'Highland cow' },
  { id: 'dino', name: 'Mr. Green Dinosaur', kind: 'dinosaur' },
  { id: 'pugly', name: 'Pugly', kind: 'pug' },
  { id: 'brock', name: 'Brock', kind: 'bulldog' },
  { id: 'jasper', name: 'Jasper', kind: 'Chow Chow' },
  { id: 'kenny', name: 'Kenny', kind: 'koala' },
  { id: 'jeffrey', name: 'Jeffrey', kind: 'giraffe' },
  { id: 'peter', name: 'Peter', kind: 'pig' },
];

export const nameOf = (id) => PLUSHIES.find((p) => p.id === id).name;

export const MOODS = ['happy', 'joy', 'oops', 'sleepy', 'think', 'shh'];

const photo = (name) => new URL(`./plush/${name}.webp`, import.meta.url).href;
const tag = (name, width, height) => `<img class="plush" src="${photo(name)}" width="${width}" height="${height}" alt="" decoding="sync" draggable="false">`;

export const plushie = (id, mood = 'happy') => tag(`${id}-${mood}`, 640, 704);
export const plushieHead = (id, mood = 'happy') => tag(`${id}-${mood}-head`, 288, 288);

// Fetches the other moods ahead of time, so a plushie never blinks out while its next face loads.
const ready = new Map();
export function warm(id, moods = MOODS, part = '') {
  for (const mood of moods) {
    const name = `${id}-${mood}${part}`;
    if (ready.has(name)) continue;
    const image = new Image();
    image.src = photo(name);
    ready.set(name, image);
  }
}
