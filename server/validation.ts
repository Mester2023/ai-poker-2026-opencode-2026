import { z } from 'zod';
import type {
  BotActionContext,
  BotCommentaryContext,
  LegalAction,
  PublicPlayer,
} from './contracts.js';
import { HttpError } from './http.js';

const rankSchema = z.enum(['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A']);
const suitSchema = z.enum(['hearts', 'diamonds', 'clubs', 'spades']);
const phaseSchema = z.enum(['preflop', 'flop', 'turn', 'river', 'showdown', 'complete']);
const actionTypeSchema = z.enum(['fold', 'check', 'call', 'bet', 'raise', 'all-in']);
const playerKindSchema = z.enum(['human', 'bot']);
const potKindSchema = z.enum(['main', 'side']);

export const cardSchema = z.object({
  rank: rankSchema,
  suit: suitSchema,
});

export const legalActionSchema = z.object({
  type: actionTypeSchema,
  minAmount: z.number().int().nonnegative().optional(),
  maxAmount: z.number().int().nonnegative().optional(),
});

const playerActionSchema = z.object({
  playerId: z.string().min(1),
  type: actionTypeSchema,
  amount: z.number().int().nonnegative().optional(),
});

const publicPlayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: playerKindSchema,
  seat: z.number().int().nonnegative(),
  stack: z.number().int().nonnegative(),
  betThisRound: z.number().int().nonnegative(),
  committed: z.number().int().nonnegative(),
  folded: z.boolean(),
  allIn: z.boolean(),
});

const statePlayerSchema = publicPlayerSchema.extend({
  holeCards: z.array(cardSchema).optional(),
});

const potSchema = z.object({
  amount: z.number().int().nonnegative(),
  eligiblePlayerIds: z.array(z.string()),
  kind: potKindSchema,
});

const gameStateSchema = z.object({
  handNumber: z.number().int().nonnegative().optional(),
  phase: phaseSchema,
  communityCards: z.array(cardSchema),
  pots: z.array(potSchema),
  currentBet: z.number().int().nonnegative(),
  minRaise: z.number().int().nonnegative(),
  smallBlind: z.number().int().nonnegative(),
  bigBlind: z.number().int().nonnegative(),
  players: z.array(statePlayerSchema).min(2),
  handHistory: z.array(z.string()).optional(),
});

export const botActionContextSchema = z.object({
  requestId: z.string().max(120).optional(),
  handNumber: z.number().int().nonnegative(),
  botId: z.string().min(1),
  botName: z.string().min(1),
  phase: phaseSchema,
  communityCards: z.array(cardSchema),
  pots: z.array(potSchema),
  currentBet: z.number().int().nonnegative(),
  minRaise: z.number().int().nonnegative(),
  smallBlind: z.number().int().nonnegative(),
  bigBlind: z.number().int().nonnegative(),
  players: z.array(publicPlayerSchema).min(2),
  botHoleCards: z.array(cardSchema).length(2),
  legalActions: z.array(legalActionSchema).min(1),
  recentHistory: z.array(z.string()),
});

export const botActionRequestSchema = z
  .object({
    requestId: z.string().max(120).optional(),
    context: botActionContextSchema.optional(),
    state: gameStateSchema.optional(),
    playerId: z.string().min(1).optional(),
    legalActions: z.array(legalActionSchema).min(1).optional(),
  })
  .refine(
    (value) => Boolean(value.context) || Boolean(value.state && value.playerId && value.legalActions),
    {
      message: 'Provide either a sanitized context or { state, playerId, legalActions }',
    },
  );

export const botCommentaryRequestSchema = z.object({
  state: gameStateSchema.optional(),
  lastAction: playerActionSchema.optional(),
  summary: z.string().max(500).optional(),
  recentHistory: z.array(z.string()).optional(),
  botName: z.string().max(80).optional(),
});

export type BotActionRequestInput = z.infer<typeof botActionRequestSchema>;
export type BotCommentaryRequestInput = z.infer<typeof botCommentaryRequestSchema>;

