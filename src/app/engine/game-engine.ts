import type { Card, GameConfig, GameState, HandWinner, Player, PlayerAction } from '../domain';
import { burnCard, createStandardDeck, dealCards, drawCard, shuffleDeck } from './deck';
import { evaluateBestHand } from './hand-evaluator';
import { awardPotsAtShowdown, awardUncontestedPot, buildPots } from './pot-manager';
import { DEFAULT_CONFIG, STATE_VERSION } from './rules.constants';
import type { Rng } from './rng';
import { MathRandomRng } from './rng';
import {
  applyAction as applyBettingAction,
  firstToActPostflop,
  firstToActPreflop,
  getLegalActions,
  isBettingRoundComplete,
} from './betting-round';

export interface EngineInitOptions {
  config: GameConfig;
  /** Optional custom player names for bots; otherwise generated. */
  botNames?: string[];
  rng?: Rng;
  /** Starting dealer index (defaults to 0). */
  dealerIndex?: number;
}

export function createInitialState(options: EngineInitOptions): GameState {
  const { config } = options;
  validateConfig(config);
  const rng = options.rng ?? new MathRandomRng();
  void rng; // RNG used when starting a hand; kept here for future config-time use.

  const totalPlayers = 1 + config.botCount;
  const players: Player[] = [];
  for (let i = 0; i < totalPlayers; i++) {
    const isHuman = i === 0;
    players.push({
      id: isHuman ? 'player-human' : `player-bot-${i}`,
      name: isHuman ? config.playerName : options.botNames?.[i - 1] ?? `Bot ${i}`,
      kind: isHuman ? 'human' : 'bot',
      seat: i,
      stack: config.startingStack,
      betThisRound: 0,
      committed: 0,
      folded: false,
      allIn: false,
      holeCards: [],
    });
  }

  return {
    version: STATE_VERSION,
    handNumber: 0,
    dealerIndex: normalizeIndex(options.dealerIndex ?? 0, players.length),
    phase: 'complete',
    deck: [],
    communityCards: [],
    players,
    pots: [],
    currentBet: 0,
    minRaise: config.bigBlind,
    activePlayerIndex: -1,
    lastAggressorIndex: null,
    actedPlayerIds: [],
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    handHistory: [],
    winners: null,
    status: 'setup',
    pendingBotAction: false,
  };
}

/** Starts a new hand: rotates dealer (except first hand), shuffles, posts blinds, deals hole cards. */
export function startHand(state: GameState, rng: Rng = new MathRandomRng()): GameState {
  assertCanStartHand(state);

  const nextHandNumber = state.handNumber + 1;
  const dealerIndex =
    state.handNumber === 0
      ? normalizeIndex(state.dealerIndex, state.players.length)
      : nextOccupiedDealerIndex(state);

  let next: GameState = {
    ...state,
    version: STATE_VERSION,
    handNumber: nextHandNumber,
    dealerIndex,
    phase: 'preflop',
    deck: shuffleDeck(createStandardDeck(), rng),
    communityCards: [],
    pots: [],
    currentBet: 0,
    minRaise: state.bigBlind,
    activePlayerIndex: -1,
    lastAggressorIndex: null,
    actedPlayerIds: [],
    handHistory: [`--- Hand #${nextHandNumber} ---`],
    winners: null,
    status: 'playing',
    pendingBotAction: false,
    players: state.players.map((p) => ({
      ...p,
      betThisRound: 0,
      committed: 0,
      folded: p.stack <= 0, // busted players are out
      allIn: false,
      holeCards: [],
    })),
  };

  next = postBlinds(next);
  next = dealHoleCards(next);
  next = {
    ...next,
    activePlayerIndex: firstToActPreflop(next),
  };

  // If no one can act (e.g. blinds all-in heads-up weirdness), run out the board.
  next = advanceIfRoundComplete(next);
  return next;
}

export function applyAction(state: GameState, action: PlayerAction): GameState {
  if (state.status !== 'playing') {
    throw new Error(`Cannot apply action when status is ${state.status}`);
  }
  if (state.phase === 'complete' || state.phase === 'showdown') {
    throw new Error(`Cannot apply action during phase ${state.phase}`);
  }

  const result = applyBettingAction(state, action);
  let next = result.state;
  next = maybeAwardUncontested(next);
  next = advanceIfRoundComplete(next);
  return next;
}

export function getStateLegalActions(state: GameState): ReturnType<typeof getLegalActions> {
  if (state.status !== 'playing' || state.activePlayerIndex < 0) return [];
  const player = state.players[state.activePlayerIndex];
  if (!player) return [];
  return getLegalActions(state, player.id);
}

