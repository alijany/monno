/**
 * Local-only mock reads for the public tour surface — see `tours.mock.ts`.
 * Kept apart from the data so importing the flag never bundles the mocks.
 * `NODE_ENV` is inlined at build time, so a production build drops them.
 */
export const MOCK_TOURS_ENABLED =
  process.env.NODE_ENV !== 'production' &&
  process.env.NEXT_PUBLIC_MOCK_TOURS === 'true';
