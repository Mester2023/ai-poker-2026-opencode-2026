import { Output, generateText } from 'ai';
import type { BotActionContext, BotActionResponse, PlayerAction } from '../contracts.js';
import { fallbackAction } from '../ai/fallback.js';
import { buildBotActionPrompt } from '../ai/prompts.js';
import { actionDecisionSchema } from '../ai/schemas.js';
import { AI_MODEL, AI_REQUEST_TIMEOUT_MS, getModel, hasAiGatewayCredentials } from '../ai/provider.js';
import { readJsonBody, sendError, sendJson, toErrorMessage } from '../http.js';
import {
  botActionRequestSchema,
  clampAction,
  normalizeBotActionRequest,
} from '../validation.js';
import type { IncomingMessage, ServerResponse } from 'node:http';

export async function handleBotAction(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let context: BotActionContext;

  try {
    const body = await readJsonBody(req);
    const parsed = botActionRequestSchema.safeParse(body);

    if (!parsed.success) {
      sendJson(res, 400, {
        message: 'Invalid bot action request',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    context = normalizeBotActionRequest(parsed.data);
  } catch (error) {
    const status = isHttpError(error) ? error.status : 400;
    sendError(res, status, toErrorMessage(error));
    return;
  }

  if (!hasAiGatewayCredentials) {
    sendJson(
      res,
      200,
      fallbackResponse(context, 'AI_GATEWAY_API_KEY is not configured; used deterministic fallback'),
    );
    return;
  }

  try {
    const { instructions, prompt } = buildBotActionPrompt(context);
    const { output } = await generateText({
      model: getModel(),
      instructions,
      prompt,
      output: Output.object({
        name: 'PokerAction',
        description: 'A legal Texas Hold\'em action for the active bot.',
        schema: actionDecisionSchema,
      }),
      temperature: 0.4,
      maxOutputTokens: 200,
      timeout: AI_REQUEST_TIMEOUT_MS,
    });

    const action = clampAction(context, output);
    if (!action) {
      sendJson(res, 200, fallbackResponse(context, 'AI returned an illegal action; used fallback'));
      return;
    }

    const response: BotActionResponse = {
      action,
      reason: output.reason,
      source: 'ai',
      model: AI_MODEL,
    };
    sendJson(res, 200, response);
  } catch (error) {
    console.error('[bot-action] AI request failed:', toErrorMessage(error));
    sendJson(res, 200, fallbackResponse(context, 'AI request failed; used deterministic fallback'));
  }
}

function fallbackResponse(context: BotActionContext, reason: string): BotActionResponse {
  const action: PlayerAction = fallbackAction(context);
  return {
    action,
    reason,
    source: 'fallback',
    model: AI_MODEL,
  };
}

function isHttpError(error: unknown): error is { status: number } {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number';
}
