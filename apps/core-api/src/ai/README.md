# AI Module

Reusable AI infrastructure built on [OpenRouter](https://openrouter.ai). Other
modules call `AiService` directly; extraction validation is the only consumer
today.

Every API call records token usage and cost in `AiUsageEntity`, ready to wire into subscription billing.

## Parked: chat and background tasks

The module also shipped two user-facing surfaces — **Chat** (streaming
multi-turn conversations) and **Tasks** (async completions via a Bull queue) —
together with their `/dashboard/ai-chat` and `/dashboard/ai-tasks` screens.
Neither is used in this phase, so their controllers, services, DTOs and queue
processor are removed; restore them from git history when the feature is on the
roadmap again.

`AiChatSessionEntity`, `AiChatMessageEntity` and `AiTaskEntity` are still
registered in `AiModule` even though nothing reads them. Unregistering them
would make the next generated migration drop their tables, so they stay and the
schema is untouched.

## Configuration

```env
OPENROUTER_API_KEY=sk-or-v1-...
```

Default model: `openai/gpt-4o-mini` (override per session/task via `model` field).

## API Endpoints

All routes require `Authorization: Bearer <jwt>`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/ai/usage` | User's token/cost summary |
| GET | `/api/v1/ai/usage/admin` | All usage (admin only) |

The `/api/v1/ai/chat/*` and `/api/v1/ai/tasks` routes are gone with the parked
surfaces described above.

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
