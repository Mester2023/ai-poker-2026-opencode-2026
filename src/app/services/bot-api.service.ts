import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import type {
  BotActionRequest,
  BotActionResponse,
  BotCommentaryRequest,
  BotCommentaryResponse,
  GameState,
  LegalAction,
  PlayerAction,
} from '../domain';

export interface BotApiError {
  message: string;
  status?: number;
  cause?: unknown;
}

@Injectable({ providedIn: 'root' })
export class BotApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/bot';

  getAction(state: GameState, playerId: string, legalActions: LegalAction[]): Observable<BotActionResponse> {
    const body: BotActionRequest = { state, playerId, legalActions };
    return this.http.post<BotActionResponse>(`${this.baseUrl}/action`, body).pipe(
      catchError((err: unknown) => throwError(() => normalizeBotApiError(err, 'Failed to get bot action'))),
    );
  }

  /**
   * Optional commentary endpoint placeholder. Backend may implement as JSON or streaming later.
   * UI can call this opportunistically; failures should be non-fatal.
   */
  getCommentary(state: GameState, lastAction?: PlayerAction): Observable<BotCommentaryResponse> {
    const body: BotCommentaryRequest = { state, lastAction };
    return this.http.post<BotCommentaryResponse>(`${this.baseUrl}/commentary`, body).pipe(
      catchError((err: unknown) => throwError(() => normalizeBotApiError(err, 'Failed to get bot commentary'))),
    );
  }
}

export function normalizeBotApiError(error: unknown, fallback: string): BotApiError {
  if (error instanceof HttpErrorResponse) {
    const serverMessage =
      typeof error.error === 'object' && error.error && 'message' in (error.error as Record<string, unknown>)
        ? String((error.error as Record<string, unknown>)['message'])
        : null;
    return {
      message: serverMessage || error.message || fallback,
      status: error.status,
      cause: error,
    };
  }
  if (error instanceof Error) return { message: error.message || fallback, cause: error };
  return { message: fallback, cause: error };
}
