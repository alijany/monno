/**
 * `uuid` ships ESM-only builds that Jest's CommonJS transform chokes on, which
 * is why `package.json`'s `moduleNameMapper` has always pointed at this path.
 * The file itself was missing, so any suite that transitively reached `uuid` —
 * through `@nestjs/schedule`, for one — failed to resolve rather than failing a
 * test. Deterministic on purpose: a test that cares about the value should set
 * it, and one that doesn't should not vary between runs.
 */
let counter = 0;

export function v4(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
}

export default { v4 };
