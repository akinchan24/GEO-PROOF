const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export interface NvidiaModelConfig {
  key: 'mistral' | 'kimi' | 'nemotron';
  model: string;
  displayName: string;
  visionSupported: boolean;
}

export const NVIDIA_MODELS: NvidiaModelConfig[] = [
  {
    key: 'mistral',
    model: process.env.NVIDIA_MISTRAL_MODEL || 'mistralai/mistral-large-4-1t-a52b',
    displayName: 'Mistral Large 4',
    visionSupported: true,
  },
  {
    key: 'kimi',
    model: process.env.NVIDIA_KIMI_MODEL || 'moonshotai/kimi-k3.1-pro',
    displayName: 'Kimi K3.1 Pro',
    visionSupported: true,
  },
  {
    key: 'nemotron',
    model: process.env.NVIDIA_NEMOTRON_MODEL || 'nvidia/nemotron-3.5-bolt-e4b',
    displayName: 'Nemotron 3.5 Bolt E4B',
    visionSupported: false,
  },
];

type NvidiaMessageContent =
  | string
  | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[];

interface NvidiaResponse {
  choices?: {
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
      reasoning?: string | null;
    };
  }[];
  error?: { message?: string; type?: string };
}

export interface NvidiaGeometryRequest {
  systemInstruction: string;
  textInput?: string;
  imageData?: string;
}

export class NvidiaProviderError extends Error {
  status?: number;
  code?: string;
  retryable: boolean;

  constructor(message: string, options: { status?: number; code?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = 'NvidiaProviderError';
    this.status = options.status;
    this.code = options.code;
    this.retryable = options.retryable ?? false;
  }
}

const isTemporaryStatus = (status: number) => [429, 500, 502, 503, 504].includes(status);

const extractJsonCandidate = (text: string): string => {
  const withoutFence = text.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
  const start = withoutFence.indexOf('{');
  if (start < 0) return withoutFence;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < withoutFence.length; index += 1) {
    const character = withoutFence[index];
    if (escaped) escaped = false;
    else if (character === '\\' && inString) escaped = true;
    else if (character === '"') inString = !inString;
    else if (!inString && character === '{') depth += 1;
    else if (!inString && character === '}' && --depth === 0) return withoutFence.slice(start, index + 1);
  }
  return withoutFence;
};

export const parseNvidiaGeometryResponse = (responseText: string): Record<string, unknown> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonCandidate(responseText));
  } catch {
    throw new NvidiaProviderError('NVIDIA returned malformed JSON for the geometry solution.', {
      status: 502,
      code: 'INVALID_JSON',
    });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new NvidiaProviderError('NVIDIA returned an invalid geometry solution object.', {
      status: 502,
      code: 'INVALID_SCHEMA',
    });
  }
  const result = parsed as Record<string, unknown>;
  if (typeof result.title !== 'string' || typeof result.finalAnswer !== 'string' || !Array.isArray(result.proofSteps)) {
    throw new NvidiaProviderError('NVIDIA returned JSON with an invalid GeometrySolution shape.', {
      status: 502,
      code: 'INVALID_SCHEMA',
    });
  }
  return result;
};

const getApiKey = () => {
  if (!process.env.NVIDIA_API_KEY) {
    throw new NvidiaProviderError('NVIDIA_API_KEY environment variable is missing.', {
      status: 503,
      code: 'MISSING_API_KEY',
    });
  }
  return process.env.NVIDIA_API_KEY;
};

const requestModel = async (
  model: NvidiaModelConfig,
  request: NvidiaGeometryRequest,
  timeoutMs: number,
  apiKey: string,
  parentSignal?: AbortSignal,
) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromParent = () => controller.abort();
  parentSignal?.addEventListener('abort', abortFromParent, { once: true });
  if (parentSignal?.aborted) controller.abort();
  const text = request.imageData
    ? `[IMAGE OCR + GEOMETRY RECOVERY]: ${request.textInput || 'Prove the theorem or solve for unknown'}`
    : `[GEOMETRY PROBLEM]: ${request.textInput || ''}`;
  const userContent: NvidiaMessageContent = request.imageData
    ? [
        { type: 'text', text },
        { type: 'image_url', image_url: { url: request.imageData } },
      ]
    : text;

  try {
    const response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model.model,
        messages: [
          { role: 'system', content: request.systemInstruction },
          { role: 'user', content: userContent },
        ],
        temperature: 0.2,
        reasoning_effort: 'high',
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({})) as NvidiaResponse;

    if (!response.ok) {
      const detail = body.error?.message ? `: ${body.error.message}` : '';
      throw new NvidiaProviderError(
        response.status === 401 || response.status === 403
          ? 'NVIDIA API authentication failed. Check NVIDIA_API_KEY.'
          : `NVIDIA model "${model.displayName}" request failed (HTTP ${response.status})${detail}`,
        {
          status: response.status,
          code: response.status === 429 ? 'RATE_LIMITED' : undefined,
          retryable: isTemporaryStatus(response.status),
        },
      );
    }

    const message = body.choices?.[0]?.message;
    const responseText = message?.content || message?.reasoning_content || message?.reasoning || '';
    if (!responseText) {
      throw new NvidiaProviderError(`NVIDIA model "${model.displayName}" returned an empty response.`, {
        status: 502,
        code: 'EMPTY_RESPONSE',
        retryable: true,
      });
    }
    return responseText;
  } catch (error) {
    if (error instanceof NvidiaProviderError) throw error;
    if (parentSignal?.aborted) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new NvidiaProviderError(
        `NVIDIA model "${model.displayName}" request timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
        { status: 504, code: 'TIMEOUT', retryable: true },
      );
    }
    throw new NvidiaProviderError('Could not reach the NVIDIA API.', {
      status: 503,
      code: 'NETWORK_ERROR',
      retryable: true,
    });
  } finally {
    clearTimeout(timeout);
    parentSignal?.removeEventListener('abort', abortFromParent);
  }
};

export const requestNvidiaSmartGeometry = async (
  request: NvidiaGeometryRequest,
  timeoutMs: number,
  signal?: AbortSignal,
) => {
  const apiKey = getApiKey();
  const compatibleModels = NVIDIA_MODELS.filter((model) => !request.imageData || model.visionSupported);
  const failures: string[] = [];

  for (const [index, model] of compatibleModels.entries()) {
    try {
      const responseText = await requestModel(model, request, timeoutMs, apiKey, signal);
      return {
        responseText,
        model: model.model,
        modelDisplayName: model.displayName,
        visionSupported: model.visionSupported,
        fallbackUsed: index > 0,
        fallbackReason: index > 0 ? failures.join('; ') : undefined,
      };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (!(error instanceof NvidiaProviderError) || !error.retryable) throw error;
      failures.push(`${model.displayName}: ${error.message}`);
    }
  }

  throw new NvidiaProviderError(
    `All compatible NVIDIA models failed temporarily. ${failures.join(' ')}`,
    { status: 503, code: 'ALL_MODELS_UNAVAILABLE', retryable: true },
  );
};
