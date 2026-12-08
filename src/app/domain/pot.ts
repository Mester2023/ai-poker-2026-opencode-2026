export type PotKind = 'main' | 'side';

export interface Pot {
  amount: number;
  eligiblePlayerIds: string[];
  kind: PotKind;
}

export interface PotAward {
  playerId: string;
  amount: number;
  potKind: PotKind;
  /** Human-readable hand description for the winning hand (empty for uncontested). */
  handDescription: string;
}
