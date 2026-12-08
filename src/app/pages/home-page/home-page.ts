import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Phase } from '../../domain';
import { GameStore } from '../../store/game.store';

const PHASE_LABELS: Record<Phase, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Showdown',
  complete: 'Hand complete',
};

@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly store = inject(GameStore);
  private readonly router = inject(Router);

  readonly savedSummary = computed(() => {
    const state = this.store.state();
    if (!state) return null;
    return {
      name: this.store.humanPlayer()?.name ?? 'Player',
      hand: state.handNumber,
      phase: PHASE_LABELS[state.phase],
      stack: this.store.humanPlayer()?.stack ?? 0,
    };
  });

  constructor() {
    if (!this.store.state()) {
      this.store.resume();
    }
  }

  resumeGame(): void {
    if (!this.store.state() && !this.store.resume()) {
      void this.router.navigate(['/setup']);
      return;
    }
    void this.router.navigate(['/table']);
  }
}
