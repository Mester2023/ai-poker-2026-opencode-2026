import type { Card, Rank } from '../domain';
import { HAND_RANK_NAMES, RANK_VALUE } from './rules.constants';

export type HandCategory = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface EvaluatedHand {
  /** 1=High Card ... 10=Royal Flush */
  rank: HandCategory;
  name: string;
  /** Kickers in descending significance for tie-breaking (includes made hand ranks). */
  kickers: number[];
  /** The actual 5 cards that form the best hand. */
  cards: Card[];
}

function valueOf(rank: Rank): number {
  return RANK_VALUE[rank];
}

function sortDesc(values: number[]): number[] {
  return values.slice().sort((a, b) => b - a);
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  const result: T[][] = [];
  const combo: T[] = [];

  function backtrack(start: number): void {
    if (combo.length === k) {
      result.push(combo.slice());
      return;
    }
    for (let i = start; i < items.length; i++) {
      combo.push(items[i]);
      backtrack(i + 1);
      combo.pop();
    }
  }

  backtrack(0);
  return result;
}

function isFlush(cards: readonly Card[]): boolean {
  const suit = cards[0].suit;
  return cards.every((c) => c.suit === suit);
}

/**
 * Returns the straight high card value (2-14, where wheel A-2-3-4-5 returns 5),
 * or null if not a straight.
 */
function straightHigh(valuesDesc: readonly number[]): number | null {
  const unique = Array.from(new Set(valuesDesc)).sort((a, b) => b - a);
  if (unique.length !== 5) return null;

  // Normal straight: consecutive descending values.
  const isConsecutive = unique[0] - unique[4] === 4;
  if (isConsecutive) return unique[0];

  // Wheel: A, 5, 4, 3, 2
  const wheel = [14, 5, 4, 3, 2];
  const isWheel = wheel.every((v, i) => unique[i] === v);
  if (isWheel) return 5;

  return null;
}

function evaluateFive(cards: readonly Card[]): EvaluatedHand {
  if (cards.length !== 5) {
    throw new Error(`evaluateFive expects exactly 5 cards, got ${cards.length}`);
  }

  const values = sortDesc(cards.map((c) => valueOf(c.rank)));
  const counts = new Map<number, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }

  const groups = Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
  // Sort by count desc, then value desc for tie-breaking inside the category.
  groups.sort((a, b) => b.count - a.count || b.value - a.value);

  const flush = isFlush(cards);
  const straightHi = straightHigh(values);
  const isStraight = straightHi !== null;

  let rank: HandCategory;
  let kickers: number[];

  if (isStraight && flush) {
    rank = straightHi === 14 ? 10 : 9;
    kickers = [straightHi];
  } else if (groups[0].count === 4) {
    rank = 8;
    const quad = groups[0].value;
    const kicker = groups.find((g) => g.value !== quad)!.value;
    kickers = [quad, kicker];
  } else if (groups[0].count === 3 && groups[1].count === 2) {
    rank = 7;
    kickers = [groups[0].value, groups[1].value];
  } else if (flush) {
    rank = 6;
    kickers = values;
  } else if (isStraight) {
    rank = 5;
    kickers = [straightHi];
  } else if (groups[0].count === 3) {
    rank = 4;
    const trips = groups[0].value;
    const rest = sortDesc(groups.filter((g) => g.value !== trips).map((g) => g.value));
    kickers = [trips, ...rest];
  } else if (groups[0].count === 2 && groups[1].count === 2) {
    rank = 3;
    const highPair = Math.max(groups[0].value, groups[1].value);
    const lowPair = Math.min(groups[0].value, groups[1].value);
    const kicker = groups.find((g) => g.count === 1)!.value;
    kickers = [highPair, lowPair, kicker];
  } else if (groups[0].count === 2) {
    rank = 2;
    const pair = groups[0].value;
    const rest = sortDesc(groups.filter((g) => g.value !== pair).map((g) => g.value));
    kickers = [pair, ...rest];
  } else {
    rank = 1;
    kickers = values;
  }

  return {
    rank,
    name: HAND_RANK_NAMES[rank],
    kickers,
    cards: cards.slice(),
  };
}

export function compareEvaluatedHands(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const len = Math.max(a.kickers.length, b.kickers.length);
  for (let i = 0; i < len; i++) {
    const av = a.kickers[i] ?? 0;
    const bv = b.kickers[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

/**
 * Evaluates the best 5-card poker hand from the given cards (typically 7).
 * Deterministic; no mutation.
 */
export function evaluateBestHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5) {
    throw new Error(`Need at least 5 cards to evaluate a hand, got ${cards.length}`);
  }
  if (cards.length === 5) {
    return evaluateFive(cards);
  }

  let best: EvaluatedHand | null = null;
  for (const combo of combinations(cards, 5)) {
    const evaluated = evaluateFive(combo);
    if (!best || compareEvaluatedHands(evaluated, best) > 0) {
      best = evaluated;
    }
  }
  return best!;
}

export function describeHand(hand: EvaluatedHand): string {
  // Basic human-readable description. UI can format richer later.
  const kickers = hand.kickers.join(',');
  return `${hand.name} (${kickers})`;
}
