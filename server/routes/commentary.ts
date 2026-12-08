import { streamText } from 'ai';
import type { BotCommentaryContext, BotCommentaryResponse } from '../contracts.js';
import { fallbackCommentary } from '../ai/fallback.js';
import { buildCommentaryPrompt } from '../ai/prompts.js';
import { AI_MODEL, AI_REQUEST_TIMEOUT_MS, getModel, hasAiGatewayCredentials } from '../ai/provider.js';
import { readJsonBody, sendError, sendJson, toErrorMessage } from '../http.js';
import {
  botCommentaryRequestSchema,
  normalizeCommentaryRequest,
} from '../validation.js';
import type { IncomingMessage, ServerResponse } from 'node:http';

const STREAM_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  'X-Accel-Buffering': 'no',
} as const;

export async function handleCommentary(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let context: BotCommentaryContext;
  let wantsStream = false;

  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const accept = (req.headers.accept ?? '').trim().toLowerCase();
    const startsWithPlainText = accept.startsWith('text/plain');
    wantsStream =
      url.searchParams.get('stream') === '1' ||
      url.searchParams.get('stream') === 'true' ||
      startsWithPlainText ||
      accept.includes('text/event-stream');

    const body = await readJsonBody(req);
    const parsed = botCommentaryRequestSchema.safeParse(body);

    if (!parsed.success) {
      sendJson(res, 400, {
        message: 'Invalid commentary request',
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    context = normalizeCommentaryRequest(parsed.data);
  } catch (error) {
    const status = isHttpError(error) ? error.status : 400;
    sendError(res, status, toErrorMessage(error));
    return;
  }

  const fallbackText = fallbackCommentary(context);

  if (!hasAiGatewayCredentials) {
    sendCommentary(res, wantsStream, fallbackText, 'fallback');
    return;
  }

  try {
    const { instructions, prompt } = buildCommentaryPrompt(context);
    const result = streamText({
      model: getModel(),
      instructions,
      prompt,
      temperature: 0.8,
      maxOutputTokens: 80,
      timeout: AI_REQUEST_TIMEOUT_MS,
      onError({ error }) {
        console.error('[commentary] AI stream error:', toErrorMessage(error));
      },
    });

    if (!wantsStream) {
      let text = '';
      for await (const chunk of result.textStream) {
        text += chunk;
      }
      sendCommentary(res, false, text.trim() || fallbackText, text.trim() ? 'ai' : 'fallback');
      return;
    }

    res.writeHead(200, STREAM_HEADERS);
    let wroteText = false;
    try {
      for await (const chunk of result.textStream) {
        if (!chunk) continue;
        wroteText = true;
        res.write(chunk);
      }
      if (!wroteText) {
        res.write(fallbackText);
      }
    } catch (error) {
      console.error('[commentary] streaming failed:', toErrorMessage(error));
      if (!wroteText) res.write(fallbackText);
    }
    res.end();
  } catch (error) {
    console.error('[commentary] AI request failed:', toErrorMessage(error));
    sendCommentary(res, wantsStream, fallbackText, 'fallback');
  }
}

function sendCommentary(
  res: ServerResponse,
  stream: boolean,
  text: string,
  source: BotCommentaryResponse['source'],
): void {
  if (stream) {
    if (res.headersSent) {
      res.end();
      return;
    }
    res.writeHead(200, STREAM_HEADERS);
    res.end(text);
    return;
  }

  const response: BotCommentaryResponse = {
    text,
    source,
    model: AI_MODEL,
  };
  sendJson(res, 200, response);
}

function isHttpError(error: unknown): error is { status: number } {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number';
}
