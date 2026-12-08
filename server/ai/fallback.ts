import type { BotActionContext, BotCommentaryContext, PlayerAction } from '../contracts.js';

/**
 * Deterministic, safe fallback used whenever the model is unavailable,
 * times out, or returns an action outside the supplied legal set.
 *
 * Strategy: check when possible, otherwise call only when the price is
 * reasonable relative to the pot/stack, otherwise fold.
 */
export function fallbackAction(context: BotActionContext): PlayerAction {
  const { botId, legalActions } = context;

  if (legalActions.some((action) => action.type === 'check')) {
    return { playerId: botId, type: 'check' };
  }

  const call = legalActions.find((action) => action.type === 'call');
  if (call) {
    const callAmount = Math.max(0, call.minAmount ?? call.maxAmount ?? 0);
    const pot = totalPot(context);
    const stack = findBot(context)?.stack ?? 0;

    const potPrice = callAmount / Math.max(1, pot + callAmount);
    const stackPrice = callAmount / Math.max(1, stack);
    const cheapAbsolute = callAmount <= context.bigBlind;
    const reasonablePrice = potPrice <= 0.25 && stackPrice <= 0.15;

    if (cheapAbsolute || reasonablePrice) {
      return { playerId: botId, type: 'call', amount: callAmount || undefined };
    }
  }

  return { playerId: botId, type: 'fold' };
}

/** Deterministic table-talk used when streaming/commentary AI is unavailable. */
export function fallbackCommentary(context: BotCommentaryContext): string {
  const summary = context.actionSummary.trim();
  const lines = [
    'The table is quiet for a moment. Let us see what happens next.',
    'Chips are in the middle and the tension is building.',
    'A measured pause at the table before the next move.',
    'The pot is worth watching now.',
  ];

  if (summary) {
    const sentence = summary.replace(/[.!?]+$/, '');
    return `${sentence}. The table waits for the next move.`;
  }

  const index = (context.communityCards.length + context.recentHistory.length) % lines.length;
  return lines[index] ?? lines[0]!;
}

export function totalPot(context: BotActionContext): number {
  const potTotal = context.pots.reduce((sum, pot) => sum + Math.max(0, pot.amount), 0);
  const roundTotal = context.players.reduce((sum, player) => sum + Math.max(0, player.betThisRound), 0);
  return potTotal + roundTotal;
}

function findBot(context: BotActionContext) {
  return context.players.find((player) => player.id === context.botId);
}
