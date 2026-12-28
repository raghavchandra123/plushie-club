const SOUNDS = { clue: ['chip'], right: ['yes'], miss: ['no'], trap: ['trap'], stop: ['card'], turn: ['card'], last: ['thump'] };

// What a moment of the game sounds like.
export const soundOf = ({ type, i }) => (type === 'lift' ? ['pluck', 4 + (i % 5)] : SOUNDS[type]);
