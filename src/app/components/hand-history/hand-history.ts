import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-hand-history',
  templateUrl: './hand-history.html',
  styleUrl: './hand-history.css',
})
export class HandHistoryComponent {
  readonly entries = input<string[]>([]);

  /** Show the latest 80 entries, newest first. */
  readonly visible = computed(() => this.entries().slice(-80).reverse());
}
