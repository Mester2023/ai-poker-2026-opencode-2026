export type Phase = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'complete';

export type GameStatus = 'setup' | 'playing' | 'hand-complete';

export interface HandWinner {
  playerId: string;
  amount: number;
  handDescription: string;
  potKind: 'main' | 'side';
}
