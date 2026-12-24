const icon = (body) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  home: icon('<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>'),
  again: icon('<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.5 3.5v4.2h-4.2"/>'),
  tick: icon('<path d="m5 12.8 4.6 4.7L19.2 7"/>'),
  cross: icon('<path d="m6.5 6.5 11 11m0-11-11 11"/>'),
  scissors: icon('<circle cx="6.5" cy="6.8" r="2.6"/><circle cx="6.5" cy="17.2" r="2.6"/><path d="M8.8 8.3 19.5 16M8.8 15.7 19.5 8"/>'),
  lamp: icon('<path d="M9.2 16.2c0-1.8-2.7-3-2.7-6.4a5.5 5.5 0 0 1 11 0c0 3.4-2.7 4.6-2.7 6.4Z"/><path d="M9.8 19.6h4.4"/>'),
  stop: icon('<path d="M7.5 12.5V7.2a1.4 1.4 0 0 1 2.8 0v4M10.3 11V5.4a1.4 1.4 0 0 1 2.8 0V11m0 0V6.4a1.4 1.4 0 0 1 2.8 0v5.2m0 0V9a1.4 1.4 0 0 1 2.8 0v5.2a6 6 0 0 1-6 6c-3 0-4.3-1.3-5.6-3.7l-1.9-3.4c-.8-1.5 1.2-2.6 2.2-1.3l1.3 1.7"/>'),
  speech: icon('<path d="M4 6.8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7.4a2 2 0 0 1-2 2h-6.5L7.3 20v-3.8H6a2 2 0 0 1-2-2Z"/>'),
  phone: icon('<rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M11 18h2"/>'),
  soundOn: icon('<path d="M4.5 9.5v5h3.3l4.2 3.6V5.9L7.8 9.5Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
  soundOff: icon('<path d="M4.5 9.5v5h3.3l4.2 3.6V5.9L7.8 9.5Z"/><path d="m16 10 4.5 4.5m0-4.5L16 14.5"/>'),
  full: icon('<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>'),
};
