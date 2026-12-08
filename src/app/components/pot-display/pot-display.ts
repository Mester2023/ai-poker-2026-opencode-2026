import { Component, computed, input } from '@angular/core';
import type { Pot } from '../../domain';

@Component({
  selector: 'app-pot-display',
  templateUrl: './pot-display.html',
  styleUrl: './pot-display.css',
})
export class PotDisplayComponent {
  readonly pots = input<Pot[]>([]);
  readonly total = input(0);

  readonly collected = computed(() => this.pots().reduce((sum, pot) => sum + pot.amount, 0));
  readonly inRound = computed(() => Math.max(0, this.total() - this.collected()));
  readonly showBreakdown = computed(() => this.pots().length > 1 || this.pots().some((pot) => pot.kind === 'side'));

  chips(value: number): string {
    return value.toLocaleString('en-US');
  }
}
