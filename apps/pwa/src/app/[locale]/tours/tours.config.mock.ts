/**
 * Local-only mock reads for the public tour surface — see `tours.mock.ts`.
 * Kept apart from the data so importing the flag never loads the mocks. Every
 * `import('./tours.mock')` must also test `NODE_ENV` inline, or the production
 * build still emits the data as an unused chunk.
 */
export const MOCK_TOURS_ENABLED =
  process.env.NODE_ENV !== 'production' &&
  process.env.NEXT_PUBLIC_MOCK_TOURS === 'true';
