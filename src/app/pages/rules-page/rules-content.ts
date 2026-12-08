export interface RulesSection {
  title: string;
  intro?: string;
  items: string[];
}

export const RULES_SECTIONS: RulesSection[] = [
  {
    title: 'Table setup & components',
    items: [
      'A standard 52-card deck with no jokers is shuffled with an unbiased Fisher–Yates shuffle.',
      '2 to 9 players: one human and 1–8 AI bots. No real money is involved.',
      'The dealer button rotates clockwise after every hand.',
      'The small blind is posted by the player to the left of the dealer.',
      'The big blind is posted by the player to the left of the small blind.',
      'Heads-up exception: the dealer posts the small blind and acts first pre-flop; the other player acts first post-flop.',
    ],
  },
  {
    title: 'Game phases (betting rounds)',
    items: [
      'Pre-flop: each player receives 2 private hole cards. Action starts to the left of the big blind.',
      'The flop: 1 card is burned, then 3 community cards are dealt face-up. Action starts with the first active player to the left of the dealer.',
      'The turn: 1 card is burned, then a 4th community card is dealt face-up. Another betting round follows.',
      'The river: 1 card is burned, then a 5th community card is dealt face-up. The final betting round follows.',
      'Showdown: if two or more players remain, hole cards are revealed. The best 5-card hand from any combination of 2 hole cards and 5 community cards wins the pot.',
    ],
  },
  {
    title: 'Player actions',
    items: [
      'Fold: discard the hand and forfeit any claim to the current pot.',
      'Check: pass the action without betting, only when no bet has been made in the current round.',
      'Call: match the highest active bet in the current round.',
      'Bet / Raise: increase the wager. A raise must be at least equal to the previous bet or raise size in that round (minimum raise rule).',
      'All-in: wager every remaining chip, either as a full raise, a short call, or a short all-in raise.',
    ],
  },
  {
    title: 'Hand rankings (highest to lowest)',
    items: [
      'Royal Flush: A, K, Q, J, 10, all of the same suit.',
      'Straight Flush: five cards in sequence, all of the same suit.',
      'Four of a Kind: four cards of the same rank.',
      'Full House: three of a kind plus a pair.',
      'Flush: any five cards of the same suit, not in sequence.',
      'Straight: five cards in sequence, not all of the same suit. The ace can be high (A-K-Q-J-10) or low (5-4-3-2-A).',
      'Three of a Kind: three cards of the same rank.',
      'Two Pair: two different pairs.',
      'One Pair: two cards of the same rank.',
      'High Card: the highest single card when no other hand is made.',
    ],
  },
  {
    title: 'Tie-breakers & splits',
    intro:
      'When players share the same hand category, kickers decide the winner. If the five best cards are identical, the pot is split equally.',
    items: [
      'Compare the hand category first, then each kicker in descending order of significance.',
      'Identical best five-card hands split the pot. Any odd chip goes to the first winner left of the dealer.',
      'Side pots are split independently, so a player can win the main pot while another wins a side pot.',
    ],
  },
  {
    title: 'Critical edge cases',
    items: [
      'Side pots: if Player A is all-in for 50 while B and C continue to 200, A can only win the main pot (50 from each contributor). The extra 300 goes into a side pot that only B and C can win.',
      'Uncontested pot: if everyone folds except one player, that player wins the pot immediately without showing cards.',
      'A short all-in raise does not reopen the betting action unless it is a full raise.',
      'All-in players remain eligible for every pot they contributed to, but cannot act again in the hand.',
      'Busted players (zero chips) cannot start the next hand. The game ends when fewer than two players have chips.',
    ],
  },
  {
    title: 'Resume & fair play',
    items: [
      'The full game state is saved to this browser tab after every transition.',
      'Refreshing the page resumes the exact phase, turn, stacks, bets and board — including a bot turn that was in progress.',
      'Bots only choose from legal actions. If the AI service is unavailable, a safe deterministic fallback keeps the hand moving.',
      'This is a local, play-money game with no accounts or database.',
    ],
  },
];
