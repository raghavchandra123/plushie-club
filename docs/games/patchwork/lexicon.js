export const RARE = 0;
export const COMMON = 1;
export const EVERYDAY = 2;

// Words are stored in order, and each begins with one mark that says two things:
// how many letters it shares with the word before (0 to 11), and how familiar it is (0 to 2).
const MARKS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SPAN = 12;
const A = 97;

export function pack(entries) {
  let last = '';
  return entries.map(([word, level]) => {
    let shared = 0;
    while (word[shared] === last[shared]) shared++;
    last = word;
    return MARKS[level * SPAN + shared] + word.slice(shared);
  }).join('');
}

// A tree of letters. A node is a number, and 0 is the root, so it also stands for "no such node".
export class Lexicon {
  constructor(packed) {
    this.letter = new Uint8Array(packed.length + 1);
    this.child = new Int32Array(packed.length + 1);
    this.next = new Int32Array(packed.length + 1);
    this.levels = new Int8Array(packed.length + 1).fill(-1);
    this.reach = new Int8Array(packed.length + 1).fill(-1);
    this.plant(packed);
  }

  plant(packed) {
    const trunk = [0];
    const youngest = new Int32Array(packed.length + 1);
    let size = 0;
    let depth = 0;
    let level = 0;
    const finish = () => {
      if (!size) return;
      this.levels[trunk[depth]] = level;
      for (let d = 0; d <= depth; d++) this.reach[trunk[d]] = Math.max(this.reach[trunk[d]], level);
    };
    for (let i = 0; i < packed.length; i++) {
      const code = packed.charCodeAt(i);
      if (code < A) {
        finish();
        const mark = MARKS.indexOf(packed[i]);
        level = Math.floor(mark / SPAN);
        depth = mark % SPAN;
        continue;
      }
      const node = ++size;
      const parent = trunk[depth];
      this.letter[node] = code - A;
      if (youngest[parent]) this.next[youngest[parent]] = node;
      else this.child[parent] = node;
      youngest[parent] = node;
      trunk[++depth] = node;
    }
    finish();
  }

  // Follows letters (numbers, 0 for a) down from a node.
  follow(node, letters) {
    let at = node;
    for (const letter of letters) {
      at = this.child[at];
      while (at && this.letter[at] !== letter) at = this.next[at];
      if (!at) return 0;
    }
    return at;
  }

  // How familiar a word is, or -1 when it is not a word.
  level(word) {
    const node = this.follow(0, [...word].map((c) => c.charCodeAt(0) - A));
    return node ? this.levels[node] : -1;
  }

  // Every word at least this familiar.
  list(level, node = 0, start = '', out = []) {
    for (let at = this.child[node]; at; at = this.next[at]) {
      if (this.reach[at] < level) continue;
      const word = start + String.fromCharCode(this.letter[at] + A);
      if (this.levels[at] >= level) out.push(word);
      this.list(level, at, word, out);
    }
    return out;
  }
}
