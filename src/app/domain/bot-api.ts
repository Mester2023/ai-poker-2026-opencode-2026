import type { GameState, LegalAction, PlayerAction } from './index';

export interface BotActionRequest {
  state: GameState;
  playerId: string;
  legalActions: LegalAction[];
}

export interface BotActionResponse {
  action: PlayerAction;
  /** Optional short explanation for debug/UI. */
  reason?: string;
}

export interface BotCommentaryRequest {
  state: GameState;
  lastAction?: PlayerAction;
}

export interface BotCommentaryResponse {
  text: string;
}
