import type { Card } from './card';

export type PlayerKind = 'human' | 'bot';

export interface Player {
  id: string;
  name: string;
  kind: PlayerKind;
  seat: number;
  stack: number;
  /** Chips committed in the current betting round. */
  betThisRound: number;
  /** Total chips committed across the whole hand (used for pot/side-pot math). */
  committed: number;
  folded: boolean;
  allIn: boolean;
  holeCards: Card[];
}

export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all-in';

export interface PlayerAction {
  playerId: string;
  type: ActionType;
  /** Total amount for bet/raise (the player's betThisRound target), or the all-in/call amount committed. */
  amount?: number;
}

export interface LegalAction {
  type: ActionType;
  /** Minimum total amount for this action (for bet/raise this is the target betThisRound). */
  minAmount?: number;
  /** Maximum total amount for this action (usually player's stack + betThisRound). */
  maxAmount?: number;
}
