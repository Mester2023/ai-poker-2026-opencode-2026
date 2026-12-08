import { Component, input } from '@angular/core';
import type { Card } from '../../domain';
import { CardComponent } from '../card/card';

@Component({
  selector: 'app-community-cards',
  imports: [CardComponent],
  templateUrl: './community-cards.html',
  styleUrl: './community-cards.css',
})
export class CommunityCardsComponent {
  readonly cards = input<Card[]>([]);
  readonly slots = [0, 1, 2, 3, 4];
}
