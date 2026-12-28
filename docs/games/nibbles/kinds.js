// 1 for three letters, then 3, 6, 10, 15, 21: every letter more is worth more than the last.
export const worth = (length) => ((length - 1) * (length - 2)) / 2;

// Fresh: a word is eaten, and new letters take its place. Classic: the letters stay, words are secret, and what two have found counts for neither.
export const KINDS = {
  fresh: { name: 'Fresh', says: ['Used letters change', 'First to a word gets it'], seconds: 120, size: (players) => (players > 3 ? 6 : 5) },
  classic: { name: 'Classic', says: ['Letters stay', 'Same word, no points'], seconds: 180, size: () => 5 },
};
