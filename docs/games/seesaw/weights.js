// The nudge makes halves round up, whatever the computer makes of numbers like 1.45.
const twoFigures = (x) => Number((x * (1 + 1e-9)).toPrecision(2));

export function sayWeight(kg) {
  const shown = twoFigures(kg);
  if (shown === 1000) return '1 tonne';
  if (shown > 1000) return `${twoFigures(shown / 1000)} tonnes`;
  if (shown >= 1) return `${shown} kg`;
  return shown >= 0.00001 ? `${twoFigures(shown * 1000)} g` : `${twoFigures(shown * 1e6)} mg`;
}

// Uses the rounded weights that people see, so anyone checking the sum gets the same answer.
export function howMany(bigKg, smallKg) {
  const count = twoFigures(bigKg) / twoFigures(smallKg);
  return count > 20 ? twoFigures(count) : Math.round(count);
}

// 3 within 1.25 times either way, 2 within 1.6, 1 within 2.5, otherwise 0. Whole numbers keep the edges exact.
export function closeness(guess, truth) {
  const more = Math.max(guess, truth);
  const less = Math.min(guess, truth);
  if (more * 4 <= less * 5) return 3;
  if (more * 5 <= less * 8) return 2;
  return more * 2 <= less * 5 ? 1 : 0;
}
