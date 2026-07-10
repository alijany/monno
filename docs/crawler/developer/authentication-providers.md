# Implementing Authentication Providers

A `CrawlerAuthProvider` (`providers/crawler-auth.interface.ts`) encapsulates how a site logs
in. The platform drives the interactive OTP state machine
([authentication-lifecycle.md](../architecture/authentication-lifecycle.md)) and calls your
provider at each transition.

## The interface

```ts
interface CrawlerAuthProvider {
  startLogin(input: StartLoginInput): Promise<AuthChallenge>;   // "send" the OTP
  submitOtp(input: SubmitOtpInput): Promise<AuthResult>;        // verify -> session
  checkSession(session: AuthSessionData): Promise<CrawlerAuthStatus>;
  logout(session: AuthSessionData): Promise<void>;
}
```

- `StartLoginInput` = `{ sessionId, phone }`. `sessionId` is stable per target
  (`target-<id>`) — use it as the browser-gateway `userId`/profile key.
- `AuthChallenge` = `{ challengeRef, message? }`. `challengeRef` correlates start→verify
  (e.g. the sidecar tab id); it is persisted on the session.
- `SubmitOtpInput` = `{ sessionId, phone, otp, challengeRef? }`.
- `AuthResult` = `{ status, session?, expiresAt? }`. On success return
  `status: LOGGED_IN` and an opaque `session` payload (cookies/tokens). The service stores it
  as `sessionData` and never returns it to the client.

## Contract & expectations

- **Idempotent-ish start.** `startLogin` may be called again if the user retries.
- **Don't throw for "wrong code".** Return `status: ERROR` for an invalid OTP; reserve
  thrown exceptions for unexpected failures (the service catches them → `ERROR` + `lastError`).
- **Keep `sessionData` opaque & minimal.** Only what `crawl()`/`checkSession()` need.
- **`checkSession`** lets the platform re-validate before a crawl (return `LOGGED_IN` or
  `LOGIN_REQUIRED`). **`logout`** should best-effort revoke server-side, then the service
  clears local state.

## A browser-driven implementation, sketched

For a site whose login lives behind a real browser (via `BrowserGateway`):

```ts
@Injectable()
export class AcmeAuthProvider implements CrawlerAuthProvider {
  constructor(@Inject(BROWSER_GATEWAY) private readonly browser: BrowserGateway) {}

  async startLogin({ sessionId, phone }: StartLoginInput): Promise<AuthChallenge> {
    const tab = await this.browser.createTab({ sessionId, url: 'https://acme.example/login' });
    // navigate to login, type phone, submit — the site SMSes a code
    return { challengeRef: tab.id };
  }

  async submitOtp({ sessionId, otp, challengeRef }: SubmitOtpInput): Promise<AuthResult> {
    // reuse challengeRef as the tab id, type the OTP, verify
    const cookies = await this.browser.exportCookies(sessionId); // see caveat below
    return { status: CrawlerAuthStatus.LOGGED_IN, session: { cookies } };
  }

  async checkSession(): Promise<CrawlerAuthStatus> { /* re-validate stored cookies */ }
  async logout(): Promise<void> { /* clear local/server state */ }
}
```

> The shipped `CamofoxBrowserGateway.exportCookies()` throws — Camoufox persists
> profiles/cookies server-side per `userId` rather than exposing an export endpoint. Real
> session persistence should rely on `destroySession`/re-probing instead; see
> [browser-gateway-camofox.md](./browser-gateway-camofox.md).

## Wiring

Register the auth provider class in your domain module and return it from your
`CrawlerProvider.getAuthProvider()`. The `CrawlSessionService` resolves it through the
provider — you never call it directly from controllers.
