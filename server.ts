import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// SSE clients for real-time webhook commit & activity pushes
const sseClients = new Set<express.Response>();

function broadcastEvent(event: string, payload: unknown) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

function chunkText(text: string, chunkSize = 900, overlap = 150): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const breakPoint = cleaned.lastIndexOf('\n', end);
      const spacePoint = cleaned.lastIndexOf(' ', end);
      if (breakPoint > start + chunkSize * 0.55) {
        end = breakPoint;
      } else if (spacePoint > start + chunkSize * 0.55) {
        end = spacePoint;
      }
    }
    const piece = cleaned.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

interface IncomingChunk {
  sourceName: string;
  chunkIndex: number;
  content: string;
}

function retrieveTopChunks(query: string, chunks: IncomingChunk[], limit = 6): IncomingChunk[] {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return chunks.slice(0, limit);

  const scored = chunks.map((chunk) => {
    const contentLower = chunk.content.toLowerCase();
    const chunkTokens = new Set(tokenize(chunk.content));
    let score = 0;
    for (const token of queryTokens) {
      if (chunkTokens.has(token)) score += 3;
      else if (contentLower.includes(token)) score += 1.5;
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((item) => item.score > 0).slice(0, limit).map((item) => item.chunk);
  return top.length > 0 ? top : chunks.slice(0, Math.min(3, chunks.length));
}

function verifyGithubSignature(rawBody: Buffer, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function parseTaskCode(message: string): string | null {
  const match = message.match(/TASK-(\d+)/i);
  if (!match) return null;
  const numeric = match[1].padStart(2, '0');
  return `TASK-${numeric}`;
}

async function startServer() {
  const app = express();

  // Raw body middleware strictly for GitHub webhook signature verification
  app.post(
    '/api/webhooks/github',
    express.raw({ type: 'application/json', limit: '2mb' }),
    (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
        const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;
        if (webhookSecret) {
          const signature = req.header('x-hub-signature-256');
          if (!verifyGithubSignature(rawBody, signature, webhookSecret)) {
            res.status(401).json({ error: 'Invalid X-Hub-Signature-256 signature.' });
            return;
          }
        }

        const payload = JSON.parse(rawBody.toString('utf8'));
        const repoFullName: string = payload?.repository?.full_name ?? '';
        const commits = Array.isArray(payload?.commits) ? payload.commits : [];

        const processed = commits.map((commit: Record<string, unknown>) => {
          const message = typeof commit.message === 'string' ? commit.message : '';
          const taskCode = parseTaskCode(message);
          const authorObj = commit.author as Record<string, unknown> | undefined;
          const author =
            (typeof authorObj?.name === 'string' && authorObj.name) ||
            (typeof authorObj?.username === 'string' && authorObj.username) ||
            'GitHub Contributor';
          const sha = typeof commit.id === 'string' ? commit.id : crypto.randomBytes(6).toString('hex');
          const commitUrl =
            typeof commit.url === 'string' && /^https?:\/\//i.test(commit.url)
              ? commit.url
              : `https://github.com/${repoFullName}/commit/${sha}`;
          const committedAt =
            typeof commit.timestamp === 'string' ? commit.timestamp : new Date().toISOString();

          return {
            repoFullName,
            githubSha: sha,
            author,
            message,
            commitUrl,
            committedAt,
            taskCode,
          };
        });

        for (const item of processed) {
          broadcastEvent('github_commit', item);
        }

        res.json({
          ok: true,
          processedCount: processed.length,
          commits: processed,
        });
      } catch (err) {
        console.error('GitHub webhook processing error:', err);
        res.status(400).json({ error: 'Invalid GitHub webhook payload.' });
      }
    },
  );

  // Standard JSON parser for all other API routes
  app.use(express.json({ limit: '12mb' }));

  // Live Server-Sent Events stream for real-time updates
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write('event: connected\ndata: {"status":"ok"}\n\n');
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // POST /api/n8n/:action — Proxies authenticated requests to n8n Production webhooks with user's Supabase JWT
  const ALLOWED_N8N_ACTIONS = new Set(['generate-plan', 'confirm-plan', 'ingest', 'ask']);
  const DEFAULT_N8N_BASE = 'https://skipz07.app.n8n.cloud/webhook';
  const rawN8nBase = (() => {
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
        // Fall through to default
      }
    }
    return DEFAULT_N8N_BASE;
  })();

  app.post('/api/n8n/:action', async (req, res) => {
    try {
      const action = String(req.params.action || '').trim();
      if (!ALLOWED_N8N_ACTIONS.has(action)) {
        res.status(400).json({ error: 'Unsupported n8n webhook endpoint.' });
        return;
      }

      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Supabase JWT in Authorization header.' });
        return;
      }

      const targetUrl = new URL(`${rawN8nBase}/${action}`);
      if (targetUrl.protocol !== 'https:') {
        res.status(400).json({ error: 'Configured N8N_BASE_URL must use HTTPS.' });
        return;
      }
      const hostLower = targetUrl.hostname.toLowerCase();
      if (
        hostLower === 'localhost' ||
        hostLower === '127.0.0.1' ||
        hostLower === '::1' ||
        hostLower.startsWith('169.254.') ||
        hostLower.startsWith('10.') ||
        hostLower.startsWith('192.168.')
      ) {
        res.status(400).json({ error: 'Disallowed webhook target host.' });
        return;
      }

      const upstream = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify(req.body ?? {}),
      });

      const contentType = upstream.headers.get('content-type') || '';
      const rawText = await upstream.text();
      let parsed: unknown = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { message: rawText };
        }
      }

      if (!upstream.ok) {
        const errMsg =
          (parsed && typeof parsed === 'object' && 'error' in parsed && String((parsed as Record<string, unknown>).error)) ||
          (parsed && typeof parsed === 'object' && 'message' in parsed && String((parsed as Record<string, unknown>).message)) ||
          `n8n webhook /${action} returned HTTP ${upstream.status}`;
        res.status(upstream.status).json({ error: errMsg });
        return;
      }

      if (contentType.includes('application/json') || parsed !== null) {
        res.json(parsed ?? { ok: true });
      } else {
        res.json({ ok: true, message: rawText });
      }
    } catch (error) {
      console.error('n8n proxy error:', error);
      const message = error instanceof Error ? error.message : 'Could not reach n8n webhook.';
      res.status(502).json({ error: message });
    }
  });

  // POST /api/generate-plan — Structured AI Roadmap Generator (aligned with /generate-plan contract)
  app.post('/api/generate-plan', async (req, res) => {
    try {
      const { projectId, title, description, ideaSynopsis, documentChunks, existingTaskCount } = req.body ?? {};
      if (!title || typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'Project title is required.' });
        return;
      }
      const ideaText = typeof ideaSynopsis === 'string' ? ideaSynopsis.trim() : '';
      const descText = typeof description === 'string' ? description.trim() : '';
      const chunks: IncomingChunk[] = Array.isArray(documentChunks) ? documentChunks : [];

      if (!ideaText && !descText && chunks.length === 0) {
        res.status(400).json({ error: 'Please provide a project idea, description, or upload a proposal document.' });
        return;
      }

      const relevantChunks = retrieveTopChunks(
        'goals modules features architecture tech stack deliverables milestones phases tasks',
        chunks,
        6,
      );

      const docContext = relevantChunks.length
        ? `\n\nUPLOADED PROJECT DOCUMENT EXCERPTS:\n${relevantChunks
            .map((c) => `[Source: ${c.sourceName} #${c.chunkIndex + 1}]\n${c.content}`)
            .join('\n\n')}`
        : '';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `Create a realistic, actionable software development roadmap for a 5-member student engineering team.

PROJECT TITLE: ${title.trim()}
DESCRIPTION: ${descText || 'N/A'}
PROJECT IDEA / SYNOPSIS:
${ideaText || 'Derive from uploaded proposal document.'}${docContext}

Generate 4 to 5 logical development phases in chronological order (e.g., Architecture & Setup, Core Backend & Data, Core Features, Integration & Automation, Testing & Release).
Each phase must contain 3 to 4 concrete, assignable engineering tasks.
For every task include:
- title (concise, action-oriented)
- description (clear implementation criteria, 1-2 sentences)
- priority ("high", "medium", or "low")
- effortHours (realistic integer between 2 and 16)
- dependencies (short array of prerequisite task titles or empty array)

Do NOT invent task IDs like TASK-01 — the server numbers all task codes deterministically.`,
        config: {
          systemInstruction:
            'You are a senior software architect creating a structured, realistic development roadmap for a 5-person development team. Always return strict JSON matching the provided schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              phases: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: 'Phase name' },
                    description: { type: Type.STRING, description: 'Short summary of phase goals' },
                    order: { type: Type.INTEGER, description: '1-based chronological order' },
                    tasks: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          description: { type: Type.STRING },
                          priority: { type: Type.STRING, description: 'high, medium, or low' },
                          effortHours: { type: Type.INTEGER },
                          dependencies: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                        },
                        required: ['title', 'description', 'priority', 'effortHours'],
                      },
                    },
                  },
                  required: ['name', 'description', 'order', 'tasks'],
                },
              },
            },
            required: ['phases'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty roadmap response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as { phases?: Array<Record<string, unknown>> };
      if (!Array.isArray(parsed.phases) || parsed.phases.length === 0) {
        res.status(502).json({ error: 'AI output did not contain valid development phases.' });
        return;
      }

      // Deterministic server-side task code numbering (never let the LLM invent TASK-XX IDs)
      let taskCounter = typeof existingTaskCount === 'number' && existingTaskCount >= 0 ? existingTaskCount : 0;

      const normalizedPhases = parsed.phases.map((phase, pIdx) => {
        const rawTasks = Array.isArray(phase.tasks) ? phase.tasks : [];
        const phaseId = crypto.randomUUID();
        const tasks = rawTasks
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).title === 'string'))
          .map((t) => {
            taskCounter += 1;
            const rawPriority = typeof t.priority === 'string' ? t.priority.toLowerCase() : 'medium';
            const priority = rawPriority === 'high' || rawPriority === 'low' ? rawPriority : 'medium';
            const effortRaw = Number(t.effortHours);
            const effortHours = Number.isFinite(effortRaw) && effortRaw > 0 ? Math.min(Math.round(effortRaw), 40) : 4;
            const deps = Array.isArray(t.dependencies)
              ? t.dependencies.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).slice(0, 4)
              : [];

            return {
              id: crypto.randomUUID(),
              taskCode: `TASK-${String(taskCounter).padStart(2, '0')}`,
              title: String(t.title).trim().slice(0, 140),
              description: typeof t.description === 'string' ? t.description.trim().slice(0, 500) : '',
              priority,
              effortHours,
              dependencies: deps,
            };
          });

        return {
          id: phaseId,
          name: typeof phase.name === 'string' && phase.name.trim() ? phase.name.trim().slice(0, 100) : `Phase ${pIdx + 1}`,
          description: typeof phase.description === 'string' ? phase.description.trim().slice(0, 300) : '',
          order: pIdx + 1,
          tasks,
        };
      }).filter((p) => p.tasks.length > 0);

      res.json({
        projectId,
        isDraft: true,
        usedSources: Array.from(new Set(relevantChunks.map((c) => c.sourceName))),
        phases: normalizedPhases,
      });
    } catch (error) {
      console.error('Error generating AI roadmap:', error);
      const message = error instanceof Error ? error.message : 'Failed to generate AI roadmap.';
      res.status(500).json({ error: message });
    }
  });

  // POST /api/confirm-plan — Validates reviewed draft plan before activating tasks
  app.post('/api/confirm-plan', (req, res) => {
    try {
      const { projectId, phases } = req.body ?? {};
      if (!projectId || !Array.isArray(phases) || phases.length === 0) {
        res.status(400).json({ error: 'A valid projectId and at least one phase are required to confirm the plan.' });
        return;
      }

      const validatedPhases = phases
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          id: typeof p.id === 'string' ? p.id : crypto.randomUUID(),
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 120) : `Phase ${idx + 1}`,
          description: typeof p.description === 'string' ? p.description.trim().slice(0, 350) : '',
          order: idx + 1,
          tasks: Array.isArray(p.tasks)
            ? p.tasks
                .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).title === 'string'))
                .map((t, tIdx) => ({
                  id: typeof t.id === 'string' ? t.id : crypto.randomUUID(),
                  taskCode: typeof t.taskCode === 'string' ? t.taskCode : `TASK-${String(tIdx + 1).padStart(2, '0')}`,
                  title: String(t.title).trim().slice(0, 140),
                  description: typeof t.description === 'string' ? t.description.trim().slice(0, 500) : '',
                  priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
                  effortHours: Number.isFinite(Number(t.effortHours)) ? Math.max(1, Math.min(40, Math.round(Number(t.effortHours)))) : 4,
                  dependencies: Array.isArray(t.dependencies)
                    ? t.dependencies.filter((d): d is string => typeof d === 'string').slice(0, 5)
                    : [],
                }))
            : [],
        }))
        .filter((p) => p.tasks.length > 0);

      if (validatedPhases.length === 0) {
        res.status(400).json({ error: 'Cannot confirm an empty roadmap. Keep at least one task.' });
        return;
      }

      res.json({
        ok: true,
        projectId,
        confirmedAt: new Date().toISOString(),
        phases: validatedPhases,
      });
    } catch (error) {
      console.error('Confirm plan error:', error);
      res.status(500).json({ error: 'Failed to confirm project plan.' });
    }
  });

  // POST /api/ingest — Extracts text from uploaded PDF or TXT documents and returns RAG chunks
  app.post('/api/ingest', async (req, res) => {
    try {
      const { projectId, fileName, mimeType, contentBase64 } = req.body ?? {};
      if (!projectId || typeof fileName !== 'string' || typeof contentBase64 !== 'string') {
        res.status(400).json({ error: 'Missing required file metadata or content.' });
        return;
      }

      const safeFileName = path.basename(fileName).slice(0, 140);
      const isPdf = mimeType === 'application/pdf' || safeFileName.toLowerCase().endsWith('.pdf');
      const isTxt =
        mimeType === 'text/plain' ||
        mimeType === 'text/markdown' ||
        safeFileName.toLowerCase().endsWith('.txt') ||
        safeFileName.toLowerCase().endsWith('.md');

      if (!isPdf && !isTxt) {
        res.status(400).json({ error: 'Only PDF and TXT documents are supported.' });
        return;
      }

      const rawBuffer = Buffer.from(contentBase64, 'base64');
      if (rawBuffer.length === 0 || rawBuffer.length > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'Document must be between 1 byte and 8 MB.' });
        return;
      }

      let extractedText = '';
      if (isTxt) {
        extractedText = rawBuffer.toString('utf8');
      } else {
        // Use Gemini native PDF parsing to extract faithful plain text from the PDF
        const ai = getAiClient();
        const extractionResponse = await ai.models.generateContent({
          model: MODEL_TEXT,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: contentBase64,
                },
              },
              {
                text: 'Extract all readable text, headings, requirements, tables, milestones, and technical specifications from this project document faithfully in plain text without adding commentary.',
              },
            ],
          },
        });
        extractedText = (extractionResponse.text ?? '').trim();
      }

      if (!extractedText.trim()) {
        res.status(422).json({ error: 'Could not extract readable text from this document. Scanned or encrypted PDFs may require text input.' });
        return;
      }

      const textChunks = chunkText(extractedText, 900, 150);
      const chunks = textChunks.map((content, idx) => ({
        id: crypto.randomUUID(),
        projectId,
        sourceName: safeFileName,
        chunkIndex: idx,
        content,
      }));

      res.json({
        ok: true,
        sourceName: safeFileName,
        chunkCount: chunks.length,
        message: `Indexed ${chunks.length} chunks from ${safeFileName}`,
        chunks,
      });
    } catch (error) {
      console.error('Document ingestion error:', error);
      const message = error instanceof Error ? error.message : 'Failed to process document.';
      res.status(500).json({ error: message });
    }
  });

  // POST /api/ask — Grounded AI Project Chat using project metadata, tasks, and document chunks
  app.post('/api/ask', async (req, res) => {
    try {
      const { question, projectContext, documentChunks, history } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      const chunks: IncomingChunk[] = Array.isArray(documentChunks) ? documentChunks : [];
      const topChunks = retrieveTopChunks(question, chunks, 6);
      const sources = Array.from(new Set(topChunks.map((c) => c.sourceName)));

      const contextText = typeof projectContext === 'string' ? projectContext.slice(0, 14000) : '';
      const excerptsText = topChunks.length
        ? topChunks
            .map((c) => `[Source: ${c.sourceName}, excerpt #${c.chunkIndex + 1}]\n${c.content}`)
            .join('\n\n')
        : 'No uploaded documents have been indexed yet.';

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role?: string; content?: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content ?? '').slice(0, 600)}`)
            .join('\n')
        : '';

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `PROJECT CONTEXT (Metadata, Phases, Tasks & Commits):
${contextText}

