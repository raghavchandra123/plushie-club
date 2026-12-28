import { createAudio } from './audio.js';

const WAKERS = ['pointerdown', 'touchend', 'click', 'keydown'];
const LOOK_MS = 100;
const AHEAD_S = 0.5;

// The music and the sounds of this device. No browser lets a page make any before somebody has touched it.
// A button that turns them on and off is marked data-sound, so that its own tap does not wake them first.
export function createSound({ isOn = true, onChange }) {
  let audio = null;
  let isWanted = isOn;
  let isHushed = false;
  let tuned = ['lounge'];
  let shown = null;
  const isPlaying = () => audio?.ctx.state === 'running';

  function wake() {
    if (!isWanted || isHushed) return;
    if (!audio) {
      audio = createAudio();
      audio.tune(...tuned);
    }
    audio.ctx.resume();
  }
  WAKERS.forEach((type) => document.addEventListener(type, (e) => { if (!e.target.closest?.('[data-sound]')) wake(); }));

  setInterval(() => {
    const playing = isPlaying();
    if (shown !== playing) onChange(shown = playing);
    if (playing) audio.schedule(audio.ctx.currentTime + AHEAD_S);
  }, LOOK_MS);

  return {
    get isPlaying() { return isPlaying(); },
    tune(...what) {
      tuned = what;
      audio?.tune(...tuned);
    },
    play(name, ...args) { if (isPlaying()) audio.sounds[name](...args); },
    toggle() {
      isWanted = !isPlaying();
      if (isWanted) wake();
      else audio.ctx.suspend();
      return isWanted;
    },
    // While nobody looks at the page it is quiet, and then it goes on as before.
    hush(isHidden) {
      isHushed = isHidden;
      if (isHidden) audio?.ctx.suspend();
      else if (audio) wake();
    },
    stop() {
      isWanted = false;
      audio?.ctx.suspend();
    },
  };
}
