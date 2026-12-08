import { Injectable } from '@angular/core';
import type { GameState } from '../domain';

export const GAME_STATE_STORAGE_KEY = 'thp.game-state.v1';
export const GAME_STATE_SNAPSHOT_VERSION = 1;

export interface GameStateSnapshot {
  version: number;
  savedAt: string;
  state: GameState;
}

@Injectable({ providedIn: 'root' })
export class PersistenceService {
  private readonly key = GAME_STATE_STORAGE_KEY;

  save(state: GameState): void {
    const storage = this.getStorage();
    if (!storage) return;
    const snapshot: GameStateSnapshot = {
      version: GAME_STATE_SNAPSHOT_VERSION,
      savedAt: new Date().toISOString(),
      state,
    };
    try {
      storage.setItem(this.key, JSON.stringify(snapshot));
    } catch {
      // Ignore quota/serialization errors; gameplay can continue in-memory.
    }
  }

  load(): GameState | null {
    const storage = this.getStorage();
    if (!storage) return null;
    const raw = storage.getItem(this.key);
    if (!raw) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidSnapshot(parsed)) {
        this.clear(storage);
        return null;
      }
      return parsed.state;
    } catch {
      this.clear(storage);
      return null;
    }
  }

  clear(storageArg?: Storage | null): void {
    const storage = storageArg ?? this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(this.key);
    } catch {
      // ignore
    }
  }

  hasSavedGame(): boolean {
    return this.load() !== null;
  }

  private getStorage(): Storage | null {
    try {
      if (typeof sessionStorage === 'undefined') return null;
      return sessionStorage;
    } catch {
      return null;
    }
  }
}

function isValidSnapshot(value: unknown): value is GameStateSnapshot {
  if (!isRecord(value)) return false;
  if (value['version'] !== GAME_STATE_SNAPSHOT_VERSION) return false;
  if (typeof value['savedAt'] !== 'string' || Number.isNaN(Date.parse(value['savedAt']))) return false;
  if (!isValidGameState(value['state'])) return false;
  // Ensure embedded version is compatible.
  if (value['state'].version !== GAME_STATE_SNAPSHOT_VERSION) return false;
  return true;
}

export function isValidGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;

  const v = value;
  if (v['version'] !== GAME_STATE_SNAPSHOT_VERSION) return false;
  if (!isNonNegativeInt(v['handNumber'])) return false;
  if (!isNonNegativeInt(v['dealerIndex'])) return false;
  if (!isPhase(v['phase'])) return false;
  if (!isArray(v['deck']) || !v['deck'].every(isValidCard)) return false;
  if (!isArray(v['communityCards']) || !v['communityCards'].every(isValidCard)) return false;
  if (!isArray(v['players']) || v['players'].length < 2 || !v['players'].every(isValidPlayer)) return false;
  if (!isArray(v['pots']) || !v['pots'].every(isValidPot)) return false;
  if (!isFiniteNumber(v['currentBet']) || v['currentBet'] < 0) return false;
  if (!isFiniteNumber(v['minRaise']) || v['minRaise'] < 0) return false;
  if (!isInt(v['activePlayerIndex']) || v['activePlayerIndex'] < -1) return false;
  if (!(v['lastAggressorIndex'] === null || (isInt(v['lastAggressorIndex']) && v['lastAggressorIndex'] >= -1))) {
    return false;
  }
  if (!isArray(v['actedPlayerIds']) || !v['actedPlayerIds'].every((x) => typeof x === 'string')) return false;
  if (!isNonNegativeInt(v['smallBlind'])) return false;
  if (!isNonNegativeInt(v['bigBlind'])) return false;
  if (v['bigBlind'] < v['smallBlind']) return false;
  if (!isArray(v['handHistory']) || !v['handHistory'].every((x) => typeof x === 'string')) return false;
  if (!(v['winners'] === null || (isArray(v['winners']) && v['winners'].every(isValidWinner)))) return false;
  if (!isStatus(v['status'])) return false;
  if (typeof v['pendingBotAction'] !== 'boolean') return false;

  // basic referential sanity
  const playerIds = new Set<string>();
  for (const p of v['players'] as Array<Record<string, unknown>>) {
    const id = p['id'] as string;
    if (playerIds.has(id)) return false;
    playerIds.add(id);
  }
  if (v['activePlayerIndex'] >= (v['players'] as unknown[]).length) return false;
  for (const pot of v['pots'] as Array<Record<string, unknown>>) {
    const ids = pot['eligiblePlayerIds'] as unknown[];
    if (!ids.every((id) => typeof id === 'string' && playerIds.has(id))) return false;
  }
  if (v['winners'] !== null) {
    for (const w of v['winners'] as Array<Record<string, unknown>>) {
      if (!playerIds.has(w['playerId'] as string)) return false;
    }
  }

  return true;
}

function isValidCard(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return isRank(value['rank']) && isSuit(value['suit']);
}

function isValidPlayer(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    typeof value['name'] === 'string' &&
    (value['kind'] === 'human' || value['kind'] === 'bot') &&
    isNonNegativeInt(value['seat']) &&
    isFiniteNumber(value['stack']) &&
    value['stack'] >= 0 &&
    isFiniteNumber(value['betThisRound']) &&
    value['betThisRound'] >= 0 &&
    isFiniteNumber(value['committed']) &&
    value['committed'] >= 0 &&
    typeof value['folded'] === 'boolean' &&
    typeof value['allIn'] === 'boolean' &&
    isArray(value['holeCards']) &&
    value['holeCards'].every(isValidCard)
  );
}

function isValidPot(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value['amount']) &&
    value['amount'] >= 0 &&
    isArray(value['eligiblePlayerIds']) &&
    value['eligiblePlayerIds'].every((x) => typeof x === 'string') &&
    (value['kind'] === 'main' || value['kind'] === 'side')
  );
}

function isValidWinner(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    typeof value['playerId'] === 'string' &&
    isFiniteNumber(value['amount']) &&
    value['amount'] >= 0 &&
    typeof value['handDescription'] === 'string' &&
    (value['potKind'] === 'main' || value['potKind'] === 'side')
  );
}

function isPhase(value: unknown): boolean {
  return (
    value === 'preflop' ||
    value === 'flop' ||
    value === 'turn' ||
    value === 'river' ||
    value === 'showdown' ||
    value === 'complete'
  );
}

function isStatus(value: unknown): boolean {
  return value === 'setup' || value === 'playing' || value === 'hand-complete';
}

function isSuit(value: unknown): boolean {
  return value === 'hearts' || value === 'diamonds' || value === 'clubs' || value === 'spades';
}

function isRank(value: unknown): boolean {
  return (
    value === '2' ||
    value === '3' ||
    value === '4' ||
    value === '5' ||
    value === '6' ||
    value === '7' ||
    value === '8' ||
    value === '9' ||
    value === 'T' ||
    value === 'J' ||
    value === 'Q' ||
    value === 'K' ||
    value === 'A'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isInt(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return isInt(value) && value >= 0;
}
