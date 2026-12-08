import type { BotActionContext, BotCommentaryContext } from '../contracts.js';
import { totalPot } from './fallback.js';

export interface PromptBundle {
  instructions: string;
  prompt: string;
}

export function buildBotActionPrompt(context: BotActionContext): PromptBundle {
  const { botHoleCards, legalActions, ...publicContext } = context;
  const pot = totalPot(context);
  const toCall = Math.max(0, context.currentBet - (findBotBet(context) ?? 0));

  const instructions = [
    'You are a disciplined Texas Hold\'em poker bot.',
    'Choose exactly one action from the supplied legalActions array.',
    'Never invent an action type or amount that is not legal.',
    'For bet or raise, amount is the TOTAL target betThisRound, not the increment.',
    'Use pot odds and stack sizes; avoid unnecessary all-ins.',
    'Keep reason to one short sentence.',
  ].join(' ');

  const prompt = [
    'Decide the next action for the bot in this hand.',
    `Public pot size including current-round bets: ${pot}.`,
    `Amount needed to call: ${toCall}.`,
    'The bot\'s private hole cards and the legal action set are provided below.',
    JSON.stringify(
      {
        ...publicContext,
        botHoleCards,
        legalActions,
        potOddsHint:
          toCall > 0
            ? Number((toCall / Math.max(1, pot + toCall)).toFixed(4))
            : 0,
      },
      null,
      2,
    ),
  ].join('\n');

  return { instructions, prompt };
}

export function buildCommentaryPrompt(context: BotCommentaryContext): PromptBundle {
  const instructions = [
    'You are a concise, friendly poker table commentator.',
    'Write one short sentence of table-talk (maximum 25 words).',
    'Be playful but never insulting; no profanity, advice, or guarantees.',
    'Do not invent cards or actions that are not in the context.',
  ].join(' ');

  const prompt = [
    context.phase ? `Phase: ${context.phase}.` : '',
    context.communityCards.length > 0
      ? `Community cards: ${context.communityCards.map((card) => `${card.rank}${card.suit}`).join(', ')}.`
      : 'No community cards are on the board yet.',
    `Last action: ${context.actionSummary}.`,
    context.recentHistory.length > 0
      ? `Recent history:\n${context.recentHistory.map((line) => `- ${line}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { instructions, prompt };
}

function findBotBet(context: BotActionContext): number | undefined {
  return context.players.find((player) => player.id === context.botId)?.betThisRound;
}
