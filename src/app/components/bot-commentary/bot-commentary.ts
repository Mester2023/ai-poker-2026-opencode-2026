import { Component, input } from '@angular/core';

@Component({
  selector: 'app-bot-commentary',
  templateUrl: './bot-commentary.html',
  styleUrl: './bot-commentary.css',
})
export class BotCommentaryComponent {
  readonly text = input<string | null>(null);
}
