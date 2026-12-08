import { Component, computed, input } from '@angular/core';
import type { GameStatus, Player } from '../../domain';

@Component({
  selector: 'app-turn-indicator',
  templateUrl: './turn-indicator.html',
  styleUrl: './turn-indicator.css',
})
export class TurnIndicatorComponent {
  readonly activePlayer = input<Player | null>(null);
  readonly status = input<GameStatus>('setup');
  readonly isHumanTurn = input(false);
  readonly pending = input(false);

  readonly tone = computed<'human' | 'bot' | 'complete' | 'idle'>(() => {
    if (this.status() === 'hand-complete') return 'complete';
    if (this.isHumanTurn()) return 'human';
    if (this.activePlayer()) return 'bot';
    return 'idle';
  });

  readonly message = computed(() => {
    if (this.status() === 'hand-complete') return 'Hand complete';
    if (this.status() === 'setup') return 'Waiting to start';
    if (this.isHumanTurn()) return 'Your turn — choose an action';
    const active = this.activePlayer();
    if (active) {
      return this.pending() ? `${active.name} is thinking…` : `${active.name} to act`;
    }
    return 'Dealing…';
  });
}
