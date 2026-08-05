import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

/** Ciphertext prefix, so the format can change without ambiguity later. */
const FORMAT_VERSION = 'v1';

export class TokenCipherNotConfiguredError extends Error {
  constructor() {
    super(
      'TOKEN_ENCRYPTION_KEY is not set (or is not 32 bytes) — refusing to handle third-party credentials.',
    );
    this.name = 'TokenCipherNotConfiguredError';
  }
}

/**
 * AES-256-GCM for credentials we hold on someone else's behalf — today the
 * agency's long-lived Instagram token (docs/engine/e2-engagement-agent.md §10).
 *
 * Fails closed by design: with no usable key, encryption throws rather than
 * storing a token in the clear. A misconfigured server must break the connect
 * flow loudly, never persist a plaintext credential quietly.
 *
 * Key: `TOKEN_ENCRYPTION_KEY`, 32 bytes as 64 hex chars or base64. Generate with
 * `openssl rand -hex 32`. Rotating it invalidates every stored token — accounts
 * must reconnect (the UI surfaces that as an expired connection).
 */
@Injectable()
export class TokenCipherService {
  private readonly logger = new Logger(TokenCipherService.name);
  private readonly key: Buffer | null;

  constructor(private readonly configService: ConfigService) {
    this.key = this.parseKey(
      this.configService.get<string>('TOKEN_ENCRYPTION_KEY'),
    );

    if (!this.key) {
      this.logger.warn(
        'TOKEN_ENCRYPTION_KEY missing or invalid — Instagram account connection will be refused until it is set.',
      );
    }
  }

  /** Whether a usable key is configured; lets callers fail early with a clear message. */
  get isConfigured(): boolean {
    return this.key !== null;
  }

  encrypt(plaintext: string): string {
    if (!this.key) {
      throw new TokenCipherNotConfiguredError();
    }

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    return [
      FORMAT_VERSION,
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      ciphertext.toString('base64'),
    ].join(':');
  }

  decrypt(payload: string): string {
    if (!this.key) {
      throw new TokenCipherNotConfiguredError();
    }

    const [version, ivPart, tagPart, ciphertextPart] = payload.split(':');

    if (version !== FORMAT_VERSION || !ivPart || !tagPart || !ciphertextPart) {
      throw new Error('Unrecognised ciphertext format.');
    }

    const iv = Buffer.from(ivPart, 'base64');
    const authTag = Buffer.from(tagPart, 'base64');

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
      throw new Error('Corrupt ciphertext envelope.');
    }

    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(authTag);

    // Throws on tampering (GCM tag mismatch) — that is the point of GCM here.
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** Accepts 64 hex chars or base64; anything that is not exactly 32 bytes is rejected. */
  private parseKey(raw?: string): Buffer | null {
    if (!raw) return null;

    const trimmed = raw.trim();
    const candidate = /^[0-9a-fA-F]{64}$/.test(trimmed)
      ? Buffer.from(trimmed, 'hex')
      : Buffer.from(trimmed, 'base64');

    return candidate.length === KEY_BYTES ? candidate : null;
  }
}
