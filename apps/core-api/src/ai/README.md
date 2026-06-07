# AI Module

Reusable AI infrastructure built on [OpenRouter](https://openrouter.ai). Covers two use cases:

- **Chat** — streaming, multi-turn conversations stored in the database
- **Tasks** — async background completions via Bull queue

Every API call records token usage and cost in `AiUsageEntity`, ready to wire into subscription billing.

## Configuration

```env
OPENROUTER_API_KEY=sk-or-v1-...
```

Default model: `openai/gpt-4o-mini` (override per session/task via `model` field).

## API Endpoints

All routes require `Authorization: Bearer <jwt>`.

| Method | Path | Description |
|---|---|---|
| POST | `/api/v1/ai/chat/sessions` | Create chat session |
| GET | `/api/v1/ai/chat/sessions` | List user's sessions |
| GET | `/api/v1/ai/chat/sessions/:id` | Get session with messages |
| DELETE | `/api/v1/ai/chat/sessions/:id` | Delete session |
| POST | `/api/v1/ai/chat/sessions/:id/stream` | Send message — streams SSE response |
| POST | `/api/v1/ai/tasks` | Submit background task |
| GET | `/api/v1/ai/tasks` | List user's tasks |
| GET | `/api/v1/ai/tasks/:id` | Get task status + result |
| GET | `/api/v1/ai/usage` | User's token/cost summary |
| GET | `/api/v1/ai/usage/admin` | All usage (admin only) |

### Streaming format (`/stream` endpoint)

The endpoint writes SSE lines until done:

```
data: {"type":"chunk","content":"Hello"}
data: {"type":"chunk","content":" world"}
data: {"type":"done"}
```

On error: `data: {"type":"error","message":"..."}`.

## Using from other modules

`AiModule` exports `AiService` and `AiUsageService`.

```typescript
import { AiService } from 'src/ai/ai.service';

// one-shot completion
const result = await this.aiService.complete({
  model: 'openai/gpt-4o-mini',
  messages: [{ role: 'user', content: 'Summarize this.' }],
});
// result: { content, inputTokens, outputTokens, costUsd }

// streaming
for await (const token of this.aiService.streamComplete({ model, messages })) {
  // token is a string chunk
}
```

## ESM/CJS note

`@openrouter/sdk` is ESM-only. The module uses a factory provider with `await import('@openrouter/sdk')` so NestJS (CJS) can load it without issues. `import type` from the SDK works fine — types are erased at compile time.

## Usage → billing integration

When the subscription module is active, call `AiUsageService.sumByUser(userId)` to get `{ totalCostUsd, requestCount }` and enforce plan limits before each AI call.
