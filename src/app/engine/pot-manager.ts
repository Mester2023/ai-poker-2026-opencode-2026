import type { Player, Pot, PotAward } from '../domain';
import type { EvaluatedHand } from './hand-evaluator';
import { compareEvaluatedHands, describeHand } from './hand-evaluator';

export interface Contestant {
  playerId: string;
  hand: EvaluatedHand;
}

/**
 * Build pots from player commitments. Supports multiple all-ins (side pots).
 *
 * Standard approach:
 * - Take unique positive commitment levels from players who committed chips.
 * - For each level slice, every player who committed >= level contributes (level - prev).
 * - Eligible for that slice are players who contributed to it and have not folded.
 * - Consecutive slices with identical eligible sets are merged.
 */
export function buildPots(players: readonly Player[]): Pot[] {
  const levels = Array.from(
    new Set(players.map((p) => p.committed).filter((c) => c > 0)),
  ).sort((a, b) => a - b);

  if (levels.length === 0) return [];

  const pots: Pot[] = [];
  let prev = 0;

  for (const level of levels) {
    const contributors = players.filter((p) => p.committed >= level);
    const slice = (level - prev) * contributors.length;
    prev = level;
    if (slice <= 0) continue;

    const eligible = contributors.filter((p) => !p.folded).map((p) => p.id);
    // If no one is eligible (should not happen in real play), skip the slice.
    if (eligible.length === 0) continue;

    const last = pots[pots.length - 1];
    const sameEligible =
      last &&
      last.eligiblePlayerIds.length === eligible.length &&
      last.eligiblePlayerIds.every((id, i) => id === eligible[i]);

    if (sameEligible) {
      last.amount += slice;
    } else {
      pots.push({
        amount: slice,
        eligiblePlayerIds: eligible,
        kind: pots.length === 0 ? 'main' : 'side',
      });
    }
  }

  // Normalize kind: first pot is main, rest side.
  return pots.map((p, i) => ({ ...p, kind: i === 0 ? 'main' : 'side' }));
}

/**
 * Returns the list of player IDs still eligible to win (not folded).
 */
export function activePlayerIds(players: readonly Player[]): string[] {
  return players.filter((p) => !p.folded).map((p) => p.id);
}

/**
 * If exactly one player remains (all others folded), award the entire pot total to them.
 * Returns awards and the updated players (stack credited). Pure: clones players.
 */
export function awardUncontestedPot(
  players: readonly Player[],
): { players: Player[]; awards: PotAward[]; total: number } {
  const remaining = players.filter((p) => !p.folded);
  if (remaining.length !== 1) {
    throw new Error(`awardUncontestedPot requires exactly 1 remaining player, got ${remaining.length}`);
  }
  const winner = remaining[0];
  const total = players.reduce((sum, p) => sum + p.committed, 0);
  if (total === 0) {
    return { players: players.map(clonePlayer), awards: [], total: 0 };
  }
  const updated = players.map((p) =>
    p.id === winner.id ? { ...clonePlayer(p), stack: p.stack + total } : clonePlayer(p),
  );
  return {
    players: updated,
    total,
    awards: [
      {
        playerId: winner.id,
        amount: total,
        potKind: 'main',
        handDescription: 'Uncontested pot',
      },
    ],
  };
}

export function clonePlayer(player: Player): Player {
  return { ...player, holeCards: player.holeCards.slice() };
}

/**
 * Awards pots at showdown. Contestants must include all non-folded players who can show a hand.
 * - Evaluates per pot (only eligible contestants considered).
 * - Splits ties equally among winners.
 * - Odd chip(s) go to the first winner left of the dealer (by seat order starting after dealerIndex).
 */
export function awardPotsAtShowdown(
  players: readonly Player[],
  pots: readonly Pot[],
  contestants: readonly Contestant[],
  dealerIndex: number,
): { players: Player[]; awards: PotAward[] } {
  const updated = players.map(clonePlayer);
  const byId = new Map(updated.map((p) => [p.id, p]));
  const seatOrder = seatOrderStartingAfter(updated, dealerIndex);
  const awards: PotAward[] = [];

  for (const pot of pots) {
    if (pot.amount <= 0) continue;
    const eligible = contestants.filter((c) => pot.eligiblePlayerIds.includes(c.playerId));
    if (eligible.length === 0) continue;

    let best: EvaluatedHand | null = null;
    for (const c of eligible) {
      if (!best || compareEvaluatedHands(c.hand, best) > 0) {
        best = c.hand;
      }
    }
    if (!best) continue;

    const winners = eligible.filter((c) => compareEvaluatedHands(c.hand, best!) === 0);
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;

    // Deterministic order for odd-chip distribution: first winner left of dealer.
    const orderedWinnerIds = orderBySeat(winners.map((w) => w.playerId), seatOrder);

    for (const winnerId of orderedWinnerIds) {
      const p = byId.get(winnerId);
      if (!p) continue;
      let payout = share;
      if (remainder > 0) {
        payout += 1;
        remainder -= 1;
      }
      p.stack += payout;
      awards.push({
        playerId: winnerId,
        amount: payout,
        potKind: pot.kind,
        handDescription: describeHand(best),
      });
    }
  }

  return { players: updated, awards };
}

function seatOrderStartingAfter(players: readonly Player[], dealerIndex: number): string[] {
  if (players.length === 0) return [];
  const ordered: string[] = [];
  const total = players.length;
  for (let i = 1; i <= total; i++) {
    const idx = (dealerIndex + i) % total;
    ordered.push(players[idx].id);
  }
  return ordered;
}

function orderBySeat(playerIds: readonly string[], seatOrder: readonly string[]): string[] {
  const pos = new Map(seatOrder.map((id, i) => [id, i]));
  return playerIds.slice().sort((a, b) => (pos.get(a) ?? 999) - (pos.get(b) ?? 999));
}
