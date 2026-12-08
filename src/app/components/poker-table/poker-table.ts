import { Component, computed, input } from '@angular/core';
import type { GameState, Phase, Player } from '../../domain';
import { CommunityCardsComponent } from '../community-cards/community-cards';
import { PlayerSeatComponent } from '../player-seat/player-seat';
import { PotDisplayComponent } from '../pot-display/pot-display';

interface SeatView {
  player: Player;
  left: number;
  top: number;
  isActive: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  revealCards: boolean;
  isWinner: boolean;
}

const PHASE_LABELS: Record<Phase, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Showdown',
  complete: 'Hand complete',
};

@Component({
  selector: 'app-poker-table',
  imports: [CommunityCardsComponent, PlayerSeatComponent, PotDisplayComponent],
  templateUrl: './poker-table.html',
  styleUrl: './poker-table.css',
})
export class PokerTableComponent {
  readonly state = input.required<GameState>();

  readonly totalPot = computed(() => {
    const state = this.state();
    const pots = state.pots.reduce((sum, pot) => sum + pot.amount, 0);
    // Once a hand is over, current-round bets have already been awarded (uncontested
    // folds) or collected into pots (showdown), so don't double-count them.
    if (state.status !== 'playing') return pots;
    const inRound = state.players.reduce((sum, player) => sum + player.betThisRound, 0);
    return pots + inRound;
  });

  readonly phaseLabel = computed(() => PHASE_LABELS[this.state().phase]);

  readonly seats = computed<SeatView[]>(() => {
    const state = this.state();
    const total = state.players.length;
    const dealer = state.dealerIndex;
    const smallBlind = total === 2 ? dealer : (dealer + 1) % total;
    const bigBlind = total === 2 ? (dealer + 1) % total : (dealer + 2) % total;
    const handComplete = state.status === 'hand-complete';
    const winnerIds = new Set((state.winners ?? []).map((winner) => winner.playerId));

    return state.players.map((player, index) => {
      const point = seatPoint(index, total);
      return {
        player,
        left: point.left,
        top: point.top,
        isActive: state.status === 'playing' && state.activePlayerIndex === index,
        isDealer: index === dealer,
        isSmallBlind: index === smallBlind,
        isBigBlind: index === bigBlind,
        revealCards: player.kind === 'human' || (handComplete && !player.folded),
        isWinner: winnerIds.has(player.id),
      };
    });
  });
}

function seatPoint(index: number, total: number): { left: number; top: number } {
  if (total <= 1) return { left: 50, top: 82 };
  if (total === 2) {
    return index === 0 ? { left: 50, top: 86 } : { left: 50, top: 14 };
  }

  const angle = 90 + (index * 360) / total;
  const radians = (angle * Math.PI) / 180;
  return {
    left: clamp(50 + 40 * Math.cos(radians), 7, 93),
    top: clamp(50 + 38 * Math.sin(radians), 10, 90),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
