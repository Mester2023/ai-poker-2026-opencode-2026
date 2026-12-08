/**
 * Minimal server-side contract types.
 *
 * These are intentionally duplicated (not imported) from `src/app/domain` so the
 * Node server can be typechecked and run without pulling in the Angular project.
 * Keep this file in sync when the HTTP API contract changes.
 */

export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';

export type Rank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'T'
  | 'J'
  | 'Q'
  | 'K'
  | 'A';

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type Phase = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'complete';

export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all-in';

export interface LegalAction {
  type: ActionType;
  /** Minimum total amount for this action (bet/raise: target betThisRound). */
  minAmount?: number;
  /** Maximum total amount for this action (usually stack + betThisRound). */
  maxAmount?: number;
}

export interface PlayerAction {
  playerId: string;
  type: ActionType;
  /** Total betThisRound target for bet/raise, or committed amount for call/all-in. */
  amount?: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  kind: 'human' | 'bot';
  seat: number;
  stack: number;
  betThisRound: number;
  committed: number;
  folded: boolean;
  allIn: boolean;
}

export interface Pot {
  amount: number;
  eligiblePlayerIds: string[];
  kind: 'main' | 'side';
}

/**
 * Sanitized decision context sent to the model.
 * Never includes opponents' hole cards.
 */
export interface BotActionContext {
  requestId?: string;
  handNumber: number;
  botId: string;
  botName: string;
  phase: Phase;
  communityCards: Card[];
  pots: Pot[];
  currentBet: number;
  minRaise: number;
  smallBlind: number;
  bigBlind: number;
  players: PublicPlayer[];
  botHoleCards: Card[];
  legalActions: LegalAction[];
  recentHistory: string[];
}

/**
 * HTTP request accepted by POST /api/bot/action.
 *
 * Preferred shape: `{ context: BotActionContext }`.
 * Backward-compatible shape used by the Angular BotApiService:
 * `{ state: GameState, playerId, legalActions }` — the server strips all
 * hidden information before building the model prompt.
 */
export interface BotActionRequest {
  requestId?: string;
  context?: BotActionContext;
  state?: GameStateLike;
  playerId?: string;
  legalActions?: LegalAction[];
}

export interface GameStateLike {
  handNumber?: number;
  phase: Phase;
  communityCards: Card[];
  pots: Pot[];
  currentBet: number;
  minRaise: number;
  smallBlind: number;
  bigBlind: number;
  players: Array<PublicPlayer & { holeCards?: Card[] }>;
  handHistory?: string[];
}

export interface BotActionResponse {
  action: PlayerAction;
  /** Short explanation for debug/UI. */
  reason?: string;
  source?: 'ai' | 'fallback';
  model?: string;
}

export interface BotCommentaryRequest {
  state?: GameStateLike;
  lastAction?: PlayerAction;
  /** Optional pre-built summary for clients that do not send full state. */
  summary?: string;
  /** Optional recent history override. */
  recentHistory?: string[];
  /** Optional bot/persona name for the table-talk voice. */
  botName?: string;
}

export interface BotCommentaryContext {
  phase?: Phase;
  communityCards: Card[];
  actionSummary: string;
  recentHistory: string[];
  botName?: string;
}

export interface BotCommentaryResponse {
  text: string;
  source?: 'ai' | 'fallback';
  model?: string;
}
