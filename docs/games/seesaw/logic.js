import { cues } from './cues.js';
import { makeQuestions } from './questions.js';
import { THINGS } from './things.js';
import { closeness, sayWeight } from './weights.js';

const MOST = 1000;
const FULL_JAR = 17;
const KEPT = ['players', 'round', 'questions', 'at', 'phase', 'answers', 'points', 'toldAt', 'over', 'stars'];

export class Game {
  constructor({ players, round, rng, things = THINGS }) {
    Object.assign(this, {
      players, round, questions: makeQuestions({ things, round, rng }),
      at: 0, phase: 'ask', answers: [null, null], points: 0, toldAt: null,
      events: [], over: false, stars: 0, keepsake: null,
    });
  }

  get question() { return this.questions[this.at]; }

  act(playerId, msg) {
    const seat = this.players.indexOf(playerId);
    if (seat < 0 || this.over || msg.at !== this.at) return;
    if (msg.do === 'answer' && this.phase === 'ask') this.answer(seat, msg.value);
    else if (msg.do === 'next' && this.phase === 'told') this.next();
  }

  answer(seat, value) {
    const [least, most] = this.question.ask === 'which' ? [0, 1] : [1, MOST];
    if (value !== null && !(Number.isInteger(value) && value >= least && value <= most)) return;
    if (value !== null && this.answers[seat] === null) this.events.push({ type: 'locked', by: this.players[seat] });
    this.answers[seat] = value;
    if (this.answers.includes(null)) return;
    this.phase = 'tip';
    this.toldAt = null;
    this.events.push({ type: 'tip' });
  }

  tick(now) {
    if (this.phase !== 'tip') return;
    this.toldAt ??= now + cues(this.question.ask, this.average()).told * 1000;
    if (now < this.toldAt) return;
    this.phase = 'told';
    this.events.push({ type: 'told' });
  }

  next() {
    this.points += this.truth().gained;
    this.answers = [null, null];
    if (this.at < this.questions.length - 1) {
      this.at++;
      this.phase = 'ask';
      return;
    }
    this.phase = 'over';
    this.over = true;
    this.stars = this.points >= FULL_JAR * 0.75 ? 3 : this.points >= FULL_JAR * 0.45 ? 2 : 1;
  }

  average() {
    return Math.max(1, Math.round((this.answers[0] + this.answers[1]) / 2));
  }

  truth() {
    const { ask, big, count, things } = this.question;
    const { answers } = this;
    const told = { answers, big, weights: things.map((t) => sayWeight(t.kg)) };
    if (ask === 'which') {
      const right = answers.map((side) => side === big);
      return { ...told, right, gained: right.filter(Boolean).length };
    }
    const average = this.average();
    return { ...told, right: answers.map((n) => closeness(n, count) >= 2), average, count, gained: closeness(average, count) };
  }

  publicState() {
    const { at, phase, points, answers } = this;
    const { ask, big, things } = this.question;
    return {
      at,
      of: this.questions.length,
      phase,
      ask,
      things: things.map(({ name, many, picture }) => ({ name, many, picture })),
      ...(ask === 'many' && { pile: 1 - big }),
      locked: answers.map((a) => a !== null),
      points,
      truth: phase === 'tip' || phase === 'told' ? this.truth() : null,
    };
  }

  privateState(playerId) {
    return { at: this.at, answer: this.answers[this.players.indexOf(playerId)] ?? null };
  }

  save() {
    return Object.fromEntries(KEPT.map((key) => [key, this[key]]));
  }

  static load(saved) {
    return Object.assign(Object.create(Game.prototype), saved, { events: [], keepsake: null });
  }
}
