import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_N8N_ACTIONS = new Set(['generate-plan', 'confirm-plan', 'ingest', 'ask']);
const DEFAULT_N8N_BASE = 'https://skipz07.app.n8n.cloud/webhook';

function resolveN8nBaseUrl(): string {
  const candidate = (process.env.N8N_BASE_URL || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\/+$/, '')
    .replace(/\/(generate-plan|confirm-plan|ingest|ask)$/i, '');
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:') {
        return candidate;
      }
    } catch {
      // Fall through to configured default
    }
  }
  return DEFAULT_N8N_BASE;
}

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower.startsWith('169.254.') ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(lower)
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const n8nBaseUrl = resolveN8nBaseUrl();

  /**
   * POST /api/n8n/:action
   * Proxies /generate-plan, /confirm-plan, /ingest, and /ask to the n8n Production webhook.
   * Forwards the user's Supabase access token in `Authorization: Bearer <token>`.
   * Preserves upstream 401/403 status codes and normalizes errors as `{ ok: false, error }`.
   */
  app.post('/api/n8n/:action', async (req, res) => {
    const action = String(req.params.action || '').trim();
    if (!ALLOWED_N8N_ACTIONS.has(action)) {
      res.status(400).json({ ok: false, error: 'Unsupported n8n endpoint.' });
      return;
    }

    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ') || authHeader.length <= 7) {
      res.status(401).json({ ok: false, error: 'Missing Supabase access token.' });
      return;
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(`${n8nBaseUrl}/${action}`);
    } catch {
      res.status(500).json({ ok: false, error: 'Invalid N8N_BASE_URL configuration.' });
      return;
    }

    if (targetUrl.protocol !== 'https:' || isDisallowedHost(targetUrl.hostname)) {
      res.status(400).json({ ok: false, error: 'Disallowed webhook target URL.' });
      return;
    }

    // Plan generation can take up to 30 seconds; allow 60s before timing out
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);

    try {
      const upstream = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify(req.body ?? {}),
        signal: controller.signal,
      });

      const rawText = await upstream.text();
      let parsed: Record<string, unknown> | null = null;
      if (rawText) {
        try {
          const json = JSON.parse(rawText);
          parsed =
            json && typeof json === 'object' && !Array.isArray(json)
              ? (json as Record<string, unknown>)
              : { ok: upstream.ok, data: json };
        } catch {
          parsed = { ok: upstream.ok, message: rawText };
        }
      }

      if (!upstream.ok) {
        const errMessage =
          (parsed && typeof parsed.error === 'string' && parsed.error) ||
          (parsed && typeof parsed.message === 'string' && parsed.message) ||
          (upstream.status === 403
            ? 'Not allowed'
            : upstream.status === 401
              ? 'Unauthorized'
              : `n8n /${action} failed with HTTP ${upstream.status}`);
        res.status(upstream.status).json({ ok: false, error: errMessage });
        return;
      }

      if (parsed && parsed.ok === false) {
        const errMessage =
          typeof parsed.error === 'string' && parsed.error
            ? parsed.error
            : `n8n /${action} returned an error.`;
        res.status(400).json({ ok: false, error: errMessage });
        return;
      }

      res.json(parsed ?? { ok: true });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        res.status(504).json({
          ok: false,
          error: 'The AI workflow timed out. Please try again in a moment.',
        });
        return;
      }
      console.error(`n8n proxy /${action} error:`, error);
      res.status(502).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Could not reach n8n backend.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TeamFlow AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TeamFlow AI server:', err);
  process.exit(1);
});