export function rotateDealer(state: GameState): GameState {
  return { ...state, dealerIndex: nextOccupiedDealerIndex(state) };
}

function postBlinds(state: GameState): GameState {
  const players = state.players.map(clonePlayer);
  const { dealerIndex } = state;
  const sbIndex = smallBlindIndex(state);
  const bbIndex = bigBlindIndex(state);
  const sbPlayer = players[sbIndex];
  const bbPlayer = players[bbIndex];

  if (!sbPlayer || !bbPlayer) {
    throw new Error('Cannot post blinds: missing blind positions');
  }

  const sbAmount = Math.min(state.smallBlind, sbPlayer.stack);
  commit(players, sbIndex, sbAmount);
  stateLogPush(players, sbIndex, sbAmount, 'small blind', state);

  const bbAmount = Math.min(state.bigBlind, bbPlayer.stack);
  // Prevent double-commit in heads-up where SB and BB are same? (not possible)
  commit(players, bbIndex, bbAmount);
  stateLogPush(players, bbIndex, bbAmount, 'big blind', state);

  const currentBet = Math.max(players[sbIndex].betThisRound, players[bbIndex].betThisRound);
  const history = state.handHistory.slice();
  history.push(`${sbPlayer.name} posts small blind ${sbAmount}`);
  history.push(`${bbPlayer.name} posts big blind ${bbAmount}`);

  return {
    ...state,
    players,
    currentBet,
    minRaise: state.bigBlind,
    lastAggressorIndex: bbIndex,
    actedPlayerIds: [], // blinds do not count as voluntary actions for preflop option
    handHistory: history,
  };
}

function dealHoleCards(state: GameState): GameState {
  let deck = state.deck.slice();
  const players = state.players.map(clonePlayer);

  // Deal one card at a time starting left of dealer, two rounds.
  for (let round = 0; round < 2; round++) {
    for (let offset = 1; offset <= players.length; offset++) {
      const idx = (state.dealerIndex + offset) % players.length;
      const player = players[idx];
      if (player.folded && player.stack === 0) continue; // busted
      const [card, remaining] = drawCard(deck);
      deck = remaining;
      player.holeCards = player.holeCards.concat(card);
    }
  }

  return { ...state, deck, players };
}

function maybeAwardUncontested(state: GameState): GameState {
  const remaining = state.players.filter((p) => !p.folded);
  if (state.status !== 'playing') return state;
  if (remaining.length !== 1) return state;

  const { players, awards, total } = awardUncontestedPot(state.players);
  const history = state.handHistory.slice();
  history.push(`${remaining[0].name} wins ${total} (uncontested)`);
  return {
    ...state,
    players,
    pots: [],
    winners: awards.map(toWinner),
    phase: 'complete',
    status: 'hand-complete',
    activePlayerIndex: -1,
    handHistory: history,
  };
}

function advanceIfRoundComplete(state: GameState): GameState {
  let next = state;
  // Loop because an all-in round can auto-advance through multiple streets.
  while (next.status === 'playing' && next.phase !== 'complete' && isBettingRoundComplete(next)) {
    next = advanceToNextPhase(next);
    next = maybeAwardUncontested(next);
  }
  return next;
}

function advanceToNextPhase(state: GameState): GameState {
  if (state.status !== 'playing') return state;

  // Collect bets into pots at end of each betting round.
  const collected = collectBetsIntoPots(state);

  switch (state.phase) {
    case 'preflop':
      return dealCommunityPhase(collected, 'flop', 3);
    case 'flop':
      return dealCommunityPhase(collected, 'turn', 1);
    case 'turn':
      return dealCommunityPhase(collected, 'river', 1);
    case 'river':
      return doShowdown(collected);
    default:
      return collected;
  }
}

function collectBetsIntoPots(state: GameState): GameState {
  const players = state.players.map((p) => ({ ...clonePlayer(p), betThisRound: 0 }));
  const pots = buildPots(state.players); // uses committed totals (includes this round)
  return {
    ...state,
    players,
    pots,
    currentBet: 0,
    minRaise: state.bigBlind,
    activePlayerIndex: -1,
    lastAggressorIndex: null,
    actedPlayerIds: [],
  };
}

