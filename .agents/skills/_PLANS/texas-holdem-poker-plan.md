# Texas Hold’em Poker — Architecture & Implementation Plan

**Date:** 2026-12-08  
**Status:** ✅ Confirmed (do NOT execute unless user explicitly says so)  
**Rules source (canonical):** `.agents/skills/_RULES/`
- `GAME_RULES.md` — poker game rules
- `AGENT_RULES.md` — working/response rules for the agent

## 1. Goals / scope

Build a Texas Hold’em poker game (per `_RULES/GAME_RULES.md`) as an Angular + TypeScript app with a Node.js backend that uses the AI SDK for bot decisions.

- Players: 2–9 total (1 human + 1–8 AI bots).
- Full rules: 52-card deck (Fisher–Yates shuffle), dealer button rotation, SB/BB (heads-up exception), pre-flop/flop/turn/river/showdown, burn cards, fold/check/call/bet/raise/all-in, min-raise, hand rankings 1–10 with kickers/tie-breakers, side pots, uncontested pot.
- **Game resumes automatically after refresh** (confirmed).

## 2. Agent working rules (from `_RULES/AGENT_RULES.md`)

- **Responses:** emojis only; concise (unless user asks otherwise).
- **Planning mode:** ask clarifying questions; never assume design/tech stack/features; use deep-dive sub-agents for research and for reviewing plan aspects before presenting.
- **Change/edit mode (when execution is requested):** never implement features yourself when possible — use sub-agents; identify parallelizable changes and implement via sub-agents efficiently.
- **Execution gate:** plan is confirmed, but **no implementation unless the user explicitly says to execute**.

## 3. Confirmed decisions

- **No database.**
- **Rules storage/retrieval:**
  - `.agents/skills/_RULES/GAME_RULES.md` is the canonical human-readable game spec (versioned with code). (Root `GAME_RULES.md` may exist as a copy; `_RULES` folder is source of truth.)
  - Enforceable rules are encoded as typed TypeScript constants + deterministic engine logic (hand rankings, phase order, burn/deal sequence, min-raise, heads-up order, side-pot rules).
  - `/rules` route renders the rules in-app (static/bundled content) — no DB, no runtime external fetch.
- **Setup values** (player name, bot count, starting stack, blinds): held in-memory and mirrored to `sessionStorage` for prefill/resume.
- **Live game state:** authoritative in-memory Angular signal store, **auto-persisted to `sessionStorage`** on every state transition as a versioned snapshot (`{ version, savedAt, state }`) for refresh-resume.
- **Server/AI:** stateless Node.js API (no DB/session store). Client sends the public decision context per bot move.

## 4. Assumptions (confirm before execution)

1. **Mode:** local single-player (1 human + 1–8 AI bots), in-browser; no online multiplayer/accounts.
2. **AI SDK role:** AI SDK runs on a Node.js backend and powers bot action selection (and optional table commentary). The poker engine remains deterministic TypeScript (engine owns money/pot/rules). The LLM selects from *legal actions* only via structured output; server clamps/validates before returning.
3. **Runtime shape:** Angular SPA (frontend) + small Node.js API server (`server/`) using `ai` SDK. Angular calls `/api/*` (dev proxy).
4. **Provider/model:** Vercel AI Gateway (`provider/model` string) via `AI_GATEWAY_API_KEY`. Model selected from the current model catalog at implementation time (do not hardcode from memory; verify against bundled `ai` docs / model list per ai-sdk skill).
5. **Persistence:** in-memory + `sessionStorage` snapshot for auto-resume after refresh (no DB).
6. **Scope:** full Texas Hold’em per rules; no real money.

> If any assumption is wrong (e.g., fully client-side/no backend, deterministic-only bots, multiplayer, or different provider), adjust before implementation.

## 5. High-level architecture

```text
ai-poker-2026-opencode-2026/
  .agents/skills/_RULES/      # canonical rules (GAME_RULES.md, AGENT_RULES.md)
  .agents/skills/_PLANS/      # confirmed plans
  GAME_RULES.md               # (copy/reference)
  src/app/                    # Angular SPA (standalone, signals, strict TS)
    domain/                   # shared domain types/contracts
    engine/                   # pure deterministic poker engine (no Angular/AI)
    store/                    # GameStore (state, orchestration, persistence wiring)
    services/                 # BotApiService, PersistenceService
    pages/                    # routed pages
    components/               # presentational/interaction components
  server/                     # Node.js (TypeScript) API
    index.ts                  # server bootstrap
    routes/                   # /api/bot/action, /api/commentary
    ai/                       # provider, agent/prompt, schemas, fallbacks
  shared/ (or mirrored types) # request/response contracts used by both sides
```

