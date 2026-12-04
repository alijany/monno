# PWA — Frontend Application

Next.js 16 progressive web application with domain-driven architecture, SSR/RSC support, and built-in auth.

## Architecture Overview

- **Domain-based organization**: Each business domain is self-contained under `src/app/[locale]/<domain>/`
- **Localized**: every visitor gets Persian for now; every route is still statically rendered per locale
- **Type-safe API layer**: All HTTP via `src/libs/api/api.util.fetcher.ts` + SWR helpers
- **Role-based auth**: JWT + OTP with multi-role support and route protection

## Project Structure

```
src/
  app/[locale]/   Next.js App Router — every route lives under the locale segment
  i18n/           Localization config, routing, middleware helpers
  messages/       Message catalogs (fa.json, en.json)
  components/     Shared components used across 2+ domains
    auth/         Authentication system (global by design)
    dashboard/    Dashboard shell (navbar, sidebar, layout)
  ui/             Design system
    atoms/        Primitive components (Button, Input, Modal…)
    molecules/    Composite components (DataView, Pagination, Tabs…)
  libs/           Shared utilities
    api/          fetcher, SWR helpers, error types
    format/       Formatting utilities
    style/        Style helpers
  assets/         Static assets
```

Domain-local code stays inside `src/app/[locale]/<domain>/`. Only move code to `src/libs/` or `src/components/` when it is used by two or more domains.

## Visual design

Read [`DESIGN_LANGUAGE.md`](DESIGN_LANGUAGE.md) before designing, implementing, or
reviewing any UI. It defines the approved visual principles, tokens, component state
contracts, RTL rules, and design-QA checks.

It covers the whole app: shared foundations first, then per-surface rules for public
pages and for the dashboard. Read the shared foundations plus the section for the surface
you are touching.

The dashboard shell (`src/components/dashboard/`) and the shared primitives (`src/ui/`)
have been migrated to it and are the reference implementations — read those first for an
example of a rule in practice. Domain pages under `src/app/[locale]/dashboard/` have not
been migrated; the document's "Drift register" names what is left and its target.
Converge a listed deviation when an approved task already touches that surface; do not
open a speculative styling sweep, and do not copy a drifted pattern into new code.

When an approved visual decision or token changes, update `DESIGN_LANGUAGE.md` together
with `tailwind.config.ts`, `src/app/globals.css`, or the affected shared primitives so the
written and implemented systems do not drift.

## File Naming Convention

Pattern: `domain.type.purpose.ext`

```
items.types.item.ts
items.api.ts                   # SWR hooks + fetcher calls for this domain
items.component.list.tsx
items.component.add-form.tsx
```

## API Integration Pattern

All domains follow this exact pattern — no exceptions.

### 1. Fetcher utilities (`src/libs/api/api.util.fetcher.ts`)

Use the pre-built fetcher helpers. They handle auth tokens, 401 refresh, and error throwing automatically.

```typescript
import {
  fetcher,         // GET
  postFetcher,     // POST  — signature: (url, { arg }) => Promise<R>
  patchFetcher,    // PATCH — signature: (url, { arg }) => Promise<R>
  putFetcher,      // PUT   — signature: (url, { arg }) => Promise<R>
  deleteFetcher,   // DELETE
  formDataFetcher, // multipart POST
} from '@/libs/api/api.util.fetcher';
```

### 2. SWR helpers (`src/libs/api/api.hook.use-swr-helper.ts`)

Always wrap `useSWR` / `useSWRMutation` with these helpers instead of destructuring raw SWR.

```typescript
import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';

// useSwrHelper returns: { data, error, isLoading, refresh, reset, mutate }
// useSwrMutationHelper returns: { data, error, isLoading, submit, reset }
```

### 3. Domain API file (`<domain>.api.ts`)

Co-locate all hooks and fetcher calls for a domain in a single `<domain>.api.ts` file.

```typescript
// src/app/[locale]/items/items.api.ts
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { fetcher, postFetcher, patchFetcher, deleteFetcher } from '@/libs/api/api.util.fetcher';
import { useSwrHelper, useSwrMutationHelper } from '@/libs/api/api.hook.use-swr-helper';
import { Item, CreateItemDto, ItemsResponse } from './items.types';

// GET list
export function useItems() {
  return useSwrHelper(useSWR<ItemsResponse>('/items', fetcher));
}

// GET single
export function useItem(id: string) {
  return useSwrHelper(useSWR<Item>(`/items/${id}`, fetcher));
}

// POST
export function useCreateItem() {
  return useSwrMutationHelper(useSWRMutation('/items', postFetcher<CreateItemDto, Item>));
}

// PATCH
export function useUpdateItem(id: string) {
  return useSwrMutationHelper(useSWRMutation(`/items/${id}`, patchFetcher<Partial<CreateItemDto>, Item>));
}
```

