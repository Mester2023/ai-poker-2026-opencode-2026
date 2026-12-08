import test from 'node:test';
import assert from 'node:assert/strict';
import type { Card, Rank, Suit } from '../../domain';
import { evaluateBestHand, compareEvaluatedHands } from '../hand-evaluator';

function c(rank: Rank, suit: Suit): Card {
  return { rank, suit };
}

test('evaluates royal flush', () => {
  const hand = evaluateBestHand([
    c('A', 'spades'),
    c('K', 'spades'),
    c('Q', 'spades'),
    c('J', 'spades'),
    c('T', 'spades'),
    c('2', 'hearts'),
    c('3', 'clubs'),
  ]);
  assert.equal(hand.rank, 10);
  assert.equal(hand.name, 'Royal Flush');
});

test('evaluates straight flush (non-royal)', () => {
  const hand = evaluateBestHand([
    c('9', 'hearts'),
    c('8', 'hearts'),
    c('7', 'hearts'),
    c('6', 'hearts'),
    c('5', 'hearts'),
    c('A', 'clubs'),
    c('A', 'diamonds'),
  ]);
  assert.equal(hand.rank, 9);
  assert.deepEqual(hand.kickers, [9]);
});

test('evaluates wheel straight flush A-2-3-4-5', () => {
  const hand = evaluateBestHand([
    c('A', 'clubs'),
    c('2', 'clubs'),
    c('3', 'clubs'),
    c('4', 'clubs'),
    c('5', 'clubs'),
    c('K', 'hearts'),
    c('Q', 'diamonds'),
  ]);
  assert.equal(hand.rank, 9);
  assert.deepEqual(hand.kickers, [5]); // 5-high straight flush
});

test('evaluates four of a kind with kicker', () => {
  const hand = evaluateBestHand([
    c('9', 'hearts'),
    c('9', 'diamonds'),
    c('9', 'clubs'),
    c('9', 'spades'),
    c('A', 'hearts'),
    c('K', 'clubs'),
    c('Q', 'diamonds'),
  ]);
  assert.equal(hand.rank, 8);
  assert.deepEqual(hand.kickers, [9, 14]);
});

test('evaluates full house', () => {
  const hand = evaluateBestHand([
    c('K', 'hearts'),
    c('K', 'diamonds'),
    c('K', 'clubs'),
    c('2', 'spades'),
    c('2', 'hearts'),
    c('A', 'clubs'),
    c('Q', 'diamonds'),
  ]);
  assert.equal(hand.rank, 7);
  assert.deepEqual(hand.kickers, [13, 2]);
});

test('evaluates flush', () => {
  const hand = evaluateBestHand([
    c('A', 'diamonds'),
    c('J', 'diamonds'),
    c('8', 'diamonds'),
    c('4', 'diamonds'),
    c('2', 'diamonds'),
    c('K', 'clubs'),
    c('Q', 'hearts'),
  ]);
  assert.equal(hand.rank, 6);
  assert.deepEqual(hand.kickers, [14, 11, 8, 4, 2]);
});

test('evaluates straight (ace high)', () => {
  const hand = evaluateBestHand([
    c('A', 'clubs'),
    c('K', 'diamonds'),
    c('Q', 'hearts'),
    c('J', 'spades'),
    c('T', 'clubs'),
    c('2', 'clubs'),
    c('3', 'diamonds'),
  ]);
  assert.equal(hand.rank, 5);
  assert.deepEqual(hand.kickers, [14]);
});

test('evaluates wheel straight A-2-3-4-5 (ace low)', () => {
  const hand = evaluateBestHand([
    c('A', 'clubs'),
    c('2', 'diamonds'),
    c('3', 'hearts'),
    c('4', 'spades'),
    c('5', 'clubs'),
    c('K', 'clubs'),
    c('Q', 'diamonds'),
  ]);
  assert.equal(hand.rank, 5);
  assert.deepEqual(hand.kickers, [5]);
});

test('evaluates three of a kind', () => {
  const hand = evaluateBestHand([
    c('7', 'clubs'),
    c('7', 'diamonds'),
    c('7', 'hearts'),
    c('A', 'spades'),
    c('K', 'clubs'),
    c('2', 'diamonds'),
    c('3', 'hearts'),
  ]);
  assert.equal(hand.rank, 4);
  assert.deepEqual(hand.kickers, [7, 14, 13]);
});

test('evaluates two pair', () => {
  const hand = evaluateBestHand([
    c('A', 'clubs'),
    c('A', 'diamonds'),
    c('5', 'hearts'),
    c('5', 'spades'),
    c('K', 'clubs'),
    c('2', 'diamonds'),
    c('3', 'hearts'),
  ]);
  assert.equal(hand.rank, 3);
  assert.deepEqual(hand.kickers, [14, 5, 13]);
});

test('evaluates one pair', () => {
  const hand = evaluateBestHand([
    c('Q', 'clubs'),
    c('Q', 'diamonds'),
    c('A', 'hearts'),
    c('5', 'spades'),
    c('K', 'clubs'),
    c('2', 'diamonds'),
    c('3', 'hearts'),
  ]);
  assert.equal(hand.rank, 2);
  assert.deepEqual(hand.kickers, [12, 14, 13, 5]);
});

test('evaluates high card', () => {
  const hand = evaluateBestHand([
    c('A', 'clubs'),
    c('J', 'diamonds'),
    c('8', 'hearts'),
    c('5', 'spades'),
    c('3', 'clubs'),
    c('2', 'diamonds'),
    c('9', 'hearts'),
  ]);
  assert.equal(hand.rank, 1);
  assert.deepEqual(hand.kickers, [14, 11, 9, 8, 5]);
});

test('compares kickers for same rank (pair)', () => {
  const a = evaluateBestHand([
    c('Q', 'clubs'),
    c('Q', 'diamonds'),
    c('A', 'hearts'),
    c('5', 'spades'),
    c('K', 'clubs'),
  ]);
  const b = evaluateBestHand([
    c('Q', 'hearts'),
    c('Q', 'spades'),
    c('A', 'diamonds'),
    c('4', 'spades'),
    c('K', 'diamonds'),
  ]);
  assert.equal(compareEvaluatedHands(a, b) > 0, true);
});

test('detects exact tie (split pot when board plays)', () => {
  const board = [
    c('A', 'clubs'),
    c('K', 'diamonds'),
    c('Q', 'hearts'),
    c('J', 'spades'),
    c('T', 'clubs'),
  ];
  // Neither player can beat the board's Broadway straight.
  const a = evaluateBestHand([c('2', 'diamonds'), c('3', 'hearts'), ...board]);
  const b = evaluateBestHand([c('4', 'diamonds'), c('5', 'hearts'), ...board]);
  assert.equal(a.rank, 5);
  assert.equal(compareEvaluatedHands(a, b), 0);
});

test('uses best 5 of 7 (board plays / full house)', () => {
  const hand = evaluateBestHand([
    c('2', 'clubs'),
    c('3', 'diamonds'),
    c('A', 'hearts'),
    c('A', 'spades'),
    c('A', 'diamonds'),
    c('K', 'clubs'),
    c('K', 'hearts'),
  ]);
  assert.equal(hand.rank, 7); // full house Aces full of Kings
  assert.deepEqual(hand.kickers, [14, 13]);
});
