import { readFileSync } from 'fs';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { join } from 'path';

/**
 * Serves one source of `reference-corpus/` on a loopback port, so pipeline
 * tests exercise real HTTP — status codes, redirects, timeouts — without
 * touching any live site. Test-only; nothing in the application imports it.
 */

export type ReferenceSourceName = 'iranian-persian' | 'foreign-english';

export interface ReferenceSiteDefinition {
  source: string;
  entry: string;
  /** Path + query -> page file in the source folder. */
  routes: Record<string, string>;
  /** Path + query -> redirect location (301). */
  redirects?: Record<string, string>;
  /** Path -> body of a small JPEG-typed response. */
  images?: Record<string, string>;
}

/** Writes a response; `attempt` counts this path's requests from 1. */
export type RouteHandler = (
  res: ServerResponse,
  attempt: number,
  req: IncomingMessage,
) => void;

export interface ReferenceSite {
  origin: string;
  definition: ReferenceSiteDefinition;
  /** The recipe that reads this source, as a fresh parsed copy. */
  recipe(): Record<string, unknown>;
  /** A page file's HTML as stored in the corpus. */
  page(file: string): string;
  /** Every request received, as path + query, in order. */
  hits: string[];
  hitCount(path: string): number;
  /** Replace one path's response: HTML to serve, or a handler. */
  override(path: string, response: string | RouteHandler): void;
  /** Drop overrides and the request log. */
  reset(): void;
  close(): Promise<void>;
}

export const respond = {
  status:
    (code: number): RouteHandler =>
    (res) => {
      res.writeHead(code, { 'Content-Type': 'text/plain' });
      res.end(`HTTP ${code}`);
    },
  /** Fail the first `times` requests with `code`, then serve `then`. */
  failFirst:
    (times: number, code: number, then: RouteHandler): RouteHandler =>
    (res, attempt, req) =>
      attempt <= times
        ? respond.status(code)(res, attempt, req)
        : then(res, attempt, req),
  redirect:
    (location: string, code = 302): RouteHandler =>
    (res) => {
      res.writeHead(code, { Location: location });
      res.end();
    },
  /** Accept the request and never answer it. */
  hang: (): RouteHandler => () => undefined,
};

export async function serveReferenceSite(
  name: ReferenceSourceName,
): Promise<ReferenceSite> {
  const dir = join(__dirname, 'reference-corpus', name);
  const definition = JSON.parse(
    readFileSync(join(dir, 'site.json'), 'utf8'),
  ) as ReferenceSiteDefinition;
  const page = (file: string) => readFileSync(join(dir, file), 'utf8');

  const hits: string[] = [];
  const overrides = new Map<string, string | RouteHandler>();

  const corpusHandler = (path: string): RouteHandler | undefined => {
    const location = definition.redirects?.[path];
    if (location) return respond.redirect(location, 301);
    const file = definition.routes[path];
    if (file) return html(page(file));
    const image = definition.images?.[path.split('?')[0]];
    if (image !== undefined) {
      return (res) => {
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        res.end(Buffer.from(image));
      };
    }
    return undefined;
  };

  const server = createServer((req, res) => {
    const path = req.url ?? '/';
    hits.push(path);
    const attempt = hits.filter((hit) => hit === path).length;
    const override = overrides.get(path);
    const handler =
      typeof override === 'string'
        ? html(override)
        : override ?? corpusHandler(path) ?? respond.status(404);
    handler(res, attempt, req);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${port}`,
    definition,
    recipe: () => JSON.parse(page('recipe.json')),
    page,
    hits,
    hitCount: (path) => hits.filter((hit) => hit === path).length,
    override: (path, response) => overrides.set(path, response),
    reset: () => {
      overrides.clear();
      hits.length = 0;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

function html(body: string): RouteHandler {
  return (res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  };
}