### 4. DataView component (`src/ui/molecules/dataView/ui.data-view.tsx`)

Always use `DataView` to render async data — it handles loading, error, and empty states automatically. Import it from `@/ui/molecules`.

```typescript
import { DataView } from '@/ui/molecules';

// Props: data, error, isLoading, isEmpty?, onRetry?, errorTitle?, errorMessage?,
//        emptyMessage?, emptyIcon?, variant? ("card" | "inline"), className, ...divProps
```

```tsx
'use client';
import { DataView } from '@/ui/molecules';
import { useItems } from './items.api';

export function ItemsPage() {
  const { data, error, isLoading, refresh } = useItems();

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      isEmpty={(d) => !d?.items.length}
      emptyMessage="No items found"
      onRetry={refresh}
    >
      {data?.items.map((item) => (
        <div key={item.id}>{item.name}</div>
      ))}
    </DataView>
  );
}
```

### 5. Mutations with refresh

```tsx
export function AddItemForm({ onSuccess }: { onSuccess: () => void }) {
  const { submit, isLoading, error } = useCreateItem();

  const handleSubmit = async (dto: CreateItemDto) => {
    await submit(dto);
    onSuccess(); // call refresh() from the parent's useSwrHelper
  };
  // ...
}

// In the parent page:
const { data, error, isLoading, refresh } = useItems();
<AddItemForm onSuccess={refresh} />
```

## Adding a New Domain

```bash
mkdir -p 'src/app/[locale]/items'
touch 'src/app/[locale]/items/page.tsx'
touch 'src/app/[locale]/items/items.types.ts'
touch 'src/app/[locale]/items/items.api.ts'
touch 'src/app/[locale]/items/items.component.list.tsx'
```

Checklist:
1. Define types in `items.types.ts`
2. Write SWR hooks in `items.api.ts` using fetcher + SWR helpers
3. Use `DataView` in components — never write manual loading/error/empty branches
4. Protect routes with `ProtectedRoute` or `RoleProtectedRoute` (see Auth below)

## Authentication

The auth system (`src/components/auth/`) is global and already wired into the root layout.

### Route Protection

```tsx
import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { Role } from '@/components/auth/auth.constants.roles';

// Any authenticated user
export default function Page() {
  return <ProtectedRoute><Content /></ProtectedRoute>;
}

// Specific roles only
export default function AdminPage() {
  return (
    <RoleProtectedRoute allowedRoles={[Role.ADMIN]}>
      <AdminContent />
    </RoleProtectedRoute>
  );
}
```

### Using Auth in Client Components

```tsx
'use client';
import { useAuth } from '@/components/auth/auth.context.provider';

export function MyComponent() {
  const { user, isAuthenticated, isLoading, logout, hasRole } = useAuth();
}
```

### Role System

```typescript
export enum Role {
  ADMIN = 'admin',
  USER = 'user',
  MODERATOR = 'moderator',
  GUEST = 'guest',
}
```

## Localization

Every visitor gets the default language, Persian; browser language is ignored.
A manual switch is planned but not built, so do not add one without a brief. To
check English, set `LOCALE_OVERRIDE=en` and restart. See
`docs/engine/localization.md` for the full design.

Four rules matter when writing components:

```tsx
// 1. Strings come from the catalog — works in both server and client components
import { useTranslations } from 'next-intl';
const t = useTranslations('nav');
<span>{t('tours')}</span>

// 2. Navigation comes from the i18n helpers, never next/link or next/navigation.
//    `usePathname` here returns the path WITHOUT the /en prefix, which is what
//    active-route checks need.
import { Link, useRouter, usePathname } from '@/i18n/i18n.navigation';

// 3. Numbers and dates go through the formatter — never toLocaleString('fa-IR').
//    `fa` resolves to Persian digits AND the Jalali calendar automatically.
import { useFormatter } from 'next-intl';
const format = useFormatter();
format.number(price, 'integer');      // ۱۲٬۵۰۰
format.dateTime(departsAt, 'short');  // ۱۶ مرداد ۱۴۰۵

// 4. Calendars: display via the formatter, arithmetic via calendarFns.
//    `fa` draws a Jalali month, every other locale a Gregorian one.
import { calendarFns, weekdayLabels } from '@/i18n/i18n.util.calendar';
const { startOfMonth, addMonths } = calendarFns(locale);
```

