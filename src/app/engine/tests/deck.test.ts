import test from 'node:test';
import assert from 'node:assert/strict';
import { createStandardDeck, shuffleDeck, drawCard, burnCard, dealCards } from '../deck';
import { createSequenceRng } from '../rng';

test('createStandardDeck returns 52 unique cards', () => {
  const deck = createStandardDeck();
  assert.equal(deck.length, 52);
  const ids = new Set(deck.map((c) => `${c.rank}${c.suit}`));
  assert.equal(ids.size, 52);
});

test('shuffleDeck is deterministic with the same RNG sequence', () => {
  const deck = createStandardDeck();
  // Fixed sequence; values in [0,1)
  const seq = [0.1, 0.9, 0.2, 0.5, 0.3, 0.8, 0.4, 0.7, 0.6, 0.15];
  const a = shuffleDeck(deck, createSequenceRng(seq));
  const b = shuffleDeck(deck, createSequenceRng(seq));
  assert.deepEqual(a, b);
  // Ensure it actually changed order.
  assert.notDeepEqual(a, deck);
});

test('shuffleDeck does not mutate original deck', () => {
  const deck = createStandardDeck();
  const copy = deck.slice();
  shuffleDeck(deck, createSequenceRng([0.2, 0.4, 0.6]));
  assert.deepEqual(deck, copy);
});

test('drawCard/burnCard/dealCards work from top of deck', () => {
  const deck = [
    { rank: '2', suit: 'hearts' },
    { rank: '3', suit: 'clubs' },
    { rank: '4', suit: 'spades' },
  ] as const;
  const [card, rest] = drawCard(deck);
  assert.deepEqual(card, { rank: '4', suit: 'spades' });
  assert.deepEqual(rest, [
    { rank: '2', suit: 'hearts' },
    { rank: '3', suit: 'clubs' },
  ]);

  const burned = burnCard(deck);
  assert.deepEqual(burned, [
    { rank: '2', suit: 'hearts' },
    { rank: '3', suit: 'clubs' },
  ]);

  const [dealt, remaining] = dealCards(deck, 2);
  assert.deepEqual(dealt, [
    { rank: '4', suit: 'spades' },
    { rank: '3', suit: 'clubs' },
  ]);
  assert.deepEqual(remaining, [{ rank: '2', suit: 'hearts' }]);
});
