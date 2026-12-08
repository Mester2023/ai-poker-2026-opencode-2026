import type { GameConfig } from './state';

export function isValidGameConfig(value: unknown): value is GameConfig {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['playerName'] === 'string' &&
    typeof v['botCount'] === 'number' &&
    typeof v['startingStack'] === 'number' &&
    typeof v['smallBlind'] === 'number' &&
    typeof v['bigBlind'] === 'number'
  );
}