**Separation of concerns**
- **Engine (pure TS, framework-agnostic):** all poker rules/math/state transitions. Fully unit-tested. No randomness except injected RNG; no UI/network.
- **AI layer (Node + `ai` SDK):** bot decision + optional commentary. Structured, schema-validated action output; server-side legality clamp; deterministic fallback on timeout/error.
- **UI (Angular):** renders state, captures human input, delegates to store/engine; never owns rules.
- **Persistence:** `PersistenceService` wraps `sessionStorage` (versioned JSON). Hydrates on startup; saves on every transition.

## 6. Domain model (core types)

```ts
type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
type Rank = '2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'T'|'J'|'Q'|'K'|'A';
interface Card { rank: Rank; suit: Suit; }

type PlayerKind = 'human' | 'bot';
interface Player {
  id: string; name: string; kind: PlayerKind; seat: number;
  stack: number; betThisRound: number; committed: number;
  folded: boolean; allIn: boolean; holeCards: Card[];
}

type Phase = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'complete';
type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all-in';
interface PlayerAction { playerId: string; type: ActionType; amount?: number; }

interface Pot { amount: number; eligiblePlayerIds: string[]; kind: 'main' | 'side'; }

interface GameConfig {
  playerName: string; botCount: number; startingStack: number;
  smallBlind: number; bigBlind: number;
}

interface GameState {
  version: number;
  handNumber: number;
  dealerIndex: number;
  phase: Phase;
  deck: Card[];
  communityCards: Card[];
  players: Player[];
  pots: Pot[];
  currentBet: number;
  minRaise: number;
  activePlayerIndex: number;
  lastAggressorIndex: number | null;
  smallBlind: number;
  bigBlind: number;
  handHistory: string[];
  winners: Array<{ playerId: string; amount: number; handDescription: string; potKind: 'main'|'side' }> | null;
  status: 'setup' | 'playing' | 'hand-complete';
  pendingBotAction: boolean;
}
```

(Exact shapes refined during implementation; contracts shared between client/server where appropriate.)

## 7. Engine design (rules mapping)

Pure, deterministic modules under `src/app/engine/`:

- **`deck.ts`** — build standard 52-card deck; **Fisher–Yates shuffle** with injectable RNG (for tests); `burn()`; `deal()`.
- **`hand-evaluator.ts`** — evaluate best 5-card hand from any 7 cards (2 hole + 5 community). Returns rank category (Royal Flush down to High Card) + kickers for tie-breaking. Compare hands; detect exact ties for split pots.
- **`pot-manager.ts`** — commit bets; create **main + side pots** when a player is all-in for less than the full call (cap main pot at all-in amount * eligible callers; excess to side pot(s); repeat for multiple all-ins). Award each pot only to eligible players. Handle **uncontested pot** (all others folded → award immediately, no showdown). Support split pots.
- **`betting-round.ts`** — compute legal actions based on state (fold/check/call/bet/raise/all-in). Enforce **min-raise** (>= previous bet/raise size in round; minimum = big blind). Track whether action is closed. Heads-up action order handling. *Proposed standard rule:* a short all-in raise does not reopen action unless it is a full raise (confirm).
- **`game-engine.ts`** — state machine / transition functions:
  1. **Init hand:** rotate dealer button (clockwise), reset hand state.
  2. **Blinds:** post SB/BB. **Heads-up exception:** dealer posts SB and acts first pre-flop; opponent posts BB and acts first post-flop.
  3. **Pre-flop:** deal 2 private hole cards each; action starts left of BB (heads-up exception applies).
  4. **Flop:** burn 1, deal 3 community cards face-up; betting starts left of dealer (first active).
  5. **Turn:** burn 1, deal 4th community card; betting round.
  6. **River:** burn 1, deal 5th community card; final betting round.
  7. **Showdown:** if >=2 players remain, evaluate best 5-of-7; award main/side pots to eligible winners; split on identical 5-card hands.
  8. **Complete:** mark hand complete; next hand rotates button.
  - **Uncontested pot:** if all but one fold at any point, award pot immediately (no showdown).
- **`rules.constants.ts`** — rank order, phase order, defaults (e.g. starting stack/blinds).

**Key edge-case handling**
- **Side pots:** for each all-in level, create a pot capped to that level across contributors; only contributors are eligible. Evaluate/showdown per pot.
- **Min-raise:** `minRaise = max(bigBlind, lastFullRaiseSize)`. Track last full raise size.
- **Heads-up:** dealer = SB acts first preflop; BB acts first postflop.
- **Ties/kickers:** compare ranked category then kickers in order; identical best 5 => split.
- **Odd chip (proposed):** award leftover odd chip to first winner left of dealer (standard). Confirm.
- **Determinism:** engine is pure/testable; RNG injected; AI never mutates state directly.