export function normalizeBotActionRequest(input: BotActionRequestInput): BotActionContext {
  if (input.context) {
    return sanitizeContext(input.context);
  }

  const state = input.state;
  const playerId = input.playerId;
  const legalActions = input.legalActions;

  if (!state || !playerId || !legalActions) {
    throw new HttpError(400, 'Missing state, playerId, or legalActions');
  }

  const bot = state.players.find((player) => player.id === playerId);
  if (!bot) {
    throw new HttpError(400, `Unknown playerId: ${playerId}`);
  }
  if (!bot.holeCards || bot.holeCards.length !== 2) {
    throw new HttpError(400, `Player ${playerId} has no two hole cards`);
  }

  return {
    handNumber: state.handNumber ?? 0,
    botId: bot.id,
    botName: bot.name,
    phase: state.phase,
    communityCards: state.communityCards,
    pots: state.pots,
    currentBet: state.currentBet,
    minRaise: state.minRaise,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
    players: state.players.map(toPublicPlayer),
    botHoleCards: bot.holeCards,
    legalActions,
    recentHistory: (state.handHistory ?? []).slice(-12),
  };
}

export function normalizeCommentaryRequest(input: BotCommentaryRequestInput): BotCommentaryContext {
  const state = input.state;
  const lastAction = input.lastAction;

  if (!state && !input.summary) {
    throw new HttpError(400, 'Provide either state or summary for commentary');
  }

  const actor = lastAction && state
    ? state.players.find((player) => player.id === lastAction.playerId)
    : undefined;

  const actionSummary =
    input.summary?.trim() ||
    (lastAction
      ? `${actor?.name ?? lastAction.playerId} ${describeAction(lastAction.type, lastAction.amount)}`
      : 'The hand continues without a new action.');

  return {
    phase: state?.phase,
    communityCards: state?.communityCards ?? [],
    actionSummary,
    recentHistory: input.recentHistory ?? state?.handHistory?.slice(-6) ?? [],
    botName: input.botName,
  };
}

export function clampAction(
  context: BotActionContext,
  decision: { type: LegalAction['type']; amount?: number },
): { playerId: string; type: LegalAction['type']; amount?: number } | null {
  const legal = context.legalActions.find((action) => action.type === decision.type);
  if (!legal) return null;

  switch (legal.type) {
    case 'fold':
    case 'check':
      return { playerId: context.botId, type: legal.type };

    case 'call':
      return {
        playerId: context.botId,
        type: 'call',
        amount: legal.minAmount ?? legal.maxAmount,
      };

    case 'all-in': {
      const amount = legal.maxAmount ?? legal.minAmount ?? decision.amount;
      return { playerId: context.botId, type: 'all-in', amount };
    }

    case 'bet':
    case 'raise': {
      const min = legal.minAmount;
      const max = legal.maxAmount;
      if (min === undefined && max === undefined) return null;

      const raw = decision.amount ?? min ?? max;
      if (raw === undefined || !Number.isFinite(raw)) return null;

      const lower = min ?? Math.min(raw, max ?? raw);
      const upper = max ?? Math.max(raw, lower);
      const amount = Math.min(Math.max(Math.round(raw), lower), upper);
      if (amount <= 0) return null;

      return { playerId: context.botId, type: legal.type, amount };
    }
  }
}

function sanitizeContext(context: BotActionContext): BotActionContext {
  const bot = context.players.find((player) => player.id === context.botId);
  if (!bot) {
    throw new HttpError(400, `Unknown botId: ${context.botId}`);
  }
  if (context.botHoleCards.length !== 2) {
    throw new HttpError(400, 'botHoleCards must contain exactly two cards');
  }
  if (context.legalActions.length === 0) {
    throw new HttpError(400, 'legalActions must not be empty');
  }

  return {
    ...context,
    botName: context.botName.trim() || bot.name,
    players: context.players.map(toPublicPlayer),
    recentHistory: context.recentHistory.slice(-12),
  };
}

function toPublicPlayer(player: PublicPlayer & { holeCards?: unknown }): PublicPlayer {
  return {
    id: player.id,
    name: player.name,
    kind: player.kind,
    seat: player.seat,
    stack: player.stack,
    betThisRound: player.betThisRound,
    committed: player.committed,
    folded: player.folded,
    allIn: player.allIn,
  };
}

function describeAction(type: LegalAction['type'], amount?: number): string {
  switch (type) {
    case 'fold':
      return 'folds';
    case 'check':
      return 'checks';
    case 'call':
      return amount === undefined ? 'calls' : `calls ${amount}`;
    case 'bet':
      return amount === undefined ? 'bets' : `bets ${amount}`;
    case 'raise':
      return amount === undefined ? 'raises' : `raises to ${amount}`;
    case 'all-in':
      return amount === undefined ? 'goes all-in' : `goes all-in for ${amount}`;
  }
}