function dealCommunityPhase(state: GameState, phase: 'flop' | 'turn' | 'river', count: number): GameState {
  let deck = state.deck.slice();
  deck = burnCard(deck);
  const [cards, remaining] = dealCards(deck, count);
  const history = state.handHistory.slice();
  history.push(`${phase.toUpperCase()}: ${cards.map(cardLabel).join(' ')}`);

  const next: GameState = {
    ...state,
    deck: remaining,
    communityCards: state.communityCards.concat(cards),
    phase,
    handHistory: history,
    activePlayerIndex: firstToActPostflop(state),
  };

  // If no one can act (all all-in or only one not folded), keep activePlayerIndex -1 and let loop advance.
  if (next.activePlayerIndex === -1) {
    return next;
  }
  return next;
}

function doShowdown(state: GameState): GameState {
  const contenders = state.players.filter((p) => !p.folded);
  const pots = state.pots.length > 0 ? state.pots : buildPots(state.players);
  const board = state.communityCards;

  const contestants = contenders.map((p) => ({
    playerId: p.id,
    hand: evaluateBestHand([...p.holeCards, ...board]),
  }));

  const { players, awards } = awardPotsAtShowdown(state.players, pots, contestants, state.dealerIndex);
  const history = state.handHistory.slice();
  for (const award of awards) {
    const winner = players.find((p) => p.id === award.playerId);
    history.push(`${winner?.name ?? award.playerId} wins ${award.amount} (${award.potKind}) with ${award.handDescription}`);
  }

  return {
    ...state,
    players,
    pots,
    phase: 'complete',
    status: 'hand-complete',
    activePlayerIndex: -1,
    winners: awards.map(toWinner),
    handHistory: history,
  };
}

function toWinner(award: { playerId: string; amount: number; handDescription: string; potKind: 'main' | 'side' }): HandWinner {
  return {
    playerId: award.playerId,
    amount: award.amount,
    handDescription: award.handDescription,
    potKind: award.potKind,
  };
}

function smallBlindIndex(state: GameState): number {
  if (state.players.length === 2) return state.dealerIndex; // heads-up: dealer is SB
  return (state.dealerIndex + 1) % state.players.length;
}

function bigBlindIndex(state: GameState): number {
  if (state.players.length === 2) return (state.dealerIndex + 1) % state.players.length;
  return (state.dealerIndex + 2) % state.players.length;
}

function commit(players: Player[], index: number, amount: number): void {
  const p = players[index];
  if (!p) throw new Error(`Invalid player index ${index}`);
  const actual = Math.max(0, Math.min(amount, p.stack));
  p.stack -= actual;
  p.betThisRound += actual;
  p.committed += actual;
  if (p.stack === 0) p.allIn = true;
}

function stateLogPush(_players: Player[], _index: number, _amount: number, _label: string, _state: GameState): void {
  // Logging is handled by the caller with names; this is a no-op placeholder for clarity.
}

function nextOccupiedDealerIndex(state: GameState): number {
  const total = state.players.length;
  for (let step = 1; step <= total; step++) {
    const idx = (state.dealerIndex + step) % total;
    // Allow busted players to pass the button in a simple way? Keep them in seat order.
    // For now rotate through all seats.
    if (state.players[idx]) return idx;
  }
  return state.dealerIndex;
}

function assertCanStartHand(state: GameState): void {
  const withChips = state.players.filter((p) => p.stack > 0);
  if (withChips.length < 2) {
    throw new Error('Need at least 2 players with chips to start a hand');
  }
}

function validateConfig(config: GameConfig): void {
  if (!config.playerName.trim()) throw new Error('Player name is required');
  if (!Number.isInteger(config.botCount) || config.botCount < 1 || config.botCount > DEFAULT_CONFIG.maxBots) {
    throw new Error(`botCount must be an integer between 1 and ${DEFAULT_CONFIG.maxBots}`);
  }
  if (!Number.isInteger(config.startingStack) || config.startingStack <= 0) {
    throw new Error('startingStack must be a positive integer');
  }
  if (!Number.isInteger(config.smallBlind) || config.smallBlind <= 0) {
    throw new Error('smallBlind must be a positive integer');
  }
  if (!Number.isInteger(config.bigBlind) || config.bigBlind <= 0) {
    throw new Error('bigBlind must be a positive integer');
  }
  if (config.bigBlind < config.smallBlind) {
    throw new Error('bigBlind must be >= smallBlind');
  }
}

function normalizeIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

function clonePlayer(p: Player): Player {
  return { ...p, holeCards: p.holeCards.slice() };
}

function cardLabel(card: Card): string {
  const suit = { hearts: 'h', diamonds: 'd', clubs: 'c', spades: 's' }[card.suit];
  return `${card.rank}${suit}`;
}
