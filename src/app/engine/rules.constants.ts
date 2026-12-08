import type { Phase, Rank, Suit } from '../domain';

export const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'] as const;

export const RANKS: readonly Rank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'T',
  'J',
  'Q',
  'K',
  'A',
] as const;

/** Numeric rank values for comparisons (Ace high = 14). */
export const RANK_VALUE: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export const HAND_RANK_NAMES: Readonly<Record<number, string>> = {
  1: 'High Card',
  2: 'One Pair',
  3: 'Two Pair',
  4: 'Three of a Kind',
  5: 'Straight',
  6: 'Flush',
  7: 'Full House',
  8: 'Four of a Kind',
  9: 'Straight Flush',
  10: 'Royal Flush',
};

export const PHASE_ORDER: readonly Phase[] = [
  'preflop',
  'flop',
  'turn',
  'river',
  'showdown',
  'complete',
] as const;

export const DEFAULT_CONFIG = {
  startingStack: 1000,
  smallBlind: 10,
  bigBlind: 20,
  minPlayers: 2,
  maxPlayers: 9,
  maxBots: 8,
} as const;

export const STATE_VERSION = 1;
