const COMPANY = 2;
const id = () => crypto.randomUUID();

// Who is here, what they are playing, and what the club's book says about earlier games.
export class Club {
  constructor({ plushies, rng = Math.random }) {
    this.plushies = plushies;
    this.rng = rng;
    this.players = [];
    this.scene = 'lobby';
    this.game = null;
    this.gameId = null;
    this.lineup = [];
    this.rounds = {};
    this.keepsakes = {};
    this.events = [];
    this.counted = false;
    this.opened = 0;
    this.now = null;
  }

  player(playerId) {
    return this.players.find((p) => p.id === playerId) ?? null;
  }

  join({ plushie }) {
    if (!this.plushies.includes(plushie)) return { error: 'unknown' };
    const owner = this.players.find((p) => p.plushie === plushie);
    if (owner && !owner.online) {
      Object.assign(owner, { token: id(), online: true });
      return { player: owner };
    }
    if (owner) return { error: 'taken' };
    const player = { id: id().slice(0, 8), token: id(), plushie, seat: this.players.length, online: true };
    this.players.push(player);
    this.events.push({ type: 'joined', id: player.id });
    if (this.scene === 'lobby' && this.players.length >= COMPANY) this.scene = 'menu';
    return { player };
  }

  reconnect(token) {
    const player = this.players.find((p) => p.token === token) ?? null;
    if (player) player.online = true;
    return player;
  }

  disconnect(playerId) {
    const player = this.player(playerId);
    if (player) player.online = false;
  }

  isPlaying(playerId) {
    return this.scene === 'game' && this.lineup.includes(playerId);
  }

  leave(playerId) {
    if (this.isPlaying(playerId)) this.home();
    this.players = this.players.filter((p) => p.id !== playerId);
    this.players.forEach((p, seat) => { p.seat = seat; });
    if (this.players.length < COMPANY) this.scene = 'lobby';
  }

  close() {
    this.game = null;
    this.gameId = null;
    this.lineup = [];
    this.counted = false;
  }

  home() {
    if (this.scene !== 'game') return;
    this.close();
    this.scene = 'menu';
  }

  open(gameId, Logic) {
    if (this.players.length < COMPANY) return;
    const round = this.rounds[gameId] ?? 0;
    const here = this.players.filter((p) => p.online);
    const playing = here.length < COMPANY ? this.players : here;
    this.close();
    this.gameId = gameId;
    this.lineup = playing.map((p) => p.id);
    this.game = new Logic({ players: [...this.lineup], plushies: playing.map((p) => p.plushie), round, first: round % playing.length, rng: this.rng, keepsake: this.keepsakes[gameId] ?? null });
    this.scene = 'game';
    this.opened++;
  }

  act(playerId, msg) {
    if (!this.game || this.game.over || !this.isPlaying(playerId) || typeof msg?.do !== 'string') return;
    this.game.act(playerId, msg);
    this.settle();
  }

  // Whoever runs the club has gone, so that everything has to wait from the last moment that they were here.
  rest() {
    if (this.game && !this.game.over && this.now) this.game.tick(this.now, []);
  }

  tick(now) {
    this.now = now;
    if (!this.game || this.game.over) return;
    this.game.tick(now, this.lineup.filter((playerId) => this.player(playerId).online));
    this.settle();
  }

  settle() {
    this.events.push(...this.game.events.splice(0));
    if (!this.game.over || this.counted) return;
    this.counted = true;
    this.rounds[this.gameId] = (this.rounds[this.gameId] ?? 0) + 1;
    if (this.game.keepsake) this.keepsakes[this.gameId] = this.game.keepsake;
    this.events.push({ type: 'over', winners: this.game.result.winners });
  }

  drain() {
    return this.events.splice(0);
  }

  publicState() {
    return {
      scene: this.scene,
      players: this.players.map(({ id: playerId, plushie, seat, online }) => ({ id: playerId, plushie, seat, online })),
      gameId: this.gameId,
      lineup: this.lineup,
      opened: this.opened,
      game: this.game?.publicState() ?? null,
      over: this.game?.over ?? false,
      result: this.game?.result ?? null,
      keepsakes: this.keepsakes,
    };
  }

  privateState(playerId) {
    return this.isPlaying(playerId) ? this.game.privateState(playerId) : null;
  }

  save() {
    const { players, scene, gameId, lineup, rounds, keepsakes, counted, opened } = this;
    return { players, scene, gameId, lineup, rounds, keepsakes, counted, opened, game: this.game?.save() ?? null, savedAt: Date.now() };
  }

  // After a long break people pick afresh, but what they have made stays.
  remember({ rounds, keepsakes, opened }) {
    Object.assign(this, { rounds, keepsakes, opened });
  }

  load(saved, Logic) {
    const { players, scene, gameId, lineup, rounds, keepsakes, counted, opened } = saved;
    Object.assign(this, { players: players.map((p) => ({ ...p, online: false })), scene, gameId, lineup, rounds, keepsakes, counted, opened });
    this.game = saved.game ? Logic.load(saved.game, { rng: this.rng }) : null;
  }
}
