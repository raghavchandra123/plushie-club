const BOX_POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11];

// Fresh: a word is eaten, and new letters take its place. Classic: the letters stay, words are secret, and what two have found counts for neither.
export const KINDS = {
  fresh: { name: 'Fresh', says: ['Used letters change', 'First to a word gets it'], seconds: 120, sizes: [5, 6], worth: (length) => ((length - 1) * (length - 2)) / 2 },
  classic: { name: 'Classic', says: ['Letters stay', 'Same word, no points'], seconds: 180, sizes: [4, 5], worth: (length) => BOX_POINTS[Math.min(length, BOX_POINTS.length - 1)] },
};
