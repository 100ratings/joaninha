# Joaninha AI bridge (V170)

Public endpoint: `https://joaninha-ai.omentalistademian.workers.dev`

Worker: `joaninha-ai`; module: `joaninha-ai.mjs`; SQLite Durable Object `PrivateConfig` bound as `AI_CONFIG`. Initial migration tag: `v1`.

Required Worker secrets (never commit their values):

- `APP_ACCESS_TOKEN`: a random private pairing code (at least 32 URL-safe characters).
- `KEY_ENCRYPTION_SECRET`: independently-generated random 32-byte AES key, base64-encoded. Preserve it when redeploying or changing the access token.

The API key is validated before replacement and stored as AES-GCM ciphertext in the Durable Object. The browser remembers only its pairing code and preferences. To revoke an old device, rotate `APP_ACCESS_TOKEN` in the Worker dashboard and pair your devices again; do not rotate the encryption secret unless intentionally re-entering the OpenAI API key.

Authenticated POST endpoints: `/status`, `/key`, `/test`, `/respond`. Origins are restricted to the GitHub Pages origin and the IPA's opaque local origin; the pairing code is required regardless of origin. The server limits potential model calls to 12 in one minute and 150 per UTC day. The OpenAI model is `gpt-4.1-mini`, with bounded input/output and no application-level conversation storage. OpenAI charges for actual calls subject to that account's billing.

The fallback option starts off. Every previously recognized list stays local, including errors from a recognized local function. ShitBot activation is local, the personalized description uses one API call, and the final prediction is local. Only previous general AI replies are included as context, not local magic lists.

Checks: `node --test tests/*.test.cjs`. Mocked tests do not call the real OpenAI API.
