<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# GeoProof

GeoProof currently provides multimodal AI geometry reasoning and an explicit pending-verification state. AI-generated proof steps and evaluation values are shown as unverified/not evaluated until a separate independent verifier and benchmark evaluation engine validate them.

The React/Vite application is in `frontend/`, the Express API and backend tests are in `backend/`, and shared request/response types and validation are in `shared/`.

```text
frontend/
  src/
    components/
    data/
    utils/
backend/
  src/
    geometry/
    providers/
  tests/
  scripts/
shared/
```

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies: `npm install`
2. Set server-only provider settings in the root `.env` file (see `.env.example`). Never expose these values through `VITE_*` variables.
3. Start the backend in one terminal: `npm run dev:backend`
4. Start the frontend in a second terminal: `npm run dev:frontend`

Open [http://localhost:5173](http://localhost:5173). The frontend proxies `/api` requests to the backend at `http://127.0.0.1:3001` by default. Set `PORT` in `.env` to change the backend port; set `BACKEND_URL` if the backend runs at a different address. The backend health check is at `http://127.0.0.1:3001/api/health`.

## Deployment

Set `VITE_API_URL` in the Vercel project to the backend origin, without a trailing slash (for example, `https://geoproof-backend.onrender.com`). This is a build-time frontend variable. The solve and proof-verification requests use it as their API base URL; if it is unset, local development continues to use the Vite `/api` proxy.

Set `CORS_ORIGINS` in Render to a comma-separated list of allowed frontend origins. It defaults to `https://geo-proof.vercel.app`. The backend handles JSON preflight requests and exposes `/api/solve-geometry` and `/api/verify-proof`; no Vercel API rewrite is needed.

## AI providers

Gemini is the primary provider in Auto mode. A temporary Gemini failure may try the configured local Ollama model. Auto mode never falls back to NVIDIA or another potentially paid hosted provider. Gemini, NVIDIA Smart, and Ollama are available as explicit selections; provider and model are included in each AI result.

This version integrates Gemini, NVIDIA Smart, and Ollama; it does not call Z.AI. Provider responses are non-streaming. Plain-text answers and fenced JSON are handled safely, optional diagram/proof fields are normalized, and malformed/truncated responses return a specific API error. Basic arithmetic and rectangle area/perimeter are computed deterministically; these results contain no proof steps and are explicitly marked as calculations, not proofs. AI proof candidates remain unverified until the independent verifier runs.

```env
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-3.6-flash
GEMINI_API_BASE_URL=
OLLAMA_URL=http://127.0.0.1:11434
OLLAMA_MODEL=llama3.2-vision
NVIDIA_API_KEY=
NVIDIA_MISTRAL_MODEL=mistralai/mistral-large-4-1t-a52b
NVIDIA_KIMI_MODEL=moonshotai/kimi-k3.1-pro
NVIDIA_NEMOTRON_MODEL=nvidia/nemotron-3.5-bolt-e4b
AI_PROVIDER_TIMEOUT_MS=300000
PORT=3001
```

`GEMINI_API_BASE_URL` is optional and can point the Gemini SDK at a compatible proxy or local test endpoint. Keep provider credentials server-side.

`NVIDIA_API_KEY` is read only by the backend and must never use a `VITE_` prefix or be placed in frontend code. NVIDIA Smart uses the OpenAI-compatible endpoint at `https://integrate.api.nvidia.com/v1/chat/completions`, with high reasoning effort. Mistral Large 4 and Kimi K3.1 Pro support image input; Nemotron 3.5 Bolt E4B is text-only and is excluded for image requests.

Ollama mode checks `/api/tags` and `/api/show` before calling `/api/chat`. The configured model must already be installed with `ollama pull <model>`. Image input requires a vision-capable selected model; Mistral and Gemini support image input.

## Independent verification

Generated proofs remain `AI_GENERATED` until the user selects **Verify Proof**. The server-side verifier is independent of AI self-reported `verified`, confidence, and guarantee fields. It currently checks structured midpoint, perpendicular, and directly supplied-given rules; unsupported theorem applications return `VERIFICATION_UNAVAILABLE` rather than a pass. Verification results include per-step status, rule, reason, errors, final-goal status, and measured verification time.