## 8. AI SDK (Node backend) plan

**Important:** verify all `ai` SDK APIs against the installed/bundled docs (`node_modules/ai/docs/`, `node_modules/ai/src/`) and current model catalog at implementation time. Do not rely on memory.

- **Provider/model:** Vercel AI Gateway via `AI_GATEWAY_API_KEY`; reference model as `provider/model`. Pick a current model from `https://ai-gateway.vercel.sh/v1/models` at implementation time.
- **Endpoints:**
  - `POST /api/bot/action` — returns a bot action.
    - Input: sanitized public decision context (phase, community cards, pots, current bet, min raise, player stacks/bets/statuses, bot hole cards, legal actions with min/max amounts, recent action summary). No hidden opponents' hole cards.
    - Output: structured `PlayerAction` (schema-validated, e.g. zod schema via AI SDK structured output / object generation per current docs).
    - Server validates action is legal and clamps amount; on invalid/timeout/error returns deterministic fallback (check if legal, else fold; conservative call optional).
  - `POST /api/commentary` (optional, streaming) — short dealer/bot table-talk for an action/showdown; streamed to UI (AI SDK text streaming per current docs).
- **Agent/tooling:** use AI SDK agent abstraction (e.g. `ToolLoopAgent` per current docs) for bot decisioning with read-only tools such as `getLegalActions` and `getPotOdds` (computed deterministically server-side) so the model is grounded. Agent must return a schema-constrained action.
- **Safety/fallback:** engine re-validates every action client-side before applying. Timeout and deterministic heuristic fallback ensure game never stalls.

## 9. Angular UI — routes, components, features

### Routes
- `/` — `HomePage` (intro, resume banner if saved game exists, start/setup CTA).
- `/setup` — `SetupPage` (reactive form: player name, bot count 1–8, starting stack, SB/BB).
- `/table` — `TablePage` (main game; redirects to setup/home if no valid state).
- `/rules` — `RulesPage` (renders game rules).
- `**` — redirect to `/`.

### Components (standalone)
- `AppComponent` (shell/nav/router-outlet)
- Pages: `HomePage`, `SetupPage`, `TablePage`, `RulesPage`
- Table/UI: `PokerTable`, `CommunityCards`, `Card`, `PlayerSeat`, `PotDisplay`, `ActionControls`, `HandHistory`, `ShowdownPanel`, `BotCommentary`, `TurnIndicator`

### Angular features (concrete, modern)
- Standalone components (no NgModules), `bootstrapApplication`.
- Signals for state (`signal`, `computed`, `effect`) in `GameStore`; `input()` / `output()` component APIs.
- New template control flow (`@if`, `@for`, `@switch`).
- `inject()`-based DI, `providedIn: 'root'` services.
- Angular Router with lazy-loaded page components + guard/redirect for missing state.
- Reactive Forms + validation for setup.
- `HttpClient` (fetch backend) for bot action; streaming handling for commentary.
- CSS transitions/Angular animations for dealing/win feedback (choose one consistent approach).
- Accessibility: keyboard-operable actions, ARIA labels, live region for turn/winner announcements, focus management.
- Strict TypeScript end-to-end.

### Services (frontend)
- `GameStore` — signal-based single source of truth; dispatches actions; triggers bot moves; coordinates persistence/restore.
- `GameEngineService` — wraps pure engine transitions.
- `BotApiService` — calls `/api/bot/action` and `/api/commentary`.
- `PersistenceService` — versioned `sessionStorage` save/load/clear/validate.

## 10. Data flow

1. **App init / resume:** `GameStore` attempts to load `sessionStorage` snapshot. Validate `version`/shape. If valid, hydrate state and resume at the exact phase/turn; else show Home/Setup.
2. **New game:** Setup form -> `GameStore.init(config)` -> engine shuffles deck (Fisher–Yates), seats players, posts blinds, deals hole cards -> state signal updates -> persist snapshot -> navigate to `/table`.
3. **Human turn:** engine computes legal actions -> `ActionControls` shows only legal options (min/max enforced) -> user acts -> `store.dispatch(action)` -> engine validates/applies -> state updates -> persist.
4. **Bot turn:** store detects active bot -> set pending indicator + persist -> `BotApiService.getAction(context)` -> server AI SDK returns structured legal action (or fallback) -> engine validates/applies -> clear pending -> persist.
5. **Phase transitions:** engine auto-advances when betting round completes: burn+deal board, reset round bets, set next actor (left of dealer postflop; heads-up rule). Persist each transition.
6. **End of hand / showdown:** on fold-out award uncontested pot immediately; otherwise evaluate hands per pot (side-pot aware), split ties, log winners -> show result -> “Next hand” rotates button, re-deals, keeps stacks -> persist.
7. **Commentary (optional):** stream from `/api/commentary` for last action; UI-only state.

