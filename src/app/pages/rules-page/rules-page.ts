import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RULES_SECTIONS } from './rules-content';

@Component({
  selector: 'app-rules-page',
  imports: [RouterLink],
  templateUrl: './rules-page.html',
  styleUrl: './rules-page.css',
})
export class RulesPage {
  readonly sections = RULES_SECTIONS;
}
