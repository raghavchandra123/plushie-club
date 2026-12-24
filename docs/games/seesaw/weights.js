// The game goes by the weight on the tag, two figures of it, so anyone adding up gets the answer the beam gives.
// The nudge makes halves round up, whatever the computer makes of numbers like 1.45.
export const onTag = (kg) => Number((kg * (1 + 1e-9)).toPrecision(2));

// Every weight in a round is written in the same unit, so that they add up in the head.
export const unitFor = (limit) => (limit < 2 ? 'g' : 'kg');
export const say = (kg, unit) => `${Number((unit === 'g' ? kg * 1000 : kg).toFixed(4)).toLocaleString('en-GB')} ${unit}`;