Server pages need no `setRequestLocale` — the locale comes from
`next/root-params` in `i18n.request.ts`. Just keep `generateStaticParams`.

Adding a string: put it in `src/messages/fa.json` (its shape is the type source
of truth), then `en.json`. A missing key fails `pnpm lint`.

Client bundle: the root layout ships only `common`, `nav`, `footer`, `format`.
Area-specific namespaces are added by that area's own layout — see
`app/[locale]/dashboard/layout.tsx`. Widen there, not at the root.

Bidi: `<html dir>` is per-locale, which turns on Tailwind's `rtl:`/`ltr:`
variants. Use logical utilities (`ms/me`, `ps/pe`, `start/end`, `text-start`,
`border-s/border-e`) and `gap-*` rather than `space-x-* space-x-reverse`.

Fonts: Yekan Bakh for `fa`, Inter for everything else — chosen in
`app/[locale]/layout.tsx` via one `font-yekan`/`font-inter` class, never both.
Both loaders use `preload: false`; changing that reintroduces a cross-locale
font download, so verify with a network trace, not by reading the build output
(see `docs/engine/localization.md`).

Legal pages (`privacy`, `terms`, `data-deletion`) are `page.tsx` orchestrators
that pick `<Domain>ContentFa` or `<Domain>ContentEn` via `getLocale()`. Both
versions are maintained product copy; update them together when wording or a
data flow changes.

## Commands

```bash
pnpm --filter pwa dev          # dev server on :8000
pnpm --filter pwa build        # production build
pnpm --filter pwa lint         # ESLint check
pnpm --filter pwa type-check   # TypeScript check
```

## Runtime and browser validation

Follow the repository-root `.devcontainer/README.md`; it owns the runtime,
Playwright, login, and container-network procedures. For UI or journey changes,
linting and HTTP status checks are necessary but not sufficient:

1. Start `pnpm dev:back` when the page reads API data, then `pnpm dev:front`.
2. Load the changed route through nginx on `http://127.0.0.1/` and verify its
   relevant `/api/v1/` request independently.
3. Open the route with the Playwright MCP server (`browser_navigate` to
   `http://127.0.0.1/` or `http://127.0.0.1/en`), inspect the accessibility
   snapshot (`browser_snapshot`), and capture a screenshot
   (`browser_take_screenshot`) for visual review.
4. Exercise the changed interaction and important loading, empty, error, and
   success states when they are part of the change (`browser_click`,
   `browser_type`, then re-snapshot).
5. Check both `fa` (RTL) and `en` when layout or localized copy can differ, then
   close the tab (`browser_close`).

For dashboard or admin-only routes, sign in with the OTP flow in
`.devcontainer/README.md`; never add an auth bypass for validation. Playwright
is the default browser path for frontend QA here.

## Troubleshooting

- **Hydration errors**: ensure data passed from Server → Client Components is serializable
- **Route stopped prerendering**: do not trust the build summary — it still prints `●` while emitting no HTML. Check `find .next/server/app -name '*.html' | wc -l` (expect 44). Cause is almost always something reading the locale from a request API instead of `next/root-params`
- **`MISSING_MESSAGE` in a client component**: its namespace is not in any `NextIntlClientProvider` above it — add it to the nearest area layout
- **Catalog edits not appearing in `next dev`**: keep each locale as an explicit import in
  `i18n.request.ts` so Turbopack tracks the JSON files. If a key still renders missing after
  recompilation and reload, inspect the active dev server output; do not start a second server
  against the same `.next` directory or restart a server you do not own.
- **Active nav link stops highlighting under `/en`**: `usePathname` was imported from `next/navigation` instead of `@/i18n/i18n.navigation`
- **SWR cache stale**: call `refresh()` from `useSwrHelper` after mutations; pass `onSuccess={refresh}` to forms
- **Type errors**: import types only from the owning domain — avoid cross-domain type imports
- **Auth token issues**: clear localStorage and re-login; check JWT expiration settings

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
