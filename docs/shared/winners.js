import { nameOf } from '../art/plushies.js';

const NUMBERS = ['', '', '', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

// "Peter wins", "Peter and Kenny win" or "Three winners".
export function winTitle(plushies) {
  const [first, second, third] = plushies.map(nameOf);
  return third ? `${NUMBERS[plushies.length]} winners` : second ? `${first} and ${second} win` : `${first} wins`;
}
