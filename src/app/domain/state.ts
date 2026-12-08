import type { Card } from './card';
import type { GameStatus, HandWinner, Phase } from './game';
import type { Player } from './player';
import type { Pot } from './pot';

export interface GameConfig {
  playerName: string;
  botCount: number;
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
}

export interface GameState {
  /** Snapshot/schema version for persistence compatibility. */
  version: number;
  handNumber: number;
  dealerIndex: number;
  phase: Phase;
  /** Remaining draw pile (top of deck is the end of the array). */
  deck: Card[];
  communityCards: Card[];
  players: Player[];
  pots: Pot[];
  /** Highest betThisRound among active players. */
  currentBet: number;
  /** Minimum raise size (the amount added on top of a call). */
  minRaise: number;
  /** Index into players for the actor who must act now; -1 when no action is needed. */
  activePlayerIndex: number;
  /** Index of the last player who made a full bet/raise; null if none. */
  lastAggressorIndex: number | null;
  /** Players (by index) who still need to act in the current betting round. */
  actedPlayerIds: string[];
  smallBlind: number;
  bigBlind: number;
  handHistory: string[];
  winners: HandWinner[] | null;
  status: GameStatus;
  /** True while waiting for an async bot action (used by UI/resume guard). */
  pendingBotAction: boolean;
}
