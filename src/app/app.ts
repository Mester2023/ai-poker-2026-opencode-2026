import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { GameStore } from './store/game.store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly store = inject(GameStore);

  constructor() {
    // Attempt one automatic resume at startup so a refresh keeps the player in their game.
    if (!this.store.state()) {
      this.store.resume();
    }
  }
}
