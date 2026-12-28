// What this device remembers. A private window may refuse, and then it simply forgets.
export const recall = (key) => {
  try {
    return JSON.parse(localStorage.getItem(`plushies.${key}`));
  } catch {
    return null;
  }
};
export const keep = (key, value) => {
  try {
    localStorage.setItem(`plushies.${key}`, JSON.stringify(value));
  } catch { /* forgotten */ }
};
