const BOX_POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11];

// Fresh: a word is eaten, and new letters take its place. Classic: the letters stay, words are secret, and what two have found counts for neither.
export const KINDS = {
  fresh: { name: 'Fresh', says: ['Used letters change', 'First to a word gets it'], seconds: 120, size: (players) => (players > 3 ? 6 : 5), worth: (length) => ((length - 1) * (length - 2)) / 2 },
  classic: { name: 'Classic', says: ['Letters stay', 'Same word, no points'], seconds: 180, size: () => 5, worth: (length) => BOX_POINTS[Math.min(length, BOX_POINTS.length - 1)] },
};
