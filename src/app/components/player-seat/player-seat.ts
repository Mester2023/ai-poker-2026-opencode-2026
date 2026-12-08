import { Component, computed, input } from '@angular/core';
import type { Player } from '../../domain';
import { CardComponent } from '../card/card';

@Component({
  selector: 'app-player-seat',
  imports: [CardComponent],
  templateUrl: './player-seat.html',
  styleUrl: './player-seat.css',
})
export class PlayerSeatComponent {
  readonly player = input.required<Player>();
  readonly isActive = input(false);
  readonly isDealer = input(false);
  readonly isSmallBlind = input(false);
  readonly isBigBlind = input(false);
  readonly revealCards = input(false);
  readonly isWinner = input(false);

  readonly isHuman = computed(() => this.player().kind === 'human');

  readonly stateLabel = computed(() => {
    const player = this.player();
    if (player.folded) return 'Folded';
    if (player.allIn) return 'All-in';
    return null;
  });

  chips(value: number): string {
    return value.toLocaleString('en-US');
  }
}
