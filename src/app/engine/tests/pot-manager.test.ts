import test from 'node:test';
import assert from 'node:assert/strict';
import type { Player } from '../../domain';
import { buildPots, awardUncontestedPot, awardPotsAtShowdown } from '../pot-manager';
import { evaluateBestHand } from '../hand-evaluator';
import type { Card, Rank, Suit } from '../../domain';

function p(overrides: Partial<Player> & Pick<Player, 'id' | 'name' | 'seat'>): Player {
  return {
    kind: 'human',
    stack: 0,
    betThisRound: 0,
    committed: 0,
    folded: false,
    allIn: false,
    holeCards: [],
    ...overrides,
  };
}

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

test('builds main + side pot for the rules example (A 50 all-in, B/C to 200)', () => {
  const players = [
    p({ id: 'A', name: 'A', seat: 0, committed: 50, allIn: true, stack: 0 }),
    p({ id: 'B', name: 'B', seat: 1, committed: 200, allIn: false, stack: 800 }),
    p({ id: 'C', name: 'C', seat: 2, committed: 200, allIn: false, stack: 800 }),
  ];
  const pots = buildPots(players);
  assert.deepEqual(pots, [
    { amount: 150, eligiblePlayerIds: ['A', 'B', 'C'], kind: 'main' },
    { amount: 300, eligiblePlayerIds: ['B', 'C'], kind: 'side' },
  ]);
});

test('builds multiple side pots for multiple all-ins', () => {
  const players = [
    p({ id: 'A', name: 'A', seat: 0, committed: 50, allIn: true }),
    p({ id: 'B', name: 'B', seat: 1, committed: 100, allIn: true }),
    p({ id: 'C', name: 'C', seat: 2, committed: 200, allIn: false }),
  ];
  const pots = buildPots(players);
  assert.deepEqual(pots, [
    { amount: 150, eligiblePlayerIds: ['A', 'B', 'C'], kind: 'main' },
    { amount: 100, eligiblePlayerIds: ['B', 'C'], kind: 'side' },
    { amount: 100, eligiblePlayerIds: ['C'], kind: 'side' },
  ]);
});

test('awards uncontested pot to last remaining player', () => {
  const players = [
    p({ id: 'A', name: 'A', seat: 0, committed: 50, folded: true, stack: 950 }),
    p({ id: 'B', name: 'B', seat: 1, committed: 50, folded: false, stack: 950 }),
  ];
  const result = awardUncontestedPot(players);
  assert.equal(result.total, 100);
  assert.equal(result.awards.length, 1);
  assert.equal(result.awards[0].playerId, 'B');
  assert.equal(result.awards[0].amount, 100);
  const winner = result.players.find((x) => x.id === 'B')!;
  assert.equal(winner.stack, 1050);
});

test('split pot gives odd chip to first winner left of dealer', () => {
  // Dealer is seat 0 (A). Seat order left of dealer: B, C, A.
  // B and C tie; A loses. Odd chip should go to B (first winner left of dealer).
  const players = [
    p({ id: 'A', name: 'A', seat: 0, committed: 101, stack: 899 }),
    p({ id: 'B', name: 'B', seat: 1, committed: 101, stack: 899 }),
    p({ id: 'C', name: 'C', seat: 2, committed: 101, stack: 899 }),
  ];
  const pots = buildPots(players);
  const board = [c('2', 'spades'), c('7', 'hearts'), c('9', 'diamonds'), c('J', 'clubs'), c('K', 'spades')];
  const contestants = [
    { playerId: 'A', hand: evaluateBestHand([c('3', 'hearts'), c('4', 'diamonds'), ...board]) }, // loses
    { playerId: 'B', hand: evaluateBestHand([c('A', 'hearts'), c('Q', 'diamonds'), ...board]) }, // tie (A,K,Q,J,9)
    { playerId: 'C', hand: evaluateBestHand([c('A', 'clubs'), c('Q', 'spades'), ...board]) }, // tie (A,K,Q,J,9)
  ];
  const result = awardPotsAtShowdown(players, pots, contestants, 0);
  const b = result.players.find((x) => x.id === 'B')!;
  const cpl = result.players.find((x) => x.id === 'C')!;
  // total 303 split between B and C => 152/151, B gets odd chip (first left of dealer)
  assert.equal(b.stack, 899 + 152);
  assert.equal(cpl.stack, 899 + 151);
});

test('side pot awards only eligible winners', () => {
  // A all-in 50, B and C continue to 200. A has best hand overall but can only win main pot.
  const players = [
    p({ id: 'A', name: 'A', seat: 0, committed: 50, allIn: true, stack: 0 }),
    p({ id: 'B', name: 'B', seat: 1, committed: 200, stack: 800 }),
    p({ id: 'C', name: 'C', seat: 2, committed: 200, stack: 800 }),
  ];
  const pots = buildPots(players);
  const board = [c('2', 'spades'), c('7', 'hearts'), c('9', 'diamonds'), c('J', 'clubs'), c('K', 'spades')];
  const contestants = [
    { playerId: 'A', hand: evaluateBestHand([c('A', 'hearts'), c('A', 'diamonds'), ...board]) }, // best
    { playerId: 'B', hand: evaluateBestHand([c('Q', 'hearts'), c('Q', 'diamonds'), ...board]) }, // middle
    { playerId: 'C', hand: evaluateBestHand([c('3', 'hearts'), c('4', 'diamonds'), ...board]) }, // worst
  ];
  const result = awardPotsAtShowdown(players, pots, contestants, 2); // dealer at C
  const a = result.players.find((x) => x.id === 'A')!;
  const b = result.players.find((x) => x.id === 'B')!;
  const cpl = result.players.find((x) => x.id === 'C')!;
  assert.equal(a.stack, 150); // wins main pot only
  assert.equal(b.stack, 800 + 300); // wins side pot
  assert.equal(cpl.stack, 800);
});
