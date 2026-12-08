import type { GameState, LegalAction, Player, PlayerAction } from '../domain';

export interface ApplyActionResult {
  state: GameState;
  action: PlayerAction;
}

export function getPlayerByIndex(state: GameState, index: number): Player {
  const player = state.players[index];
  if (!player) {
    throw new Error(`Player index out of range: ${index}`);
  }
  return player;
}

export function activePlayers(state: GameState): Player[] {
  return state.players.filter((p) => !p.folded);
}

export function playersInHand(state: GameState): Player[] {
  return state.players.filter((p) => !p.folded);
}

export function isBettingRoundComplete(state: GameState): boolean {
  const actionable = state.players.filter((p) => !p.folded && !p.allIn);
  if (actionable.length === 0) return true;

  const nonFolded = state.players.filter((p) => !p.folded);
  if (nonFolded.length <= 1) return true;

  // Everyone actionable must have matched current bet and have acted.
  return actionable.every(
    (p) => p.betThisRound === state.currentBet && state.actedPlayerIds.includes(p.id),
  );
}

export function nextActionableIndex(state: GameState, fromIndex: number): number {
  const total = state.players.length;
  if (total === 0) return -1;
  for (let step = 1; step <= total; step++) {
    const idx = (fromIndex + step) % total;
    const p = state.players[idx];
    if (!p.folded && !p.allIn) return idx;
  }
  return -1;
}

export function firstToActPostflop(state: GameState): number {
  // First active player left of dealer. Heads-up: dealer is SB, so left of dealer is BB.
  return nextActionableIndex(state, state.dealerIndex);
}

export function firstToActPreflop(state: GameState): number {
  // Preflop action starts left of BB. Heads-up exception:
  // dealer posts SB and acts first preflop.
  if (state.players.length === 2) {
    // Dealer is index 0 or 1 depending on dealerIndex; dealer acts first preflop.
    const dealer = state.players[state.dealerIndex];
    if (!dealer.folded && !dealer.allIn) return state.dealerIndex;
    return nextActionableIndex(state, state.dealerIndex);
  }
  const bbIndex = (state.dealerIndex + 2) % state.players.length;
  return nextActionableIndex(state, bbIndex);
}

/**
 * Compute legal actions for the current active player.
 * Amounts for bet/raise are expressed as the player's target betThisRound total.
 */
export function getLegalActions(state: GameState, playerId: string): LegalAction[] {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error(`Unknown player: ${playerId}`);
  if (player.folded || player.allIn) return [];
  if (state.activePlayerIndex < 0) return [];
  if (state.players[state.activePlayerIndex]?.id !== playerId) return [];

  const actions: LegalAction[] = [{ type: 'fold' }];
  const toCall = Math.max(0, state.currentBet - player.betThisRound);
  const maxTotal = player.betThisRound + player.stack; // max betThisRound target

  if (toCall === 0) {
    actions.push({ type: 'check' });
    // Bet (opening bet). Minimum is big blind, unless short-stacked.
    if (player.stack > 0) {
      const minBet = Math.min(state.bigBlind, maxTotal);
      actions.push({ type: 'bet', minAmount: minBet, maxAmount: maxTotal });
    }
  } else {
    // Call (may be all-in call for less)
    const callAmount = Math.min(toCall, player.stack);
    actions.push({ type: 'call', minAmount: callAmount, maxAmount: callAmount });

    // Raise if player has chips beyond the call amount.
    const remainingAfterCall = player.stack - toCall;
    if (remainingAfterCall > 0) {
      const minRaiseTarget = state.currentBet + state.minRaise;
      if (maxTotal <= state.currentBet) {
        // Can't raise at all (shouldn't happen given remainingAfterCall > 0, but be safe)
      } else if (maxTotal < minRaiseTarget) {
        // Can only do a short all-in raise (does NOT reopen action).
        actions.push({ type: 'raise', minAmount: maxTotal, maxAmount: maxTotal });
      } else {
        actions.push({ type: 'raise', minAmount: minRaiseTarget, maxAmount: maxTotal });
      }
    }
  }

  // All-in is always available when player has chips (convenience / explicit action).
  if (player.stack > 0) {
    actions.push({ type: 'all-in', minAmount: maxTotal, maxAmount: maxTotal });
  }

  // Deduplicate by type+amount range in a simple way (keep bet/raise distinct from all-in).
  return dedupeLegalActions(actions);
}

