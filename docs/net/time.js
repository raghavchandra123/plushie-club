const KEPT = 10;

// The TV's clock as seen from a phone. Every message from the TV says when it left, and was on its way for a while,
// so of the last few the one that was quickest tells the time best.
export function createTime() {
  const offsets = [];
  return {
    hear(theirs) {
      offsets.push(theirs - Date.now());
      if (offsets.length > KEPT) offsets.shift();
    },
    now: () => Date.now() + (offsets.length ? Math.max(...offsets) : 0),
  };
}
