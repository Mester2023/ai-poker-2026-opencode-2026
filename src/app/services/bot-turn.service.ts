import { Injectable, effect, inject, signal } from '@angular/core';
import type { GameState, LegalAction, Player, PlayerAction } from '../domain';
import { GameStore } from '../store/game.store';
import { BotApiService, normalizeBotApiError } from './bot-api.service';

/**
 * Drives AI turns: watches the store for an active bot, requests an action from the
 * backend, validates it, and applies it. Failures fall back to a deterministic move so
 * the table never stalls.
 *
 * Root-provided and started by TablePage. It intentionally lives outside the page so
 * navigating away (or refreshing mid-request) cannot produce duplicate dispatches.
 */
@Injectable({ providedIn: 'root' })
export class BotTurnService {
  private readonly store = inject(GameStore);
  private readonly botApi = inject(BotApiService);

  readonly inFlight = signal(false);
  readonly error = signal<string | null>(null);
  readonly commentary = signal<string | null>(null);

  private readonly enabled = signal(false);

  constructor() {
    effect(() => {
      if (!this.enabled()) return;

      const state = this.store.state();
      const active = this.store.activePlayer();
      if (!state || state.status !== 'playing' || !active || active.kind !== 'bot') return;
      if (state.pendingBotAction || this.inFlight()) return;

      this.requestAction(state, active);
    });
  }

  start(): void {
    if (this.enabled()) return;
    this.recoverResumeState();
    this.enabled.set(true);
  }

  clearError(): void {
    this.error.set(null);
  }

  clearCommentary(): void {
    this.commentary.set(null);
  }

  /**
   * After a refresh, a persisted `pendingBotAction` flag means a request was interrupted.
   * Clear the flag and re-trigger exactly one request through the effect above.
   */
  private recoverResumeState(): void {
    const state = this.store.state();
    if (!state || state.status !== 'playing') return;

    const resumeFlag = this.store.shouldTriggerBotActionOnResume();
    if (resumeFlag || state.pendingBotAction) {
      this.store.acknowledgeResumeBotAction();
      this.store.setBotActionPending(false);
    }
  }

  private requestAction(snapshot: GameState, active: Player): void {
    const legal = this.store.legalActions();

    this.inFlight.set(true);
    this.error.set(null);
    this.store.acknowledgeResumeBotAction();
    this.store.setBotActionPending(true);

    this.botApi.getAction(snapshot, active.id, legal).subscribe({
      next: (response) => {
        if (!this.isSameTurn(snapshot, active.id)) {
          this.finish();
          return;
        }

        const action = sanitizeBotAction(response.action, active.id, legal);
        try {
          if (action) {
            this.store.dispatch(action);
          } else {
            this.dispatchFallback(snapshot, active.id, legal);
          }
          const spokenAction = action ?? fallbackFor(legal, active.id);
          if (spokenAction) {
            this.commentary.set(
              `${active.name}: ${response.reason?.trim() || describeAction(spokenAction, snapshot)}`,
            );
          }
        } catch (error) {
          this.error.set(toMessage(error, 'Bot action was rejected — playing a safe fallback.'));
          this.dispatchFallback(snapshot, active.id, legal);
        }

        this.finish();
      },
      error: (error: unknown) => {
        if (!this.isSameTurn(snapshot, active.id)) {
          this.finish();
          return;
        }

        const apiError = normalizeBotApiError(error, 'Bot service unavailable');
        this.error.set(`${active.name} is offline — playing a safe fallback. (${apiError.message})`);
        this.dispatchFallback(snapshot, active.id, legal);
        this.finish();
      },
    });
  }

  private finish(): void {
    this.inFlight.set(false);
    this.store.setBotActionPending(false);
  }

  private dispatchFallback(snapshot: GameState, playerId: string, legal: LegalAction[]): void {
    if (!this.isSameTurn(snapshot, playerId)) return;
    const action = fallbackFor(legal, playerId);
    if (!action) return;

    try {
      this.store.dispatch(action);
    } catch (error) {
      this.error.set(toMessage(error, 'Could not apply a fallback bot action.'));
    }
  }

  private isSameTurn(snapshot: GameState, playerId: string): boolean {
    const current = this.store.state();
    if (!current || current.status !== 'playing' || current.handNumber !== snapshot.handNumber) {
      return false;
    }
    // A live request always owns the pending flag. If it was cleared (e.g. a brand-new
    // game replaced this one), ignore the late response rather than applying it.
    if (!current.pendingBotAction) return false;
    const active = current.players[current.activePlayerIndex];
    return active?.id === playerId;
  }
}

/**
 * Prefer check (safe), then fold, then call, then any other legal move.
 * Used only when the bot API fails or returns something unusable.
 */
function fallbackFor(legal: LegalAction[], playerId: string): PlayerAction | null {
  if (legal.length === 0) return null;

  const find = (type: PlayerAction['type']) => legal.find((entry) => entry.type === type);
  if (find('check')) return { playerId, type: 'check' };
  if (find('fold')) return { playerId, type: 'fold' };
  if (find('call')) return { playerId, type: 'call' };

  const allIn = find('all-in');
  if (allIn) return { playerId, type: 'all-in' };

  const bet = find('bet');
  if (bet) return { playerId, type: 'bet', amount: bet.minAmount ?? bet.maxAmount ?? 0 };

  const raise = find('raise');
  if (raise) return { playerId, type: 'raise', amount: raise.minAmount ?? raise.maxAmount ?? 0 };

  return null;
}

/** Clamp a backend response to the legal action set before handing it to the engine. */
function sanitizeBotAction(
  candidate: PlayerAction | undefined,
  playerId: string,
  legal: LegalAction[],
): PlayerAction | null {
  if (!candidate || !candidate.type) return null;

  const rule = legal.find((entry) => entry.type === candidate.type);
  if (!rule) return null;

  const action: PlayerAction = { playerId, type: candidate.type };

  if (candidate.type === 'bet' || candidate.type === 'raise') {
    const min = rule.minAmount ?? 0;
    const max = rule.maxAmount ?? min;
    const raw = Number.isFinite(candidate.amount) ? Math.round(candidate.amount as number) : min;
    action.amount = Math.min(max, Math.max(min, raw));
  }

  return action;
}

function describeAction(action: PlayerAction, state: GameState): string {
  const name = state.players.find((player) => player.id === action.playerId)?.name ?? 'Bot';

  switch (action.type) {
    case 'fold':
      return `${name} folds.`;
    case 'check':
      return `${name} checks.`;
    case 'call':
      return `${name} calls.`;
    case 'bet':
      return `${name} bets ${action.amount ?? ''}.`;
    case 'raise':
      return `${name} raises to ${action.amount ?? ''}.`;
    case 'all-in':
      return `${name} is all-in.`;
  }
}

function toMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
