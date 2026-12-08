import { Component, computed, input } from '@angular/core';
import type { Card, Suit } from '../../domain';

const RANK_LABELS: Record<string, string> = {
  T: '10',
};

const SUIT_SYMBOLS: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

const SUIT_NAMES: Record<Suit, string> = {
  hearts: 'hearts',
  diamonds: 'diamonds',
  clubs: 'clubs',
  spades: 'spades',
};

@Component({
  selector: 'app-card',
  templateUrl: './card.html',
  styleUrl: './card.css',
})
export class CardComponent {
  readonly card = input<Card | null>(null);
  readonly faceDown = input(false);
  readonly size = input<'sm' | 'md'>('md');

  readonly rankLabel = computed(() => {
    const card = this.card();
    return card ? (RANK_LABELS[card.rank] ?? card.rank) : '';
  });

  readonly suitSymbol = computed(() => {
    const card = this.card();
    return card ? SUIT_SYMBOLS[card.suit] : '';
  });

  readonly isRed = computed(() => {
    const card = this.card();
    return card?.suit === 'hearts' || card?.suit === 'diamonds';
  });

  readonly ariaLabel = computed(() => {
    const card = this.card();
    if (this.faceDown()) return 'Face-down card';
    if (!card) return 'Empty card slot';
    return `${RANK_LABELS[card.rank] ?? card.rank} of ${SUIT_NAMES[card.suit]}`;
  });
}
