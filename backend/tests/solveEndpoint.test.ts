import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type IncomingMessage } from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { parseGeometrySolution } from '../../shared/geometryResponse';

const providerRequests: { userText: string; imageMimeType?: string }[] = [];
let mockProvider: ReturnType<typeof createServer>;
let mockOllama: ReturnType<typeof createServer>;
let appProcess: ChildProcess;
let appPort: number;
let appOutput = '';

const getAvailablePort = async () => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
};

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
    contents?: { parts?: { text?: string; inlineData?: { mimeType?: string } }[] }[];
  };
};

const delay = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

before(async () => {
  mockProvider = createServer(async (request, response) => {
    const body = await readBody(request);
    const parts = body.contents?.flatMap((content) => content.parts || []) || [];
    const userText = parts.map((part) => part.text || '').join('\n');
    const imageMimeType = parts.find((part) => part.inlineData)?.inlineData?.mimeType;
    providerRequests.push({ userText, imageMimeType });

    if (userText.includes('trigger rate limit')) {
      response.writeHead(429, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { code: 429, message: 'quota exceeded' } }));
      return;
    }
    if (userText.includes('trigger auth failure')) {
      response.writeHead(401, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { code: 401, message: 'invalid API key' } }));
      return;
    }
    if (userText.includes('trigger timeout')) {
      await delay(500);
    }

    let text: string;
    if (userText.includes('angle B = 90')) {
      text = JSON.stringify({
        title: 'Right Triangle',
        finalAnswer: 'AC = 5 cm.',
        finalAnswerLatex: 'AC = 5\\,\\mathrm{cm}',
        proofSteps: [],
        diagram: { points: [], segments: [] },
      });
    } else if (userText.includes('Pythagorean')) {
      text = JSON.stringify({
        title: 'Pythagorean Theorem',
        finalAnswer: 'AC² + BC² = AB²',
        proofSteps: [{ stepNumber: 1, statement: 'The square on the hypotenuse equals the sum of the squares on the legs.', reason: 'Pythagorean theorem', theoremUsed: 'Pythagorean Theorem' }],
        diagram: { points: [], segments: [] },
      });
    } else if (userText.includes('triangle angle sum')) {
      text = 'The interior angles of any Euclidean triangle sum to 180 degrees.';
    } else if (userText.includes('midpoint theorem')) {
      text = 'The candidate response is:\n```json\n{"title":"Triangle Midpoint Theorem","finalAnswer":"DE is parallel to BC and DE = BC/2.","proofSteps":[{"statement":"The segment joining two side midpoints is parallel to the third side and half its length.","reason":"Triangle midpoint theorem"}],"diagram":{"points":"invalid","segments":[]}}\n```';
    } else if (userText.includes('inscribed angle theorem')) {
      text = '```json\n{"title":"Inscribed Angle Theorem","finalAnswer":"An inscribed angle is half the measure of its intercepted central angle.","proofSteps":[]}\n```';
    } else if (userText.includes('uploaded diagram')) {
      text = '{"finalAnswer":"The image request reached the vision provider and is ready for geometric analysis.","proofSteps":[]}';
    } else if (userText.includes('trigger malformed')) {
      text = '{"finalAnswer":"truncated';
    } else {
      text = '{"finalAnswer":"Test answer","proofSteps":[]}';
    }

    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({
      candidates: [{
        content: { role: 'model', parts: [{ text }] },
        finishReason: 'STOP',
        index: 0,
      }],
    }));
  });
  mockProvider.listen(0, '127.0.0.1');
  await once(mockProvider, 'listening');
  const providerPort = (mockProvider.address() as AddressInfo).port;
  mockOllama = createServer(async (request, response) => {
    if (request.url === '/api/tags') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ models: [{ name: 'llama3.2-vision:latest' }] }));
    } else if (request.url === '/api/show') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ capabilities: ['vision'] }));
    } else if (request.url === '/api/chat') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ message: { content: '{"finalAnswer":"Local Ollama fallback answer","proofSteps":[]}' } }));
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  mockOllama.listen(0, '127.0.0.1');
  await once(mockOllama, 'listening');
  const ollamaPort = (mockOllama.address() as AddressInfo).port;
  appPort = await getAvailablePort();

  appProcess = spawn(process.execPath, ['--import', 'tsx', 'backend/src/server.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      GEMINI_API_KEY: 'integration-test-key',
      GEMINI_MODEL: 'gemini-integration-test',
      GEMINI_API_BASE_URL: `http://127.0.0.1:${providerPort}`,
      OLLAMA_URL: `http://127.0.0.1:${ollamaPort}`,
      OLLAMA_MODEL: 'llama3.2-vision:latest',
      AI_PROVIDER_TIMEOUT_MS: '200',
      PORT: String(appPort),
      NODE_ENV: 'test',
      CORS_ORIGINS: 'https://geo-proof.vercel.app',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  appProcess.stdout?.on('data', (chunk) => { appOutput += chunk.toString(); });
  appProcess.stderr?.on('data', (chunk) => { appOutput += chunk.toString(); });

  const readyDeadline = Date.now() + 20_000;
  while (Date.now() < readyDeadline) {
    if (appProcess.exitCode !== null) throw new Error(`Test API exited early: ${appOutput}`);
    try {
      const health = await fetch(`http://127.0.0.1:${appPort}/api/health`);
      if (health.ok) return;
    } catch {
      await delay(100);
    }
  }
  throw new Error(`Test API did not become ready: ${appOutput}`);
});

