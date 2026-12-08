import { Component, computed, input, linkedSignal, output } from '@angular/core';
import type { ActionType, LegalAction, PlayerAction } from '../../domain';

@Component({
  selector: 'app-action-controls',
  templateUrl: './action-controls.html',
  styleUrl: './action-controls.css',
})
export class ActionControlsComponent {
  readonly playerId = input.required<string>();
  readonly legalActions = input<LegalAction[]>([]);
  readonly disabled = input(false);

  readonly action = output<PlayerAction>();

  readonly wager = computed<LegalAction | null>(() => {
    const legal = this.legalActions();
    return legal.find((entry) => entry.type === 'bet') ?? legal.find((entry) => entry.type === 'raise') ?? null;
  });

  readonly wagerType = computed<'bet' | 'raise' | null>(() => {
    const wager = this.wager();
    if (wager?.type === 'bet') return 'bet';
    if (wager?.type === 'raise') return 'raise';
    return null;
  });

  readonly wagerLabel = computed(() => (this.wagerType() === 'raise' ? 'Raise to' : 'Bet'));

  readonly wagerAmount = linkedSignal({
    source: () => this.wager(),
    computation: (wager) => wager?.minAmount ?? 0,
  });

  readonly minAmount = computed(() => this.wager()?.minAmount ?? 0);
  readonly maxAmount = computed(() => this.wager()?.maxAmount ?? 0);
  readonly callAction = computed(() => this.legalActions().find((entry) => entry.type === 'call') ?? null);
  readonly allInAction = computed(() => this.legalActions().find((entry) => entry.type === 'all-in') ?? null);
  readonly sliderDisabled = computed(
    () => this.disabled() || this.minAmount() >= this.maxAmount() || this.maxAmount() <= 0,
  );

  has(type: ActionType): boolean {
    return this.legalActions().some((entry) => entry.type === type);
  }

  chips(value: number): string {
    return value.toLocaleString('en-US');
  }

  emitSimple(type: 'fold' | 'check' | 'all-in'): void {
    if (this.disabled() || !this.has(type)) return;
    this.action.emit({ playerId: this.playerId(), type });
  }

  emitCall(): void {
    const call = this.callAction();
    if (this.disabled() || !call) return;
    this.action.emit({ playerId: this.playerId(), type: 'call' });
  }

  emitWager(): void {
    const wager = this.wager();
    if (this.disabled() || !wager) return;
    const amount = this.clamp(this.wagerAmount());
    this.action.emit({ playerId: this.playerId(), type: wager.type, amount });
  }

  onAmountInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    this.wagerAmount.set(this.clamp(value));
  }

  private clamp(value: number): number {
    const min = this.minAmount();
    const max = this.maxAmount();
    if (max < min) return min;
    return Math.min(max, Math.max(min, Math.round(value)));
  }
}
