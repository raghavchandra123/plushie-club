const icon = (body) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  home: icon('<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>'),
  undo: icon('<path d="M9 5.5 4.5 10 9 14.5"/><path d="M4.5 10h9.8a5 5 0 0 1 0 10H9.5"/>'),
  again: icon('<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.5 3.5v4.2h-4.2"/>'),
  tick: icon('<path d="m5 12.8 4.6 4.7L19.2 7"/>'),
  cross: icon('<path d="m6.5 6.5 11 11m0-11-11 11"/>'),
  scissors: icon('<circle cx="6.5" cy="6.8" r="2.6"/><circle cx="6.5" cy="17.2" r="2.6"/><path d="M8.8 8.3 19.5 16M8.8 15.7 19.5 8"/>'),
  needle: icon('<path d="M4 20 16.2 7.8"/><path d="M15.6 5.2c1.1-1.1 2.7-1.3 3.5-.5s.6 2.4-.5 3.5l-1 1-3-3Z"/><path d="M17.2 6.8h0"/>'),
  eye: icon('<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>'),
  back: icon('<path d="M20 6.5H9.5L3.5 12l6 5.5H20a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1Z"/><path d="m12 9.8 4.4 4.4m0-4.4L12 14.2"/>'),
  skull: icon('<path d="M12 3.8a7.6 7.6 0 0 0-7.6 7.6c0 2.7 1.3 4.6 3.2 5.8v2.6h8.8v-2.6c1.9-1.2 3.2-3.1 3.2-5.8A7.6 7.6 0 0 0 12 3.8Z"/><circle cx="9" cy="11.6" r="1.5" fill="currentColor"/><circle cx="15" cy="11.6" r="1.5" fill="currentColor"/><path d="M10.6 19.6v-2m2.8 2v-2"/>'),
  bulb: icon('<path d="M9 17.5c0-2-3-3.6-3-7.4a6 6 0 0 1 12 0c0 3.8-3 5.4-3 7.4Z"/><path d="M9.8 20.5h4.4"/>'),
  left: icon('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  right: icon('<path d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  phone: icon('<rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M11 18h2"/>'),
  soundOn: icon('<path d="M4.5 9.5v5h3.3l4.2 3.6V5.9L7.8 9.5Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
  soundOff: icon('<path d="M4.5 9.5v5h3.3l4.2 3.6V5.9L7.8 9.5Z"/><path d="m16 10 4.5 4.5m0-4.5L16 14.5"/>'),
  pause: icon('<path d="M8.5 5.5v13M15.5 5.5v13"/>'),
  play: icon('<path d="M8 5.2v13.6L18.5 12Z" fill="currentColor"/>'),
  full: icon('<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>'),
};