after(async () => {
  if (appProcess?.pid && appProcess.exitCode === null) {
    appProcess.kill('SIGTERM');
    await Promise.race([once(appProcess, 'exit'), delay(3000)]);
  }
  if (mockProvider?.listening) {
    await new Promise<void>((resolve, reject) => mockProvider.close((error) => error ? reject(error) : resolve()));
  }
  if (mockOllama?.listening) {
    await new Promise<void>((resolve, reject) => mockOllama.close((error) => error ? reject(error) : resolve()));
  }
});

const solve = async (payload: Record<string, unknown>) => {
  const response = await fetch(`http://127.0.0.1:${appPort}/api/solve-geometry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json() as Record<string, any>;
  if (response.ok) parseGeometrySolution(body);
  return { status: response.status, body };
};

describe('POST /api/solve-geometry', () => {
  it('allows the deployed frontend origin to preflight JSON API requests', async () => {
    const response = await fetch(`http://127.0.0.1:${appPort}/api/solve-geometry`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://geo-proof.vercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://geo-proof.vercel.app');
    assert.match(response.headers.get('access-control-allow-methods') || '', /POST/);
    assert.match(response.headers.get('access-control-allow-headers') || '', /Content-Type/i);
  });

  it('rejects preflight requests from unconfigured origins', async () => {
    const response = await fetch(`http://127.0.0.1:${appPort}/api/solve-geometry`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://untrusted.example',
        'Access-Control-Request-Method': 'POST',
      },
    });

    assert.equal(response.status, 403);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  });

  it('computes rectangle area and perimeter with worked steps without calling a model', async () => {
    const requestCount = providerRequests.length;
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Rectangle length 12 m and width 7 m. Find area and perimeter.',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.finalAnswer, 'Area = 84 m²; perimeter = 38 m.');
    assert.equal(result.body.metrics.source, 'deterministic');
    assert.equal(result.body.metrics.verificationStatus, 'CALCULATED');
    assert.equal(result.body.proofSteps.length, 3);
    assert.match(result.body.proofSteps[2].statement, /Area = 84 m²; perimeter = 38 m/);
    assert.equal(result.body.qed, false);
    assert.equal(providerRequests.length, requestCount);
  });

  it('returns worked steps for triangle area without calling a model', async () => {
    const requestCount = providerRequests.length;
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'A triangle has base 10 cm and height 6 cm. Find the area.',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.finalAnswer, 'Area = 30 cm².');
    assert.equal(result.body.metrics.verificationStatus, 'CALCULATED');
    assert.equal(result.body.metrics.source, 'deterministic');
    assert.equal(result.body.proofSteps.length, 3);
    assert.match(result.body.proofSteps[1].statement, /10 x 6/);
    assert.equal(providerRequests.length, requestCount);
  });

  it('solves triangle height from area and base with steps and a diagram without calling a model', async () => {
    const requestCount = providerRequests.length;
    for (const modelMode of ['gemini', 'nvidia', 'ollama'] as const) {
      const result = await solve({
        modelMode,
        textInput: 'A triangle has a base of 10 cm and an area of 60 cm². Find its height.',
      });
      assert.equal(result.status, 200);
      assert.equal(result.body.finalAnswer, 'Height = 12 cm.');
      assert.equal(result.body.metrics.source, 'deterministic');
      assert.equal(result.body.proofSteps.length, 4);
      assert.equal(result.body.diagram.polygons?.[0].type, 'triangle');
    }
    assert.equal(providerRequests.length, requestCount);
  });

  it('returns an incircle diagram for inradius calculations without calling a model', async () => {
    const requestCount = providerRequests.length;
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Find the radius of the incircle of a triangle whose area is 84 cm² and semi-perimeter is 14 cm.',
    });
    assert.equal(result.status, 200);
    assert.match(result.body.finalAnswer, /r = 6 cm/);
    assert.equal(result.body.metrics.source, 'deterministic');
    assert.equal(result.body.diagram.polygons?.[0].type, 'triangle');
    assert.equal(result.body.diagram.circles?.length, 1);
    assert.equal(providerRequests.length, requestCount);
  });

  it('accepts a text-only right triangle request when imageData is null', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: "In a right-angled triangle ABC, AB = 3 cm, BC = 4 cm and angle B = 90°. Find AC using Pythagoras' theorem.",
      imageData: null,
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.finalAnswer, 'AC = 5 cm.');
    assert.equal(result.body.provider.model, 'gemini-integration-test');
    assert.match(providerRequests.at(-1)?.userText || '', /angle B = 90/);
    assert.equal(providerRequests.at(-1)?.imageMimeType, undefined);
  });

  it('treats an empty image value as a text-only request', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Explain the triangle angle sum theorem.',
      imageData: '',
    });
    assert.equal(result.status, 200);
    assert.match(result.body.finalAnswer, /180 degrees/);
    assert.equal(providerRequests.at(-1)?.imageMimeType, undefined);
  });

  it('supports a structured Pythagorean proof response from the configured provider', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Pythagorean theorem: prove AC squared plus BC squared equals AB squared.',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.provider.model, 'gemini-integration-test');
    assert.equal(result.body.metrics.verificationStatus, 'AI_GENERATED');
    assert.equal(result.body.proofSteps[0].verified, false);
    assert.equal(result.body.qed, false);
  });

  it('accepts a plain-text triangle angle sum answer without fabricating proof steps', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Explain the triangle angle sum theorem.',
    });
    assert.equal(result.status, 200);
    assert.match(result.body.finalAnswer, /180 degrees/);
    assert.deepEqual(result.body.proofSteps, []);
    assert.equal(result.body.qed, false);
  });

  it('normalizes optional midpoint diagram data and accepts fenced JSON', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'State the triangle midpoint theorem.',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.finalAnswer, 'DE is parallel to BC and DE = BC/2.');
    assert.deepEqual(result.body.proofSteps[0].highlights, undefined);
    assert.deepEqual(result.body.diagram, { points: [], segments: [] });
  });

  it('handles the circle inscribed angle theorem response', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'State the inscribed angle theorem.',
    });
    assert.equal(result.status, 200);
    assert.match(result.body.finalAnswer, /half the measure/i);
    assert.deepEqual(result.body.proofSteps, []);
  });

  it('passes uploaded JPEG data to the vision model with its true MIME type', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'Analyze the uploaded diagram.',
      imageData: 'data:image/jpeg;base64,ZmFrZQ==',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.finalAnswer, 'The image request reached the vision provider and is ready for geometric analysis.');
    assert.equal(providerRequests.at(-1)?.imageMimeType, 'image/jpeg');
    assert.deepEqual(result.body.proofSteps, []);
  });

  it('accepts text after an image request without carrying image data forward', async () => {
    const imageResult = await solve({
      modelMode: 'gemini',
      textInput: 'Analyze the uploaded diagram.',
      imageData: 'data:image/jpeg;base64,ZmFrZQ==',
    });
    assert.equal(imageResult.status, 200);

    const textResult = await solve({
      modelMode: 'gemini',
      textInput: 'Explain the triangle angle sum theorem.',
      imageData: null,
    });
    assert.equal(textResult.status, 200);
    assert.match(textResult.body.finalAnswer, /180 degrees/);
    assert.equal(providerRequests.at(-1)?.imageMimeType, undefined);
  });

  it('rejects invalid and incomplete requests before calling the provider', async () => {
    const requestCount = providerRequests.length;
    const empty = await solve({ modelMode: 'gemini', textInput: '' });
    const incompleteRectangle = await solve({
      modelMode: 'gemini',
      textInput: 'Rectangle length 12 m; find its area.',
    });
    const invalidImage = await solve({
      modelMode: 'gemini',
      textInput: 'Analyze this diagram.',
      imageData: 'data:image/gif;base64,R0lGODlh',
    });
    assert.equal(empty.status, 400);
    assert.equal(incompleteRectangle.status, 400);
    assert.match(incompleteRectangle.body.error, /positive length and width/i);
    assert.equal(invalidImage.status, 400);
    assert.match(invalidImage.body.error, /PNG, JPEG, WebP, HEIC, or HEIF/i);
    assert.equal(providerRequests.length, requestCount);
  });

  it('returns an explicit 502 for truncated model JSON', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'trigger malformed',
    });
    assert.equal(result.status, 502);
    assert.match(result.body.error, /truncated or invalid JSON/i);
  });

  it('surfaces provider rate limits without switching to another hosted model', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'trigger rate limit',
    });
    assert.equal(result.status, 429);
    assert.match(result.body.error, /rate limit/i);
  });

  it('surfaces provider authentication errors without hiding the credential problem', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'trigger auth failure',
    });
    assert.equal(result.status, 401);
    assert.match(result.body.error, /authentication failed/i);
  });

  it('uses only the configured local Ollama model for Auto fallback', async () => {
    const requestCount = providerRequests.length;
    const result = await solve({
      modelMode: 'auto',
      textInput: 'trigger rate limit',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.provider.name, 'ollama');
    assert.equal(result.body.provider.fallbackUsed, true);
    assert.match(result.body.provider.fallbackReason, /rate limit/i);
    assert.equal(providerRequests.length, requestCount + 1);
  });

  it('keeps the independent proof verifier endpoint functional', async () => {
    const response = await fetch(`http://127.0.0.1:${appPort}/api/verify-proof`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unknownGoal: 'BD = DC',
        knownInformation: ['D is the midpoint of BC'],
        proofSteps: [{
          stepNumber: 1,
          statement: 'BD = DC',
          reason: 'Definition of midpoint',
          verified: false,
        }],
        diagram: {
          points: [],
          segments: [],
          relationships: {
            midpoints: [{ pointId: 'D', segmentP1: 'B', segmentP2: 'C' }],
          },
        },
      }),
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.status, 'VERIFIED');
    assert.equal(result.finalGoalEstablished, true);
  });

  it('returns a useful timeout message for a stalled provider response', async () => {
    const result = await solve({
      modelMode: 'gemini',
      textInput: 'trigger timeout',
    });
    assert.equal(result.status, 503);
    assert.match(result.body.error, /timed out/i);
  });
});
