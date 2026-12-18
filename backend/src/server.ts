import dotenv from "dotenv";
dotenv.config();


import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { createServer as createHttpsServer } from 'node:https';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { requestNvidiaSmartGeometry } from './providers/nvidiaSmart';
import { verifyGeometrySolution } from './geometry/verification';
import {
  createGeometrySolution,
  GeometryResponseError,
  parseModelResponse,
  ProblemInputError,
  solveDeterministically,
} from './geometry/geometryResponse';

type ModelMode = 'auto' | 'gemini' | 'nvidia' | 'ollama';
type ProviderName = 'gemini' | 'ollama' | 'nvidia';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const GEMINI_API_BASE_URL = process.env.GEMINI_API_BASE_URL;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2-vision';
const PROVIDER_TIMEOUT_MS = Number(process.env.AI_PROVIDER_TIMEOUT_MS || 30000);

const withTimeout = async <T>(
  request: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromParent = () => controller.abort();
  parentSignal?.addEventListener('abort', abortFromParent, { once: true });
  if (parentSignal?.aborted) controller.abort();

  try {
    return await request(controller.signal);
  } catch (error) {
    if (parentSignal?.aborted) throw error;
    if (controller.signal.aborted) {
      const timeoutError = new Error('AI provider request timed out.');
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    parentSignal?.removeEventListener('abort', abortFromParent);
  }
};

const fetchWithTimeout = async (
  url: string,
  init: RequestInit = {},
  timeoutMs: number,
  parentSignal?: AbortSignal,
) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromParent = () => controller.abort();
  parentSignal?.addEventListener('abort', abortFromParent, { once: true });
  if (parentSignal?.aborted) controller.abort();
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (parentSignal?.aborted) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      const timeoutError = new Error(`AI provider request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
      timeoutError.name = 'TimeoutError';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    parentSignal?.removeEventListener('abort', abortFromParent);
  }
};

const getErrorStatus = (error: any): number | undefined =>
  error?.status || error?.response?.status || error?.cause?.status;

const isTemporaryProviderFailure = (error: any): boolean => {
  const status = getErrorStatus(error);
  if ([429, 500, 502, 503, 504].includes(status || 0)) return true;
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return true;
  return ['ETIMEDOUT', 'ECONNRESET', 'ENETUNREACH', 'EAI_AGAIN', 'ECONNREFUSED'].includes(
    error?.code || error?.cause?.code,
  ) || error?.name === 'TypeError';
};

const providerLabel = (provider: ProviderName, model: string) =>
  `${provider === 'gemini' ? 'Gemini' : provider === 'ollama' ? 'Ollama' : 'NVIDIA'} / ${model}`;

const providerErrorMessage = (provider: string, error: unknown) => {
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) {
    return `${provider} authentication failed. Check the server-side API key.`;
  }
  if (status === 429) {
    return `${provider} rate limit reached. Wait before retrying or select another configured provider.`;
  }
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `${provider} request timed out. Check the provider status and retry.`;
  }
  if (status === 404) {
    return `${provider} model or endpoint was not found. Check the configured model name.`;
  }
  return error instanceof Error ? error.message : `${provider} request failed.`;
};

const parseImageData = (imageData: string) => {
  const dataUri = imageData.match(/^data:(image\/(?:png|jpeg|webp|heic|heif));base64,([\s\S]+)$/i);
  const mimeType = dataUri?.[1].toLowerCase() || 'image/png';
  const data = (dataUri?.[2] || imageData).replace(/\s/g, '');
  if (imageData.startsWith('data:') && !dataUri) {
    throw new ProblemInputError('Use a PNG, JPEG, WebP, HEIC, or HEIF geometry image.');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new ProblemInputError('The uploaded image data is invalid. Please choose the image again.');
  }
  return { mimeType, data };
};

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3001);
  const isProduction = process.env.NODE_ENV === 'production';
  const shouldUseHttps = process.env.BACKEND_HTTPS === 'true' && !isProduction && process.env.NODE_ENV !== 'test';
  const httpsServer = shouldUseHttps ? (() => {
    const certificatePath = path.resolve(process.cwd(), '.certs/localhost.pem');
    const privateKeyPath = path.resolve(process.cwd(), '.certs/localhost-key.pem');
    if (!existsSync(certificatePath) || !existsSync(privateKeyPath)) {
      throw new Error('Local HTTPS certificates are missing. Run "mkcert -install" once, then "npm run dev:cert".');
    }
    return createHttpsServer({
      cert: readFileSync(certificatePath),
      key: readFileSync(privateKeyPath),
    }, app);
  })() : undefined;

  const allowedOrigins = new Set(
    (process.env.CORS_ORIGINS || 'https://geo-proof.vercel.app')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  app.use((req, res, next) => {
    const origin = req.get('Origin');
    if (!origin) {
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      return next();
    }

    res.vary('Origin');
    if (!allowedOrigins.has(origin)) {
      if (req.method === 'OPTIONS') return res.sendStatus(403);
      return next();
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  });

  app.use(express.json({ limit: '25mb' }));

  // Shared Gemini instance
  const getGenAI = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is missing.');
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        ...(GEMINI_API_BASE_URL ? { baseUrl: GEMINI_API_BASE_URL } : {}),
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  const getOllamaModelInfo = async (signal: AbortSignal) => {
    let tagsResponse: Response;
    try {
      tagsResponse = await fetchWithTimeout(`${OLLAMA_URL}/api/tags`, {}, PROVIDER_TIMEOUT_MS, signal);
    } catch (error) {
      const message = error instanceof Error && error.name === 'TimeoutError'
        ? `Ollama availability check timed out at ${OLLAMA_URL}.`
        : `Ollama is unavailable at ${OLLAMA_URL}. Start Ollama and check OLLAMA_URL.`;
      const availabilityError = new Error(message);
      (availabilityError as any).status = 503;
      throw availabilityError;
    }
    if (!tagsResponse.ok) throw new Error(`Ollama is unavailable (HTTP ${tagsResponse.status}).`);

    const tags = await tagsResponse.json() as { models?: { name?: string; model?: string }[] };
    const installed = (tags.models || []).some((model) =>
      [model.name, model.model].filter(Boolean).some((name) =>
        name === OLLAMA_MODEL || name?.split(':')[0] === OLLAMA_MODEL.split(':')[0],
      ),
    );
    if (!installed) {
      throw new Error(`Ollama is running, but model "${OLLAMA_MODEL}" is not installed. Run: ollama pull ${OLLAMA_MODEL}`);
    }

    const showResponse = await fetchWithTimeout(`${OLLAMA_URL}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: OLLAMA_MODEL }),
    }, PROVIDER_TIMEOUT_MS, signal);
    const details = showResponse.ok ? await showResponse.json() as { capabilities?: string[] } : {};
    return { visionSupported: (details.capabilities || []).includes('vision') };
  };

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.post('/api/verify-proof', (req, res) => {
    try {
      const solution = req.body as any;
      if (!solution || !Array.isArray(solution.proofSteps) || !solution.diagram || !solution.unknownGoal) {
        return res.status(400).json({ error: 'A complete GeometrySolution is required for verification.' });
      }
      return res.json(verifyGeometrySolution(solution));
    } catch (error: any) {
      console.error('Error in /api/verify-proof:', error);
      return res.status(500).json({ error: error.message || 'Independent verification failed to run.' });
    }
  });

  // Solve Geometry Endpoint
  app.post('/api/solve-geometry', async (req, res) => {
    const startTime = Date.now();
    const requestController = new AbortController();
    const abortRequest = () => requestController.abort();
    const abortIfDisconnected = () => {
      if (!res.writableEnded) abortRequest();
    };
    req.on('aborted', abortRequest);
    res.on('close', abortIfDisconnected);

    try {
      const { textInput, imageData: requestedImageData, modelMode = 'auto' } = req.body as {
        textInput?: string;
        imageData?: string | null;
        modelMode?: ModelMode;
      };

      if (textInput !== undefined && typeof textInput !== 'string') {
        throw new ProblemInputError('Problem text must be a string.');
      }
      if (requestedImageData !== undefined && requestedImageData !== null && typeof requestedImageData !== 'string') {
        throw new ProblemInputError('Image data must be a base64-encoded image.');
      }
      const imageData = typeof requestedImageData === 'string' && requestedImageData.trim()
        ? requestedImageData.trim()
        : undefined;
      const cleanTextInput = textInput?.trim() || '';
      if (!cleanTextInput && !imageData) {
        return res.status(400).json({ error: 'Please provide geometry problem text or image input.' });
      }

      if (!['auto', 'gemini', 'nvidia', 'ollama'].includes(modelMode)) {
        return res.status(400).json({ error: 'Invalid model mode. Choose Auto, Gemini Only, NVIDIA Smart, or Ollama Only.' });
      }

      if (imageData && imageData.length > 25_000_000) {
        throw new ProblemInputError('The uploaded image is too large. Please choose an image smaller than 18 MB.');
      }
      const image = imageData ? parseImageData(imageData) : undefined;
      const deterministic = cleanTextInput ? solveDeterministically(cleanTextInput, Date.now() - startTime) : null;
      if (deterministic) return res.json(deterministic);

      const systemInstruction = `You are GeoProof, a mathematical reasoning assistant for calculations, geometry, and proof candidates.
Classify each request before answering: numerical calculation, geometry theorem, formal geometry statement, or image-based geometry problem. Solve calculations directly. For every solvable calculation, include concise learner-facing worked steps in proofSteps: state the formula or rule, substitute the given values, and show the arithmetic leading to the answer. These are calculation steps, not a formal proof; do not claim independent verification. Never leave proofSteps empty for a calculation when meaningful working can be shown.

For calculations, verify each algebraic transformation and arithmetic result before responding by substituting the result back into the original relation. Every step must follow from the previous step and use the problem's actual givens; never invent missing measurements. Include only syntactically valid KaTeX in latex fields. If the problem cannot be solved from the available information, clearly state what is missing instead of guessing.

For geometry proof requests, provide a structured candidate proof. Proof steps are AI-generated and must never be marked as independently verified. Do not claim Q.E.D. unless the final conclusion follows from the listed steps. If a valid answer is known but a formal proof cannot be completed, provide the answer and leave proofSteps empty.

For geometry diagrams, include valid points and segments in a 500x400 canvas coordinate system when possible. Missing optional diagram data is acceptable.

Return one JSON object with this shape. Fields not needed for the request may be empty arrays or omitted:
{
  "title": "Short descriptive title of the geometry problem",
  "problemSummary": "1-2 sentence problem overview",
  "knownInformation": ["Statement 1", "Statement 2"],
  "unknownGoal": "Clear statement of what needs to be proven or calculated",
  "theoremsUsed": ["Name of Theorem 1", "Name of Theorem 2"],
  "proofSteps": [
    {
      "stepNumber": 1,
      "statement": "Concise learner-facing reasoning or calculation step. Do not include LaTeX commands or equations here.",
      "reason": "Short mathematical justification or calculation rule. Do not include LaTeX commands here.",
      "theoremUsed": "Theorem, formula, or rule name",
      "verified": false,
      "latex": "A valid KaTeX-compatible formula only, without delimiters, e.g. AB^2 + BC^2 = AC^2",
      "highlights": {
        "points": ["A", "B"],
        "segments": [["A", "B"]],
        "angles": ["ABC"],
        "circles": []
      }
    }
  ],
  "finalAnswer": "Natural-language final conclusion without LaTeX commands or raw equations",
  "finalAnswerLatex": "Valid KaTeX-compatible final identity or value only, without delimiters",
  "qed": false,
  "diagram": {
    "points": [
      { "id": "A", "label": "A", "x": 250, "y": 80 },
      { "id": "B", "label": "B", "x": 100, "y": 320 },
      { "id": "C", "label": "C", "x": 400, "y": 320 }
    ],
    "segments": [
      { "id": "AB", "p1": "A", "p2": "B", "lengthLabel": "c" },
      { "id": "BC", "p1": "B", "p2": "C", "lengthLabel": "a" },
      { "id": "AC", "p1": "A", "p2": "C", "lengthLabel": "b" }
    ],
    "polygons": [
      { "id": "ABC", "points": ["A", "B", "C"], "color": "#1F2937" }
    ],
    "circles": [],
    "angles": [
      { "id": "ang1", "p1": "A", "vertex": "B", "p2": "C", "label": "∠ABC" }
    ],
    "relationships": {
      "midpoints": [],
      "perpendiculars": [],
      "parallels": [],
      "congruentSegments": []
    }
  },
  "formalGeoJson": {
    "problem_type": "FormalGeo",
    "verified": false
  }
}`;

      const contents: any[] = [];

      if (imageData) {
        contents.push({
          inlineData: {
            mimeType: image!.mimeType,
            data: image!.data,
          },
        });
        contents.push({
          text: `[IMAGE GEOMETRY]: Read the uploaded diagram, identify visible labels and relationships, and solve the user's request. Context: "${cleanTextInput || 'Describe and solve the geometry problem shown.'}"`,
        });
      } else {
        contents.push({
          text: `[MATHEMATICAL PROBLEM]: ${cleanTextInput}`,
        });
      }

      const requestGemini = async () => {
        const ai = getGenAI();
        const response = await withTimeout((abortSignal) => ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: { systemInstruction, responseMimeType: 'application/json', temperature: 0.2, abortSignal },
        }), PROVIDER_TIMEOUT_MS, requestController.signal);
        return { responseText: response.text || '', provider: 'gemini' as ProviderName, model: GEMINI_MODEL, fallbackUsed: false, visionSupported: true };
      };

      const requestOllama = async (fallbackUsed: boolean, fallbackReason?: string) => {
        const modelInfo = await getOllamaModelInfo(requestController.signal);
        if (imageData && !modelInfo.visionSupported) {
          const error = new Error(`Ollama model "${OLLAMA_MODEL}" is installed but does not support image input. Select Gemini or use a vision-capable Ollama model.`);
          (error as any).status = 422;
          throw error;
        }

        const userMessage = imageData
          ? { role: 'user', content: `[IMAGE GEOMETRY]: ${cleanTextInput || 'Describe and solve the geometry problem shown.'}`, images: [image!.data] }
          : { role: 'user', content: `[MATHEMATICAL PROBLEM]: ${cleanTextInput}` };
        const response = await fetchWithTimeout(`${OLLAMA_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: OLLAMA_MODEL, stream: false, format: 'json', messages: [{ role: 'system', content: systemInstruction }, userMessage], options: { temperature: 0.2 } }),
        }, PROVIDER_TIMEOUT_MS, requestController.signal);
        if (!response.ok) {
          const error = new Error(`Ollama request failed (HTTP ${response.status}).`);
          (error as any).status = response.status;
          throw error;
        }
        const body = await response.json() as { message?: { content?: string } };
        return {
          responseText: body.message?.content || '',
          provider: 'ollama' as ProviderName,
          model: OLLAMA_MODEL,
          fallbackUsed,
          ...(fallbackReason ? { fallbackReason } : {}),
          visionSupported: modelInfo.visionSupported,
        };
      };

      const requestNvidia = async () => {
        const response = await requestNvidiaSmartGeometry(
          { systemInstruction, textInput, imageData },
          PROVIDER_TIMEOUT_MS,
          requestController.signal,
        );
        return {
          responseText: response.responseText,
          provider: 'nvidia' as ProviderName,
          model: response.model,
          modelDisplayName: response.modelDisplayName,
          fallbackUsed: response.fallbackUsed,
          fallbackReason: response.fallbackReason,
          visionSupported: response.visionSupported,
        };
      };

      let providerResponse;
      if (modelMode === 'ollama') {
        providerResponse = await requestOllama(false);
      } else if (modelMode === 'gemini') {
        providerResponse = await requestGemini();
      } else if (modelMode === 'nvidia') {
        providerResponse = await requestNvidia();
      } else {
        try {
          providerResponse = await requestGemini();
        } catch (error) {
          if (requestController.signal.aborted || !isTemporaryProviderFailure(error)) throw error;
          try {
            const reason = providerErrorMessage('Gemini', error);
            console.warn(`[api/solve-geometry] Gemini unavailable; trying local Ollama only: ${reason}`);
            providerResponse = await requestOllama(true, reason);
          } catch (ollamaError) {
            if (requestController.signal.aborted) throw ollamaError;
            const fallbackError = new Error(
              `Gemini failed (${providerErrorMessage('Gemini', error)}); local Ollama fallback failed (${providerErrorMessage('Ollama', ollamaError)}). Select a provider explicitly or check the local Ollama service.`,
            );
            (fallbackError as any).status = 503;
            throw fallbackError;
          }
        }
      }

      const responseText = providerResponse.responseText;
      if (!responseText.trim()) {
        const error = new Error('The AI provider returned an empty geometry solution.');
        (error as any).status = 502;
        throw error;
      }
      if (responseText.length > 1_000_000) {
        const error = new Error('The AI provider response was too large to safely render.');
        (error as any).status = 502;
        throw error;
      }
      const executionTimeMs = Date.now() - startTime;
      const parsedResult = parseModelResponse(responseText);
      const solution = createGeometrySolution(parsedResult, {
        textInput: cleanTextInput,
        imageData,
      }, {
        name: providerResponse.provider,
        model: providerResponse.model,
        label: providerLabel(providerResponse.provider, providerResponse.model),
        providerDisplayName: providerResponse.provider === 'nvidia' ? 'NVIDIA' : providerResponse.provider === 'gemini' ? 'Gemini' : 'Ollama',
        modelDisplayName: 'modelDisplayName' in providerResponse ? providerResponse.modelDisplayName : providerResponse.model,
        fallbackUsed: providerResponse.fallbackUsed,
        fallbackReason: 'fallbackReason' in providerResponse ? providerResponse.fallbackReason : undefined,
        visionSupported: providerResponse.visionSupported,
      }, executionTimeMs);

      return res.json(solution);
    } catch (error: any) {
      if (requestController.signal.aborted || res.destroyed) {
        console.info(`[api/solve-geometry] mode=${req.body?.modelMode || 'auto'} client disconnected after ${Date.now() - startTime}ms`);
        return;
      }
      const status = getErrorStatus(error);
      const activeProvider = req.body?.modelMode || 'auto';
      const message = error instanceof GeometryResponseError || error instanceof ProblemInputError
        ? error.message
        : providerErrorMessage(activeProvider, error);
      console.error(`[api/solve-geometry] mode=${activeProvider} status=${status || 'unknown'} durationMs=${Date.now() - startTime} failed: ${message}`);
      return res.status(status && status >= 400 && status < 600 ? status : isTemporaryProviderFailure(error) ? 503 : 500).json({
        error: message || 'An error occurred while solving the mathematical problem.',
      });
    } finally {
      req.off('aborted', abortRequest);
      res.off('close', abortIfDisconnected);
    }
  });

  if (isProduction) {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (httpsServer) {
    httpsServer.listen(PORT, 'localhost', () => {
      console.log(`Server running at https://localhost:${PORT}`);
    });
  } else {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer();
