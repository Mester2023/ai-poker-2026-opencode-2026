import { createGateway } from 'ai';

/**
 * AI Gateway model configuration.
 *
 * Model IDs are verified against the live catalog at implementation time:
 * https://ai-gateway.vercel.sh/v1/models
 *
 * `openai/gpt-5.6-luna` is a current, low-cost, fast model with
 * structured-output support. Override with `AI_MODEL` when desired.
 */
export const DEFAULT_AI_MODEL = 'openai/gpt-5.6-luna';

export const AI_MODEL = process.env.AI_MODEL?.trim() || DEFAULT_AI_MODEL;

const apiKey = process.env.AI_GATEWAY_API_KEY?.trim();

export const hasAiGatewayCredentials = Boolean(apiKey);

/** Gateway provider instance. Authentication falls back to the SDK defaults. */
export const aiGateway = createGateway(apiKey ? { apiKey } : {});

export function getModel() {
  return aiGateway(AI_MODEL);
}

/** Number of milliseconds allowed for a single AI request before fallback. */
export const AI_REQUEST_TIMEOUT_MS = parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, 12_000);

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}
