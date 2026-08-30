import { HttpModule, HttpService } from '@nestjs/axios';
import { DynamicModule, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { installOutboundInterceptor } from './outbound.interceptor.classify';
import { getProxyAgent, redactProxyUrl } from './outbound.provider.agent';

/** `off` dials direct exactly as before; `require` refuses to boot without a URL. */
export type OutboundProxyMode = 'off' | 'require';

const DEFAULT_CONNECT_TIMEOUT_MS = 5000;
const DEFAULT_REQUEST_TIMEOUT_MS = 20000;

export class OutboundProxyNotConfiguredError extends Error {
  constructor() {
    super(
      'OUTBOUND_PROXY_MODE=require but OUTBOUND_PROXY_URL is not set — refusing to start rather than dialling Meta from the origin IP.',
    );
    this.name = 'OutboundProxyNotConfiguredError';
  }
}

interface OutboundSettings {
  mode: OutboundProxyMode;
  url: string;
  connectTimeoutMs: number;
  requestTimeoutMs: number;
}

function readNumber(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Read and validate the outbound settings, or refuse to start.
 *
 * The throw is the whole point of `require`: a production server whose proxy
 * variables were forgotten must fail at boot, loudly, in the same fail-closed
 * spirit as `TokenCipherService` refusing to store a plaintext token. There is
 * deliberately no "prefer" mode — a silent direct fallback is the origin-IP
 * leak this module exists to prevent.
 */
function readSettings(config: ConfigService): OutboundSettings {
  const mode =
    config.get<string>('OUTBOUND_PROXY_MODE') === 'require' ? 'require' : 'off';
  const url = (config.get<string>('OUTBOUND_PROXY_URL') ?? '').trim();

  if (mode === 'require' && !url) {
    throw new OutboundProxyNotConfiguredError();
  }

  return {
    mode,
    url,
    connectTimeoutMs: readNumber(
      config.get<string>('OUTBOUND_CONNECT_TIMEOUT_MS'),
      DEFAULT_CONNECT_TIMEOUT_MS,
    ),
    requestTimeoutMs: readNumber(
      config.get<string>('OUTBOUND_REQUEST_TIMEOUT_MS'),
      DEFAULT_REQUEST_TIMEOUT_MS,
    ),
  };
}

/** Whether the proxy is actually in use, as opposed to merely configurable. */
function isProxied(settings: OutboundSettings): boolean {
  return settings.mode === 'require' && !!settings.url;
}

/**
 * The axios defaults for the proxied instance.
 *
 * In `off` mode this is empty on purpose: no agent, no timeout, no interceptor.
 * When the proxy is not in use these calls have to behave exactly as they did
 * before it existed, and a 20s request budget where there was none is a
 * behavior change, not a safety net.
 */
function outboundAxiosConfig(config: ConfigService): Record<string, unknown> {
  const settings = readSettings(config);

  if (!isProxied(settings)) return {};

  const agent = getProxyAgent(settings.url, settings.connectTimeoutMs);

  return {
    httpAgent: agent,
    httpsAgent: agent,
    timeout: settings.requestTimeoutMs,
    // The agent is the only route out. `proxy: false` stops axios also
    // honouring an ambient HTTP_PROXY and stacking a second hop on top.
    proxy: false,
  };
}

/**
 * Instances already carrying the interceptor. `forFeature()` is imported by two
 * modules, and installing the same handler twice would report every transport
 * failure twice.
 */
const instrumented = new WeakSet<object>();

/**
 * Registered once, at module scope, so both `forFeature()` callers name the
 * same dynamic module and therefore share one axios instance — and with it one
 * SOCKS handshake pool.
 */
const proxiedHttpModule = HttpModule.registerAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: outboundAxiosConfig,
});

/**
 * The HTTP transport for the two things that must leave through the proxy:
 * `src/instagram/` — the only code that talks to Meta
 * (`docs/engine/e2-engagement-agent.md` §4) — and the Telegram notification
 * channel.
 *
 * Nothing else uses it. The other `HttpModule` importers (auth, sms, tour,
 * crawler, extraction) keep dialling direct, and the SMS provider especially:
 * it is domestic, and reaching it through a foreign exit would be a regression.
 *
 * Registering `HttpModule` **with options** is what buys that separation: the
 * configured instance is handed to this module's importers, while a bare
 * `HttpModule` importer keeps the unconfigured one. Verified 2026-08-29 by
 * reading the agent off the instance each consumer was actually injected —
 * `InstagramPublishService` and `TelegramNotificationChannel` held the
 * `SocksProxyAgent`, `SmsService` held none. Check it that way if you change
 * this: resolving `HttpService` from the container instead finds whichever
 * instance it likes and proves nothing.
 */
@Module({})
export class OutboundHttpModule {
  static forFeature(): DynamicModule {
    return {
      module: OutboundHttpModule,
      imports: [proxiedHttpModule],
      providers: [
        {
          // Eagerly constructed at bootstrap, which is what installs the
          // interceptor before any worker or cron can make a call.
          provide: 'OUTBOUND_HTTP_READY',
          inject: [HttpService, ConfigService],
          useFactory: (http: HttpService, config: ConfigService) => {
            const settings = readSettings(config);
            const logger = new Logger(OutboundHttpModule.name);

            if (!isProxied(settings)) {
              logger.log(
                'OUTBOUND_PROXY_MODE=off — Instagram and Telegram calls dial direct.',
              );
              return false;
            }

            if (!instrumented.has(http.axiosRef)) {
              installOutboundInterceptor(
                http.axiosRef,
                redactProxyUrl(settings.url),
              );
              instrumented.add(http.axiosRef);
            }

            return true;
          },
        },
      ],
      exports: [proxiedHttpModule],
    };
  }
}