UPLOADED DOCUMENT EXCERPTS:
${excerptsText}

${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n` : ''}
USER QUESTION:
${question.trim()}`,
        config: {
          systemInstruction:
            'You are the TeamFlow AI Project Assistant. Answer strictly using the provided PROJECT CONTEXT and UPLOADED DOCUMENT EXCERPTS. Reference task codes (e.g., TASK-05) and source file names when applicable. If the answer is not supported by the available project information or document excerpts, explicitly state that the available project documents and records do not contain that information. Keep responses clear, structured, and concise.',
        },
      });

      const answer = (response.text ?? '').trim();
      if (!answer) {
        res.status(502).json({ error: 'AI assistant returned an empty response.' });
        return;
      }

      res.json({
        answer,
        sources: sources.length > 0 ? sources : ['Project Workspace Context'],
      });
    } catch (error) {
      console.error('AI project chat error:', error);
      const message = error instanceof Error ? error.message : 'Failed to answer question.';
      res.status(500).json({ error: message });
    }
  });

  // POST /api/github/simulate — Processes a push event using the exact webhook parser and broadcasts SSE
  app.post('/api/github/simulate', (req, res) => {
    try {
      const { projectId, repoFullName, author, message, githubSha } = req.body ?? {};
      if (!projectId || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'projectId and commit message are required.' });
        return;
      }
      const sha =
        typeof githubSha === 'string' && githubSha.trim()
          ? githubSha.trim().slice(0, 40)
          : crypto.randomBytes(6).toString('hex');
      const taskCode = parseTaskCode(message);
      const safeRepo = typeof repoFullName === 'string' && repoFullName.trim() ? repoFullName.trim() : 'teamflow/app';
      const commitEvent = {
        projectId,
        repoFullName: safeRepo,
        githubSha: sha,
        author: typeof author === 'string' && author.trim() ? author.trim() : 'Developer',
        message: message.trim().slice(0, 300),
        commitUrl: `https://github.com/${safeRepo}/commit/${sha}`,
        committedAt: new Date().toISOString(),
        taskCode,
      };

      broadcastEvent('github_commit', commitEvent);
      res.json({ ok: true, commit: commitEvent });
    } catch (error) {
      console.error('Simulate GitHub push error:', error);
      res.status(500).json({ error: 'Failed to process GitHub commit event.' });
    }
  });

  // Mount Vite middleware in development or serve dist/ in production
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
