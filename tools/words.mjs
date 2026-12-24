// Builds the word list for Patchwork out of the SCOWL lists: docs/games/patchwork/words.js
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { COMMON, EVERYDAY, pack, RARE } from '../docs/games/patchwork/lexicon.js';

const lists = createRequire(import.meta.url)('wordlist-english');
const out = path.join(import.meta.dirname, '../docs/games/patchwork/words.js');

const TIERS = { [RARE]: [40, 50, 55, 60, 70], [COMMON]: [35], [EVERYDAY]: [10, 20] };

// Never spelled out on a quilt, not even by accident, so nothing that contains one can be hinted at either.
const RUDE = `
  anal anus arse arsehole ass bastard bitch blowjob bollock boner boob bugger chink clit cock coon crap cum cunt dago
  darkie dick dildo dyke fag faggot fanny fuck gook gringo homo hooker horny incest jap jerkoff jizz kike knobhead kraut
  lesbo minge molest nazi negro nigga nigger nonce orgasm orgy paedo paki penis pimp piss poof porn prick pube pussy
  rape rapist rectum retard scrotum semen sex shag shit slut smut sodom spastic spic spunk testes
  tit tosser tranny turd twat vagina wank whore wog wop
`.trim().split(/\s+/).sort();

const levels = new Map();
for (const level of [RARE, COMMON, EVERYDAY]) {
  const american = TIERS[level].flatMap((tier) => lists[`english/american/${tier}`]);
  const words = TIERS[level].flatMap((tier) => [...lists[`english/${tier}`], ...lists[`english/british/${tier}`]]);
  for (const word of american) if (!levels.has(word)) levels.set(word, RARE);
  for (const word of words) levels.set(word, RUDE.some((rude) => word.includes(rude)) ? RARE : level);
}
const entries = [...levels].filter(([word]) => /^[a-z]{3,12}$/.test(word)).sort(([a], [b]) => (a < b ? -1 : 1));

fs.writeFileSync(out, `// Made by tools/words.mjs. See lexicon.js for how to read it.
export const WORDS = '${pack(entries)}';
export const RUDE = '${pack(RUDE.map((word) => [word, RARE]))}';
`);
const count = (level) => entries.filter(([, l]) => l === level).length;
console.log(`${entries.length} words: ${count(EVERYDAY)} everyday, ${count(COMMON)} common, ${count(RARE)} rare. ${fs.statSync(out).size} bytes`);
