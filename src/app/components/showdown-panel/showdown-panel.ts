import { Component, computed, input, output } from '@angular/core';
import type { HandWinner, Player } from '../../domain';

@Component({
  selector: 'app-showdown-panel',
  templateUrl: './showdown-panel.html',
  styleUrl: './showdown-panel.css',
})
export class ShowdownPanelComponent {
  readonly winners = input<HandWinner[] | null>(null);
  readonly players = input<Player[]>([]);
  readonly canStartNext = input(false);

  readonly nextHand = output<void>();

  readonly awards = computed(() =>
    (this.winners() ?? []).map((winner) => ({
      ...winner,
      name: this.players().find((player) => player.id === winner.playerId)?.name ?? winner.playerId,
    })),
  );

  chips(value: number): string {
    return value.toLocaleString('en-US');
  }
}