**Resume safety notes**
- Snapshot includes full serializable `GameState` (deck remaining, hole cards, pots, bets, history, pending flag).
- On restore, recompute derived/legal actions from state (never trust stored derived values).
- If refreshed mid-bot-request, rehydrated state sees a bot turn pending and re-triggers the request with a guard to avoid double-apply.

## 11. Implementation steps (phased)

> Execute only when the user explicitly asks. During execution follow `_RULES/AGENT_RULES.md` (use sub-agents; parallelize independent work).

### Phase 0 — Confirm & scaffold (no gameplay yet)
- Confirm assumptions (AI role/provider, backend, resume behavior, rule clarifications).
- Clean the Angular app shell; add `server/` Node TS project; define shared types/contracts.
- Add npm scripts (`dev:client`, `dev:server`, `dev` concurrent, `build`, `test`); configure `/api` proxy.
- Install `ai` SDK (and provider packages only as needed) and read bundled docs/source for the installed version.

### Phase 1 — Domain & engine (deterministic, tested)
- Card/deck (Fisher–Yates) + tests.
- Hand evaluator (all 10 ranks, kickers, tie/split) + unit tests.
- Pot manager (main/side pots, uncontested, splits) + tests.
- Betting round (legal actions, min-raise, all-in, heads-up order) + tests.
- Game engine state machine (blinds, deal/burn, phases, showdown, rotation) + tests.

### Phase 2 — Persistence / resume
- `PersistenceService` (versioned sessionStorage snapshot, validate/migrate/clear).
- Wire auto-save into `GameStore`; hydrate on startup; resume flow.
- Handle pending-bot-turn restore guard.

### Phase 3 — Node backend + AI SDK
- Implement `/api/bot/action` with schema-validated structured output, legality clamp, timeout/fallback.
- Implement `/api/commentary` streaming endpoint.
- Configure AI Gateway model selection (env var, current model).

### Phase 4 — Angular UI
- Routes/shell/layout; Home/Setup/Rules pages.
- Table/seat/cards/pot/action-controls/history/showdown/commentary components.
- Wire `GameStore` signals + bot async flow + loading/error states.
- Next-hand flow and resume banner.

### Phase 5 — Polish & hardening
- Animations, responsive layout, accessibility pass.
- Side-pot/all-in UX clarity; hand history readability.
- Manual edge-case scenarios (heads-up, multi-way all-in side pots, split pot, min-raise reopen, refresh mid-hand).

### Phase 6 — Verification
- Typecheck and engine unit tests pass.
- `ng build` succeeds.
- Smoke-test full hand flows in browser (including refresh-resume).

## 12. Testing strategy

- **Unit tests (highest priority):** hand evaluator, pot/side-pot allocation, min-raise legality, heads-up order, showdown splits, deck shuffle determinism (injected RNG).
- **Engine scenario tests:** scripted action sequences covering side pots, uncontested pot, all-in short raise.
- **Manual/e2e smoke:** play full hands through UI; refresh during each phase and confirm resume.

## 13. Risks / open confirmations

- **AI latency/invalid output:** mitigated by structured output + server legality clamp + timeout + deterministic fallback.
- **Min-raise reopen rule (confirm):** standard — a short all-in raise does NOT reopen action unless it is a full raise.
- **Odd-chip split (confirm):** leftover odd chip goes to first winner left of dealer.
- **AI Gateway key/model (confirm):** `AI_GATEWAY_API_KEY` will be provided; model chosen from current catalog at implementation time.
- **“All features of Angular UI / AI SDK”:** mapped to concrete, meaningful features above; avoid forcing irrelevant features. Confirm scope.
- **Refresh-resume integrity:** sessionStorage is local/user-editable (acceptable for no-stakes local game); snapshot will be versioned/validated and safely reset on corruption.

## 14. Review checklist (approve before implementation)

- [x] Assumptions reviewed
- [x] No-DB + sessionStorage resume approach approved
- [x] Plan confirmed (no execution unless explicitly requested)
- [ ] Min-raise reopen rule confirmed
- [ ] Odd-chip split rule confirmed
- [ ] AI provider/key/model approach confirmed
- [ ] Scope of Angular/AI SDK features acceptable
- [ ] User explicitly requests execution

