// The font has no proper maths signs, so these are drawn to match its thick strokes.
const sign = (d) => `<svg class="ss-sum-sign" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export const SIGNS = {
  times: sign('m5.5 5.5 13 13m0-13-13 13'),
  equals: sign('M4 8.4h16M4 15.8h16'),
  about: sign('M3.5 9.4c2.8-3.4 5.7-3.2 8.5-1s5.7 2.4 8.5-1m-17 8c2.8-3.4 5.7-3.2 8.5-1s5.7 2.4 8.5-1'),
  plus: sign('M12 4v16M4 12h16'),
  minus: sign('M4 12h16'),
};
