import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { GameConfig, GameState, LegalAction, Player, PlayerAction } from '../domain';
import { applyAction, createInitialState, getStateLegalActions, startHand } from '../engine';
import { PersistenceService } from '../services/persistence.service';

export interface GameStoreStatus {
  loading: boolean;
  error: string | null;
  lastSavedAt: string | null;
  resumedFromStorage: boolean;
  botActionPending: boolean;
}

const DEFAULT_GAME_CONFIG: GameConfig = {
  playerName: 'Player',
  botCount: 3,
  startingStack: 1000,
  smallBlind: 10,
  bigBlind: 20,
};

@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly persistence = inject(PersistenceService);

  readonly config = signal<GameConfig>({ ...DEFAULT_GAME_CONFIG });
  readonly state = signal<GameState | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly lastSavedAt = signal<string | null>(null);
  readonly resumedFromStorage = signal(false);

  /** Flag for UI/bot runner to trigger a bot action after resume (do not auto-double-apply). */
  readonly resumeNeedsBotAction = signal(false);

  readonly players = computed(() => this.state()?.players ?? []);
  readonly phase = computed(() => this.state()?.phase ?? null);
  readonly status = computed(() => this.state()?.status ?? 'setup');
  readonly handNumber = computed(() => this.state()?.handNumber ?? 0);
  readonly handHistory = computed(() => this.state()?.handHistory ?? []);
  readonly winners = computed(() => this.state()?.winners ?? null);
  readonly activePlayer = computed<Player | null>(() => {
    const s = this.state();
    if (!s || s.activePlayerIndex < 0) return null;
    return s.players[s.activePlayerIndex] ?? null;
  });
  readonly humanPlayer = computed<Player | null>(() => this.players().find((p) => p.kind === 'human') ?? null);
  readonly isHumanTurn = computed(() => this.activePlayer()?.kind === 'human');
  readonly isBotTurn = computed(() => this.activePlayer()?.kind === 'bot');
  readonly legalActions = computed<LegalAction[]>(() => {
    const s = this.state();
    if (!s) return [];
    return getStateLegalActions(s);
  });
  readonly canStartNextHand = computed(() => {
    const s = this.state();
    if (!s) return false;
    return s.status === 'hand-complete' && s.players.filter((p) => p.stack > 0).length >= 2;
  });
  readonly totalPot = computed(() => {
    const s = this.state();
    if (!s) return 0;
    const potSum = s.pots.reduce((sum, p) => sum + p.amount, 0);
    const inRound = s.players.reduce((sum, p) => sum + p.betThisRound, 0);
    return potSum + inRound;
  });
  readonly botActionPending = computed(() => this.state()?.pendingBotAction ?? false);
  readonly hasSavedGame = computed(() => this.state() !== null);

  readonly vm = computed<GameStoreStatus>(() => ({
    loading: this.loading(),
    error: this.error(),
    lastSavedAt: this.lastSavedAt(),
    resumedFromStorage: this.resumedFromStorage(),
    botActionPending: this.botActionPending(),
  }));

  constructor() {
    // Auto-persist every state transition.
    effect(() => {
      const current = this.state();
      if (!current) return;
      this.persistence.save(current);
      this.lastSavedAt.set(new Date().toISOString());
    });
  }

  initNewGame(config: GameConfig): void {
    this.loading.set(true);
    this.error.set(null);
    this.resumeNeedsBotAction.set(false);
    try {
      const normalized = normalizeConfig(config);
      this.config.set(normalized);
      const initial = createInitialState({ config: normalized });
      const started = startHand(initial);
      this.state.set(started);
      this.resumedFromStorage.set(false);
      this.syncResumeBotFlag(started);
    } catch (err) {
      this.error.set(toErrorMessage(err, 'Failed to start new game'));
      throw err;
    } finally {
      this.loading.set(false);
    }
  }

  dispatch(action: PlayerAction): void {
    const current = this.state();
    if (!current) {
      this.error.set('No active game');
      return;
    }
    this.error.set(null);
    try {
      const next = applyAction(current, action);
      this.state.set(next);
      this.syncResumeBotFlag(next);
    } catch (err) {
      const message = toErrorMessage(err, 'Invalid action');
      this.error.set(message);
      throw err;
    }
  }

  nextHand(): void {
    const current = this.state();
    if (!current) return;
    this.error.set(null);
    try {
      const next = startHand(current);
      this.state.set(next);
      this.syncResumeBotFlag(next);
    } catch (err) {
      const message = toErrorMessage(err, 'Failed to start next hand');
      this.error.set(message);
      throw err;
    }
  }

  resume(): boolean {
    this.loading.set(true);
    this.error.set(null);
    try {
      const loaded = this.persistence.load();
      if (!loaded) {
        this.resumedFromStorage.set(false);
        this.resumeNeedsBotAction.set(false);
        return false;
      }
      this.state.set(loaded);
      this.config.set(extractConfig(loaded));
      this.resumedFromStorage.set(true);
      this.syncResumeBotFlag(loaded);
      return true;
    } catch (err) {
      this.error.set(toErrorMessage(err, 'Failed to resume saved game'));
      this.persistence.clear();
      return false;
    } finally {
      this.loading.set(false);
    }
  }

  /** Mark that an async bot request is in-flight (persisted for refresh-safety). */
  setBotActionPending(pending: boolean): void {
    const current = this.state();
    if (!current) return;
    if (current.pendingBotAction === pending) return;
    this.state.set({ ...current, pendingBotAction: pending });
    // A pending request owns the resume flag; once it is cleared the resume trigger is spent.
    this.resumeNeedsBotAction.set(false);
  }

  /**
   * Acknowledge that the UI/bot-runner has seen the resume-pending flag.
   * The actual bot turn detection is based on state (active bot + pending flag).
   */
  acknowledgeResumeBotAction(): void {
    this.resumeNeedsBotAction.set(false);
  }

  clearError(): void {
    this.error.set(null);
  }

  clearSavedGame(): void {
    this.persistence.clear();
    this.lastSavedAt.set(null);
    this.resumedFromStorage.set(false);
    this.resumeNeedsBotAction.set(false);
  }

  newGameReset(config: GameConfig = this.config()): void {
    this.clearSavedGame();
    this.state.set(null);
    this.initNewGame(config);
  }

  /**
   * Used by bot runner after resume: if true, caller should request a bot action once.
   * It becomes false after `acknowledgeResumeBotAction()` or when a pending request is marked.
   */
  shouldTriggerBotActionOnResume(): boolean {
    const s = this.state();
    if (!s) return false;
    return this.resumeNeedsBotAction() && s.status === 'playing' && this.isBotTurn();
  }

  private syncResumeBotFlag(state: GameState): void {
    const needs =
      state.status === 'playing' &&
      state.pendingBotAction === true &&
      state.activePlayerIndex >= 0 &&
      state.players[state.activePlayerIndex]?.kind === 'bot';
    this.resumeNeedsBotAction.set(needs);
  }
}

function normalizeConfig(config: GameConfig): GameConfig {
  return {
    playerName: config.playerName.trim() || DEFAULT_GAME_CONFIG.playerName,
    botCount: clampInt(config.botCount, 1, 8),
    startingStack: Math.max(1, Math.floor(config.startingStack)),
    smallBlind: Math.max(1, Math.floor(config.smallBlind)),
    bigBlind: Math.max(1, Math.floor(config.bigBlind)),
  };
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function extractConfig(state: GameState): GameConfig {
  const human = state.players.find((p) => p.kind === 'human');
  return {
    playerName: human?.name ?? DEFAULT_GAME_CONFIG.playerName,
    botCount: Math.max(0, state.players.filter((p) => p.kind === 'bot').length),
    startingStack: DEFAULT_GAME_CONFIG.startingStack,
    smallBlind: state.smallBlind,
    bigBlind: state.bigBlind,
  };
}
