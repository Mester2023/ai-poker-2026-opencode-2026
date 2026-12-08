import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AI_MODEL, hasAiGatewayCredentials } from './ai/provider.js';
import { sendJson, toErrorMessage } from './http.js';
import { handleBotAction } from './routes/bot-action.js';
import { handleCommentary } from './routes/commentary.js';

const PORT = parsePort(process.env.PORT, 3001);

const server = createServer(async (req, res) => {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  try {
    if (url.pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, {
        status: 'ok',
        aiConfigured: hasAiGatewayCredentials,
        model: AI_MODEL,
      });
      return;
    }

    if (url.pathname === '/api/bot/action' && req.method === 'POST') {
      await handleBotAction(req, res);
      return;
    }

    // `/api/bot/commentary` is the alias used by the Angular BotApiService.
    if (
      (url.pathname === '/api/commentary' || url.pathname === '/api/bot/commentary') &&
      req.method === 'POST'
    ) {
      await handleCommentary(req, res);
      return;
    }

    sendJson(res, 404, { message: `Not found: ${req.method} ${url.pathname}` });
  } catch (error) {
    console.error('[server] Unhandled request error:', toErrorMessage(error));
    if (!res.headersSent) {
      sendJson(res, 500, { message: 'Internal server error' });
    } else {
      res.end();
    }
  }
});

server.listen(PORT, () => {
  console.log(`[server] Poker API listening on http://localhost:${PORT}`);
  console.log(
    `[server] AI model: ${AI_MODEL}${hasAiGatewayCredentials ? '' : ' (fallback-only: set AI_GATEWAY_API_KEY)'}`,
  );
});

function applyCors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  if (origin && isLocalOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
}

function isLocalOrigin(origin: string): boolean {
  try {
    const { hostname, protocol } = new URL(origin);
    return (
      (protocol === 'http:' || protocol === 'https:') &&
      (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1')
    );
  } catch {
    return false;
  }
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : fallback;
}
