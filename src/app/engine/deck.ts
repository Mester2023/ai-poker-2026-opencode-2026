import type { Card } from '../domain';
import { RANKS, SUITS } from './rules.constants';
import type { Rng } from './rng';
import { MathRandomRng } from './rng';

export function createStandardDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle. Returns a NEW shuffled array (does not mutate input).
 * Uses rng.next() which must return [0, 1).
 */
export function shuffleDeck(cards: readonly Card[], rng: Rng = new MathRandomRng()): Card[] {
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    // Guard against rng returning 1 (out of spec) to keep it unbiased/safe.
    const safeJ = j > i ? i : j < 0 ? 0 : j;
    const temp = deck[i];
    deck[i] = deck[safeJ];
    deck[safeJ] = temp;
  }
  return deck;
}

/** Draws one card from the top of the deck (end of array). Returns [card, remainingDeck]. */
export function drawCard(deck: readonly Card[]): [Card, Card[]] {
  if (deck.length === 0) {
    throw new Error('Cannot draw from an empty deck');
  }
  const remaining = deck.slice(0, -1);
  const card = deck[deck.length - 1];
  return [card, remaining];
}

/** Burns (discards) the top card. Returns remaining deck. */
export function burnCard(deck: readonly Card[]): Card[] {
  if (deck.length === 0) {
    throw new Error('Cannot burn from an empty deck');
  }
  return deck.slice(0, -1);
}

/** Deals `count` cards from the top of the deck in order. Returns [cards, remainingDeck]. */
export function dealCards(deck: readonly Card[], count: number): [Card[], Card[]] {
  if (count < 0) {
    throw new Error('Cannot deal a negative number of cards');
  }
  if (count > deck.length) {
    throw new Error(`Cannot deal ${count} cards from a deck of ${deck.length}`);
  }
  const remainingCount = deck.length - count;
  const dealt = deck.slice(remainingCount).reverse(); // top-first order
  const remaining = deck.slice(0, remainingCount);
  return [dealt, remaining];
}
