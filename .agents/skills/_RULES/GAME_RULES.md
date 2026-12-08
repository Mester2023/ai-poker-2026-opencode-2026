
### CORE SETUP & COMPONENTS

1. Deck: Standard 52-card deck (no jokers). Must use an unbiased shuffle algorithm (e.g., Fisher-Yates).
2. Players: 2 to 9 players (Human vs. AI Bots).
3. Blinds & Dealer Button:
    • A Dealer Button (D) rotates clockwise after every hand.
	• Small Blind (SB): Player to the left of the Dealer posts a forced half-bet.
	• Big Blind (BB): Player to the left of the SB posts a forced full-bet.
	• Heads-Up (2 Players) Exception: The Dealer posts the Small Blind and acts first pre-flop; the opponent posts the Big Blind and acts first post-flop.

### GAME PHASES (BETTING ROUNDS)

1. Pre-Flop: Each player receives 2 private hole cards. Action starts to the left of the Big Blind.
2. The Flop: 1 card is burned (discarded), and 3 community cards are dealt face-up. Action starts with the first active player to the left of the Dealer.
3. The Turn: 1 card is burned, and a 4th community card is dealt face-up. Betting round repeats.
4. The River: 1 card is burned, and a 5th community card is dealt face-up. Final betting round repeats.
5. Showdown: If two or more players remain, they reveal their hole cards. The best 5-card hand (made from any combination of their 2 hole cards and 5 community cards) wins the pot.

### PLAYER ACTIONS

1. Fold: Discard hand and forfeit any claim to the current pot.
2. Check: Pass the action to the next player without betting (only valid if no bet has been made in the current round).
3. Call: Match the highest active bet in the current round.
4. Bet / Raise: Increase the current wager. A raise must be at least equal to the previous bet or raise size in that round (Minimum Raise rule).
5. All-In: Bet all remaining chips when a player cannot cover a full call or wants to wager their entire stack.

### HAND RANKINGS (HIGHEST TO LOWEST)

1. Royal Flush: A, K, Q, J, 10, all of the same suit.
2. Straight Flush: Five cards in numerical sequence, all of the same suit.
3. Four of a Kind: Four cards of the same rank.
4. Full House: Three of a kind plus a pair.
5. Flush: Any five cards of the same suit, not in sequence.
6. Straight: Five cards in numerical sequence, not of the same suit (Ace can be high A-K-Q-J-10 or low 5-4-3-2-A).
7. Three of a Kind: Three cards of the same rank.
8. Two Pair: Two different pairs.
9. One Pair: Two cards of the same rank.
10. High Card: Highest single card when no other hand is made.
11. Tie-Breakers (Kickers): If two players have the same hand rank, the highest unmatched card (kicker) wins. If all 5 best cards are identical, the pot is split equally.

### CRITICAL EDGE CASES (ESSENTIAL FOR BUG-FREE CODE)

1. Side Pots: If Player A goes All-In for $50, and Players B & C continue betting up to $200, Player A can only win $150 ($50 from each) in the Main Pot. The extra $300 ($150 each from B & C) goes into a separate Side Pot that only B and C can win.
2. Uncontested Pot: If all players fold except one, that remaining player wins the pot immediately without showing their cards.