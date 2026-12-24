export class Game {
  constructor({ players, round, first }) {
    Object.assign(this, { players, round, first, events: [], over: false, stars: 0, keepsake: null });
  }
  act() {}
  tick() {}
  publicState() { return {}; }
  privateState() { return {}; }
  save() { const { players, round, first } = this; return { players, round, first }; }
  static load(saved, { rng }) { return new Game({ ...saved, rng }); }
}
