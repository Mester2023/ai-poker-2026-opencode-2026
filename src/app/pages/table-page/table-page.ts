import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Phase, PlayerAction } from '../../domain';
import { BotTurnService } from '../../services/bot-turn.service';
import { GameStore } from '../../store/game.store';
import { ActionControlsComponent } from '../../components/action-controls/action-controls';
import { BotCommentaryComponent } from '../../components/bot-commentary/bot-commentary';
import { HandHistoryComponent } from '../../components/hand-history/hand-history';
import { PokerTableComponent } from '../../components/poker-table/poker-table';
import { ShowdownPanelComponent } from '../../components/showdown-panel/showdown-panel';
import { TurnIndicatorComponent } from '../../components/turn-indicator/turn-indicator';

const PHASE_LABELS: Record<Phase, string> = {
  preflop: 'Pre-flop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Showdown',
  complete: 'Hand complete',
};

@Component({
  selector: 'app-table-page',
  imports: [
    RouterLink,
    ActionControlsComponent,
    BotCommentaryComponent,
    HandHistoryComponent,
    PokerTableComponent,
    ShowdownPanelComponent,
    TurnIndicatorComponent,
  ],
  templateUrl: './table-page.html',
  styleUrl: './table-page.css',
})
export class TablePage {
  readonly store = inject(GameStore);
  readonly bots = inject(BotTurnService);
  private readonly router = inject(Router);

  readonly game = this.store.state;
  readonly humanId = computed(() => this.store.humanPlayer()?.id ?? '');
  readonly phaseLabel = computed(() => {
    const phase = this.store.phase();
    return phase ? PHASE_LABELS[phase] : '';
  });

  readonly actionsEnabled = computed(() => this.store.isHumanTurn() && this.store.status() === 'playing');

  constructor() {
    if (this.ensureLoaded()) {
      this.bots.start();
    }
  }

  onHumanAction(action: PlayerAction): void {
    this.bots.clearCommentary();
    this.bots.clearError();
    try {
      this.store.dispatch(action);
    } catch {
      // The store surfaces validation failures through its error signal.
    }
  }

  nextHand(): void {
    this.bots.clearCommentary();
    this.bots.clearError();
    try {
      this.store.nextHand();
    } catch {
      // The store surfaces the failure through its error signal.
    }
  }

  dismissErrors(): void {
    this.store.clearError();
    this.bots.clearError();
  }

  private ensureLoaded(): boolean {
    if (!this.store.state() && !this.store.resume()) {
      void this.router.navigate(['/setup'], { replaceUrl: true });
      return false;
    }

    const state = this.store.state();
    if (!state || state.status === 'setup') {
      void this.router.navigate(['/setup'], { replaceUrl: true });
      return false;
    }

    return true;
  }
}