function dedupeLegalActions(actions: LegalAction[]): LegalAction[] {
  const seen = new Set<string>();
  const out: LegalAction[] = [];
  for (const a of actions) {
    const key = `${a.type}:${a.minAmount ?? ''}:${a.maxAmount ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

export function applyAction(state: GameState, action: PlayerAction): ApplyActionResult {
  const playerIndex = state.players.findIndex((p) => p.id === action.playerId);
  if (playerIndex < 0) throw new Error(`Unknown player: ${action.playerId}`);
  if (state.activePlayerIndex !== playerIndex) {
    throw new Error(`It is not ${action.playerId}'s turn`);
  }

  const player = state.players[playerIndex];
  if (player.folded || player.allIn) {
    throw new Error(`Player ${player.id} cannot act`);
  }

  const legal = getLegalActions(state, action.playerId);
  const legalType = legal.find((a) => a.type === action.type);
  if (!legalType) {
    throw new Error(`Illegal action ${action.type} for player ${player.id}`);
  }

  const players = state.players.map(clonePlayerLight);
  const p = players[playerIndex];
  let currentBet = state.currentBet;
  let minRaise = state.minRaise;
  let lastAggressorIndex = state.lastAggressorIndex;
  let actedPlayerIds = state.actedPlayerIds.slice();
  const handHistory = state.handHistory.slice();
  const toCall = Math.max(0, currentBet - p.betThisRound);

  const markActed = (): void => {
    if (!actedPlayerIds.includes(p.id)) actedPlayerIds.push(p.id);
  };

  const resetActedForRaise = (raiserId: string): void => {
    actedPlayerIds = [raiserId];
  };

  const commitChips = (amount: number): void => {
    if (amount < 0) throw new Error('Cannot commit negative chips');
    if (amount > p.stack) throw new Error('Cannot commit more than stack');
    p.stack -= amount;
    p.betThisRound += amount;
    p.committed += amount;
    if (p.stack === 0) p.allIn = true;
  };

  switch (action.type) {
    case 'fold': {
      p.folded = true;
      markActed();
      handHistory.push(`${p.name} folds`);
      break;
    }
    case 'check': {
      if (toCall !== 0) throw new Error('Cannot check when facing a bet');
      markActed();
      handHistory.push(`${p.name} checks`);
      break;
    }
    case 'call': {
      if (toCall <= 0) throw new Error('Nothing to call');
      const callAmount = Math.min(toCall, p.stack);
      commitChips(callAmount);
      markActed();
      handHistory.push(callAmount < toCall ? `${p.name} calls all-in (${callAmount})` : `${p.name} calls ${callAmount}`);
      break;
    }
    case 'bet': {
      if (toCall !== 0) throw new Error('Cannot bet when facing a bet; use raise');
      const target = requireAmount(action.amount, 'bet');
      validateAmountRange(target, legalType, 'bet');
      const delta = target - p.betThisRound;
      if (delta <= 0) throw new Error('Bet must be positive');
      commitChips(delta);
      currentBet = p.betThisRound;
      const isFullBet = p.betThisRound >= state.bigBlind;
      if (isFullBet) {
        minRaise = Math.max(state.bigBlind, p.betThisRound); // opening bet sets min raise size
        lastAggressorIndex = playerIndex;
        resetActedForRaise(p.id);
      } else {
        // Short all-in opening bet (stack < BB): does not reopen action.
        markActed();
      }
      handHistory.push(
        p.allIn
          ? `${p.name} bets ${target} (all-in${isFullBet ? '' : ', short'})`
          : `${p.name} bets ${target}`,
      );
      break;
    }
    case 'raise': {
      if (toCall <= 0) throw new Error('Cannot raise when there is no bet; use bet');
      const target = requireAmount(action.amount, 'raise');
      validateAmountRange(target, legalType, 'raise');
      const delta = target - p.betThisRound;
      if (delta <= 0) throw new Error('Raise must increase bet');
      const previousBet = currentBet;
      commitChips(delta);
      const newBet = p.betThisRound;
      const raiseSize = newBet - previousBet;
      const isFullRaise = raiseSize >= state.minRaise;
      currentBet = newBet;
      if (isFullRaise) {
        // Full raise: reopen action to other players.
        minRaise = raiseSize;
        lastAggressorIndex = playerIndex;
        resetActedForRaise(p.id);
      } else {
        // Short all-in raise: does NOT reopen action; only mark this player acted.
        markActed();
      }
      handHistory.push(
        p.allIn
          ? `${p.name} raises to ${newBet} (all-in${isFullRaise ? '' : ', short'})`
          : `${p.name} raises to ${newBet}`,
      );
      break;
    }
    case 'all-in': {
      const target = p.betThisRound + p.stack;
      if (target <= 0) throw new Error('No chips to go all-in');
      if (toCall === 0) {
        // Treat as bet (or shove) when no bet facing.
        const delta = target - p.betThisRound;
        commitChips(delta);
        const betSize = p.betThisRound;
        const isFullBet = betSize >= state.bigBlind;
        currentBet = p.betThisRound;
        if (isFullBet) {
          minRaise = Math.max(state.bigBlind, betSize);
          lastAggressorIndex = playerIndex;
          resetActedForRaise(p.id);
        } else {
          markActed();
        }
        handHistory.push(`${p.name} goes all-in (${betSize})`);
      } else if (target <= currentBet) {
        // All-in call (short).
        const delta = target - p.betThisRound;
        commitChips(delta);
        markActed();
        handHistory.push(`${p.name} calls all-in (${p.betThisRound})`);
      } else {
        // All-in raise.
        const previousBet = currentBet;
        const delta = target - p.betThisRound;
        commitChips(delta);
        const newBet = p.betThisRound;
        const raiseSize = newBet - previousBet;
        const isFullRaise = raiseSize >= state.minRaise;
        currentBet = newBet;
        if (isFullRaise) {
          minRaise = raiseSize;
          lastAggressorIndex = playerIndex;
          resetActedForRaise(p.id);
        } else {
          markActed();
        }
        handHistory.push(`${p.name} raises all-in to ${newBet}${isFullRaise ? '' : ' (short)'}`);
      }
      break;
    }
    default: {
      const _exhaustive: never = action.type;
      throw new Error(`Unhandled action type: ${_exhaustive}`);
    }
  }

  let nextState: GameState = {
    ...state,
    players,
    currentBet,
    minRaise,
    lastAggressorIndex,
    actedPlayerIds,
    handHistory,
  };

  // Advance active player pointer.
  if (isBettingRoundComplete(nextState)) {
    nextState = { ...nextState, activePlayerIndex: -1 };
  } else {
    nextState = { ...nextState, activePlayerIndex: nextActionableIndex(nextState, playerIndex) };
  }

  return { state: nextState, action: { ...action, amount: normalizedActionAmount(action, p) } };
}

function requireAmount(amount: number | undefined, action: string): number {
  if (amount === undefined || !Number.isFinite(amount)) {
    throw new Error(`Action ${action} requires a numeric amount`);
  }
  if (!Number.isInteger(amount)) {
    throw new Error(`Action ${action} amount must be an integer (chips)`);
  }
  return amount;
}

function validateAmountRange(amount: number, legal: LegalAction, action: string): void {
  if (legal.minAmount !== undefined && amount < legal.minAmount) {
    throw new Error(`${action} amount ${amount} is below minimum ${legal.minAmount}`);
  }
  if (legal.maxAmount !== undefined && amount > legal.maxAmount) {
    throw new Error(`${action} amount ${amount} is above maximum ${legal.maxAmount}`);
  }
}

function normalizedActionAmount(action: PlayerAction, playerAfter: Player): number | undefined {
  if (action.type === 'bet' || action.type === 'raise' || action.type === 'all-in' || action.type === 'call') {
    return playerAfter.betThisRound;
  }
  return undefined;
}

function clonePlayerLight(p: Player): Player {
  return { ...p, holeCards: p.holeCards.slice() };
}
