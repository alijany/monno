import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';

/**
 * The one authority on what a partner storefront page may contain (E10-6).
 *
 * A page is Puck's `Data` shape — `{root: {props}, content: [...]}` — and the
 * PWA renders it with Puck's `Render`. Puck itself trusts its data: the editor
 * (brief 031) paints stored values into a same-origin iframe, so anything that
 * reaches the database is something a dashboard will one day execute. Every
 * write therefore passes through `validateStorefrontPage()`, which accepts only
 * the closed block set below, only their fields, only the right value types and
 * lengths, and returns a rebuilt copy holding nothing it did not check.
 *
 * The block and field names are mirrored in the PWA's
 * `storefront.page.manifest.json`; `storefront-page.validator.spec.ts` fails
 * when the two disagree.
 */

/**
 * The presets, then `custom`: a theme the PWA derives from the page's
 * `brandColor`, adjusting every text color so it keeps 4.5:1 contrast.
 */
export const STOREFRONT_THEMES = [
  'meadow',
  'forest',
  'turquoise',
  'sky',
  'harbor',
  'ocean',
  'indigo',
  'lavender',
  'plum',
  'night',
  'sunflower',
  'saffron',
  'sand',
  'clay',
  'custom',
] as const;

/** A brand color: `#rrggbb`, stored upper-case. */
const BRAND_COLOR = /^#[0-9a-fA-F]{6}$/;
export type StorefrontTheme = (typeof STOREFRONT_THEMES)[number];
export const DEFAULT_STOREFRONT_THEME: StorefrontTheme = 'meadow';

export const STOREFRONT_PAGE_LIMITS = {
  blocks: 20,
  blockId: 64,
  heroTitle: 80,
  heroSubtitle: 200,
  gridHeading: 80,
  gridMinItems: 1,
  gridMaxItems: 24,
  richTextChars: 5000,
  /** Nodes of any kind in one rich-text document — bounds the walk. */
  richTextNodes: 2000,
  /** List nesting below the document. */
  richTextListDepth: 3,
  linkHref: 2000,
  faqMinItems: 1,
  faqMaxItems: 12,
  faqQuestion: 200,
  faqAnswer: 1000,
} as const;

/** Where a partner's uploaded logo lives; the id segment ties it to them. */
export const STOREFRONT_LOGO_FOLDER = 'storefront-logos';
const LOGO_KEY = new RegExp(
  `^${STOREFRONT_LOGO_FOLDER}/partner-(\\d+)/[0-9a-f-]{36}\\.(png|jpg|webp)$`,
);

/** Where a partner's uploaded hero photos live; owned the same way as logos. */
export const STOREFRONT_IMAGE_FOLDER = 'storefront-images';
const IMAGE_KEY = new RegExp(
  `^${STOREFRONT_IMAGE_FOLDER}/partner-(\\d+)/[0-9a-f-]{36}\\.(png|jpg|webp)$`,
);

/** A rich-text document: the Tiptap JSON subset the storefront renders. */
export interface RichTextMark {
  type: 'bold' | 'italic' | 'link';
  attrs?: { href: string };
}
export interface RichTextNode {
  type:
    | 'doc'
    | 'paragraph'
    | 'heading'
    | 'bulletList'
    | 'orderedList'
    | 'listItem'
    | 'text';
  attrs?: { level?: 2 | 3; start?: number };
  content?: RichTextNode[];
  text?: string;
  marks?: RichTextMark[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export type StorefrontBlock =
  | {
      type: 'Hero';
      props: {
        id: string;
        title: string;
        subtitle: string;
        /** A photo behind the text, under a scrim that keeps it readable. */
        imageAssetKey?: string;
      };
    }
  | { type: 'PartnerProfile'; props: { id: string } }
  | {
      type: 'TourGrid';
      props: {
        id: string;
        heading: string;
        maxItems: number;
        showFilters: boolean;
      };
    }
  | { type: 'RichText'; props: { id: string; doc: RichTextNode } }
  | { type: 'Faq'; props: { id: string; items: FaqItem[] } };

export type StorefrontBlockType = StorefrontBlock['type'];

export interface StorefrontPageRoot {
  theme: StorefrontTheme;
  logoAssetKey?: string;
  /** The color a `custom` theme is derived from; kept when a preset is on. */
  brandColor?: string;
}

export interface StorefrontPageData {
  root: { props: StorefrontPageRoot };
  content: StorefrontBlock[];
}

/** Each block's own fields, besides Puck's `id`. */
export const STOREFRONT_BLOCK_FIELDS: Record<StorefrontBlockType, string[]> = {
  Hero: ['title', 'subtitle', 'imageAssetKey'],
  PartnerProfile: [],
  TourGrid: ['heading', 'maxItems', 'showFilters'],
  RichText: ['doc'],
  Faq: ['items'],
};

export const STOREFRONT_ROOT_FIELDS = ['theme', 'logoAssetKey', 'brandColor'];

export interface ValidateStorefrontPageOptions {
  /** The partner the page belongs to; a logo must sit in their own folder. */
  partnerId: number;
}

/**
 * Validates `input` and returns a clean copy, or throws 400
 * `storefront.page.invalid` naming the first failing path.
 */
export function validateStorefrontPage(
  input: unknown,
  options: ValidateStorefrontPageOptions,
): StorefrontPageData {
  const data = object(input, '');
  onlyKeys(data, ['root', 'content', 'zones'], '');

  // v1 has no slots or drop zones. An empty map is what Puck itself writes.
  if (data.zones !== undefined) {
    const zones = object(data.zones, 'zones');
    const first = Object.keys(zones)[0];
    if (first !== undefined) fail(`zones.${first}`, 'zones are not supported');
  }

  const root = object(data.root, 'root');
  onlyKeys(root, ['props'], 'root');
  const rootProps = object(root.props, 'root.props');
  onlyKeys(rootProps, STOREFRONT_ROOT_FIELDS, 'root.props');

  const theme = rootProps.theme;
  if (!STOREFRONT_THEMES.includes(theme as StorefrontTheme)) {
    fail('root.props.theme', 'unknown theme');
  }
  const cleanRoot: StorefrontPageRoot = { theme: theme as StorefrontTheme };
  if (rootProps.logoAssetKey !== undefined && rootProps.logoAssetKey !== null) {
    cleanRoot.logoAssetKey = logoKey(
      rootProps.logoAssetKey,
      options.partnerId,
      'root.props.logoAssetKey',
    );
  }
  if (rootProps.brandColor !== undefined && rootProps.brandColor !== null) {
    if (
      typeof rootProps.brandColor !== 'string' ||
      !BRAND_COLOR.test(rootProps.brandColor)
    ) {
      fail('root.props.brandColor', 'must be a #rrggbb color');
    }
    cleanRoot.brandColor = rootProps.brandColor.toUpperCase();
  }
  if (cleanRoot.theme === 'custom' && !cleanRoot.brandColor) {
    fail('root.props.brandColor', 'required for a custom theme');
  }

  if (!Array.isArray(data.content)) fail('content', 'must be an array');
  const content = data.content as unknown[];
  if (content.length > STOREFRONT_PAGE_LIMITS.blocks) {
    fail('content', `at most ${STOREFRONT_PAGE_LIMITS.blocks} blocks`);
  }

  const ids = new Set<string>();
  const blocks = content.map((item, index) => {
    const block = validateBlock(item, `content[${index}]`, options);
    if (ids.has(block.props.id)) {
      fail(`content[${index}].props.id`, 'duplicate block id');
    }
    ids.add(block.props.id);
    return block;
  });

  // A storefront always lists tours: the editor offers no way to delete or
  // add a grid, and a second one would repeat the same tours. Checked after
  // the blocks, so a malformed block is still named by its own path.
  const grids = blocks.flatMap((block, index) =>
    block.type === 'TourGrid' ? [index] : [],
  );
  if (grids.length === 0) fail('content', 'must contain one TourGrid');
  if (grids.length > 1) fail(`content[${grids[1]}]`, 'only one TourGrid');

  return { root: { props: cleanRoot }, content: blocks };
}

/** The partner id a logo key belongs to, or null when it is not a logo key. */
export function logoKeyOwner(key: string): number | null {
  const match = LOGO_KEY.exec(key);
  return match ? Number(match[1]) : null;
}

/** The partner id a hero photo key belongs to, or null when it is not one. */
export function imageKeyOwner(key: string): number | null {
  const match = IMAGE_KEY.exec(key);
  return match ? Number(match[1]) : null;
}

function validateBlock(
  input: unknown,
  path: string,
  options: ValidateStorefrontPageOptions,
): StorefrontBlock {
  const item = object(input, path);
  onlyKeys(item, ['type', 'props'], path);

  const type = item.type as StorefrontBlockType;
  if (
    typeof type !== 'string' ||
    !Object.prototype.hasOwnProperty.call(STOREFRONT_BLOCK_FIELDS, type)
  ) {
    fail(`${path}.type`, 'unknown block type');
  }

  const propsPath = `${path}.props`;
  const props = object(item.props, propsPath);
  onlyKeys(props, ['id', ...STOREFRONT_BLOCK_FIELDS[type]], propsPath);
  const id = text(
    props.id,
    `${propsPath}.id`,
    1,
    STOREFRONT_PAGE_LIMITS.blockId,
  );
  if (!/^[\w-]+$/.test(id)) fail(`${propsPath}.id`, 'invalid id');

  const L = STOREFRONT_PAGE_LIMITS;
  switch (type) {
    case 'Hero': {
      const hero: Extract<StorefrontBlock, { type: 'Hero' }>['props'] = {
        id,
        title: text(props.title, `${propsPath}.title`, 1, L.heroTitle),
        subtitle: text(
          props.subtitle,
          `${propsPath}.subtitle`,
          0,
          L.heroSubtitle,
        ),
      };
      if (props.imageAssetKey !== undefined && props.imageAssetKey !== null) {
        hero.imageAssetKey = imageKey(
          props.imageAssetKey,
          options.partnerId,
          `${propsPath}.imageAssetKey`,
        );
      }
      return { type, props: hero };
    }
    case 'PartnerProfile':
      return { type, props: { id } };
    case 'TourGrid':
      return {
        type,
        props: {
          id,
          heading: text(
            props.heading,
            `${propsPath}.heading`,
            0,
            L.gridHeading,
          ),
          maxItems: integer(
            props.maxItems,
            `${propsPath}.maxItems`,
            L.gridMinItems,
            L.gridMaxItems,
          ),
          showFilters: boolean(props.showFilters, `${propsPath}.showFilters`),
        },
      };
    case 'RichText':
      return {
        type,
        props: { id, doc: validateRichText(props.doc, `${propsPath}.doc`) },
      };
    case 'Faq': {
      const itemsPath = `${propsPath}.items`;
      if (!Array.isArray(props.items)) fail(itemsPath, 'must be an array');
      const items = props.items as unknown[];
      if (items.length < L.faqMinItems || items.length > L.faqMaxItems) {
        fail(itemsPath, `${L.faqMinItems}–${L.faqMaxItems} items`);
      }
      return {
        type,
        props: {
          id,
          items: items.map((raw, index) => {
            const at = `${itemsPath}[${index}]`;
            const entry = object(raw, at);
            onlyKeys(entry, ['question', 'answer'], at);
            return {
              question: text(
                entry.question,
                `${at}.question`,
                1,
                L.faqQuestion,
              ),
              answer: text(entry.answer, `${at}.answer`, 1, L.faqAnswer),
            };
          }),
        },
      };
    }
  }
}

// --- rich text --------------------------------------------------------------

const BLOCK_NODES = ['paragraph', 'heading', 'bulletList', 'orderedList'];
const LIST_ITEM_CHILDREN = ['paragraph', 'bulletList', 'orderedList'];
/**
 * Attributes Tiptap's link mark writes by default. Accepted so an editor
 * document is not refused for carrying them, and dropped from the stored copy:
 * the renderer decides `rel` and `target` itself.
 */
const DROPPED_LINK_ATTRS = ['target', 'rel', 'class'];

interface RichTextBudget {
  chars: number;
  nodes: number;
}

/**
 * Only a Tiptap JSON object is a rich-text value. A string — HTML or not — is
 * refused outright, so raw partner markup can never be stored.
 */
function validateRichText(input: unknown, path: string): RichTextNode {
  if (typeof input === 'string') fail(path, 'must be a rich-text document');
  const doc = object(input, path);
  onlyKeys(doc, ['type', 'content'], path);
  if (doc.type !== 'doc') fail(`${path}.type`, 'must be "doc"');

  const budget: RichTextBudget = { chars: 0, nodes: 0 };
  return {
    type: 'doc',
    content: children(doc.content, path, BLOCK_NODES, 0, budget, false),
  };
}

function children(
  input: unknown,
  path: string,
  allowed: string[],
  listDepth: number,
  budget: RichTextBudget,
  required: boolean,
): RichTextNode[] {
  if (input === undefined && !required) return [];
  if (!Array.isArray(input)) fail(`${path}.content`, 'must be an array');
  const list = input as unknown[];
  if (required && list.length === 0)
    fail(`${path}.content`, 'must not be empty');
  return list.map((raw, index) =>
    richNode(raw, `${path}.content[${index}]`, allowed, listDepth, budget),
  );
}

function richNode(
  input: unknown,
  path: string,
  allowed: string[],
  listDepth: number,
  budget: RichTextBudget,
): RichTextNode {
  const node = object(input, path);
  const type = node.type as RichTextNode['type'];
  if (typeof type !== 'string' || !allowed.includes(type)) {
    fail(`${path}.type`, 'node not allowed here');
  }

  budget.nodes += 1;
  if (budget.nodes > STOREFRONT_PAGE_LIMITS.richTextNodes) {
    fail(path, 'document too large');
  }

  switch (type) {
    case 'paragraph': {
      onlyKeys(node, ['type', 'content', 'attrs'], path);
      emptyAttrs(node.attrs, path);
      return {
        type,
        content: inline(node.content, path, budget),
      };
    }
    case 'heading': {
      onlyKeys(node, ['type', 'content', 'attrs'], path);
      const attrs = object(node.attrs, `${path}.attrs`);
      onlyKeys(attrs, ['level'], `${path}.attrs`);
      if (attrs.level !== 2 && attrs.level !== 3) {
        fail(`${path}.attrs.level`, 'must be 2 or 3');
      }
      return {
        type,
        attrs: { level: attrs.level },
        content: inline(node.content, path, budget),
      };
    }
    case 'bulletList':
    case 'orderedList': {
      onlyKeys(node, ['type', 'content', 'attrs'], path);
      if (listDepth >= STOREFRONT_PAGE_LIMITS.richTextListDepth) {
        fail(path, 'lists nested too deeply');
      }
      const clean: RichTextNode = { type };
      if (type === 'orderedList' && node.attrs !== undefined) {
        const attrs = object(node.attrs, `${path}.attrs`);
        onlyKeys(attrs, ['start', 'type'], `${path}.attrs`);
        if (attrs.type !== undefined && attrs.type !== null) {
          fail(`${path}.attrs.type`, 'not supported');
        }
        if (attrs.start !== undefined) {
          clean.attrs = {
            start: integer(attrs.start, `${path}.attrs.start`, 1, 1000),
          };
        }
      } else {
        emptyAttrs(node.attrs, path);
      }
      clean.content = children(
        node.content,
        path,
        ['listItem'],
        listDepth + 1,
        budget,
        true,
      );
      return clean;
    }
    case 'listItem': {
      onlyKeys(node, ['type', 'content', 'attrs'], path);
      emptyAttrs(node.attrs, path);
      return {
        type,
        content: children(
          node.content,
          path,
          LIST_ITEM_CHILDREN,
          listDepth,
          budget,
          true,
        ),
      };
    }
    default:
      // `text` is reached only through `inline`.
      return fail(`${path}.type`, 'node not allowed here');
  }
}

function inline(
  input: unknown,
  path: string,
  budget: RichTextBudget,
): RichTextNode[] | undefined {
  if (input === undefined) return undefined;
  if (!Array.isArray(input)) fail(`${path}.content`, 'must be an array');

  return (input as unknown[]).map((raw, index) => {
    const at = `${path}.content[${index}]`;
    const node = object(raw, at);
    if (node.type !== 'text') fail(`${at}.type`, 'node not allowed here');
    onlyKeys(node, ['type', 'text', 'marks'], at);

    budget.nodes += 1;
    if (budget.nodes > STOREFRONT_PAGE_LIMITS.richTextNodes) {
      fail(at, 'document too large');
    }

    const value = text(node.text, `${at}.text`, 1, Number.MAX_SAFE_INTEGER);
    budget.chars += value.length;
    if (budget.chars > STOREFRONT_PAGE_LIMITS.richTextChars) {
      fail(at, `at most ${STOREFRONT_PAGE_LIMITS.richTextChars} characters`);
    }

    const clean: RichTextNode = { type: 'text', text: value };
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks)) fail(`${at}.marks`, 'must be an array');
      const seen = new Set<string>();
      clean.marks = (node.marks as unknown[]).map((rawMark, m) => {
        const mark = validateMark(rawMark, `${at}.marks[${m}]`);
        if (seen.has(mark.type)) fail(`${at}.marks[${m}]`, 'duplicate mark');
        seen.add(mark.type);
        return mark;
      });
      if (clean.marks.length === 0) delete clean.marks;
    }
    return clean;
  });
}

function validateMark(input: unknown, path: string): RichTextMark {
  const mark = object(input, path);
  onlyKeys(mark, ['type', 'attrs'], path);

  if (mark.type === 'bold' || mark.type === 'italic') {
    emptyAttrs(mark.attrs, path);
    return { type: mark.type };
  }
  if (mark.type !== 'link') fail(`${path}.type`, 'mark not allowed');

  const attrsPath = `${path}.attrs`;
  const attrs = object(mark.attrs, attrsPath);
  onlyKeys(attrs, ['href', ...DROPPED_LINK_ATTRS], attrsPath);
  for (const key of DROPPED_LINK_ATTRS) {
    if (
      attrs[key] !== undefined &&
      attrs[key] !== null &&
      typeof attrs[key] !== 'string'
    ) {
      fail(`${attrsPath}.${key}`, 'must be a string');
    }
  }
  const href = text(
    attrs.href,
    `${attrsPath}.href`,
    1,
    STOREFRONT_PAGE_LIMITS.linkHref,
  );
  return { type: 'link', attrs: { href: httpsUrl(href, `${attrsPath}.href`) } };
}

/** Only an absolute `https:` URL, re-serialized by the URL parser. */
function httpsUrl(value: string, path: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return fail(path, 'must be an https URL');
  }
  if (url.protocol !== 'https:' || !url.hostname) {
    fail(path, 'must be an https URL');
  }
  if (url.username || url.password) fail(path, 'must not carry credentials');
  return url.href;
}

/** Tiptap writes `attrs: {}` or omits it; anything in it is unknown. */
function emptyAttrs(attrs: unknown, path: string): void {
  if (attrs === undefined || attrs === null) return;
  const value = object(attrs, `${path}.attrs`);
  const first = Object.keys(value)[0];
  if (first !== undefined) fail(`${path}.attrs.${first}`, 'unknown attribute');
}

// --- primitives -------------------------------------------------------------

function logoKey(value: unknown, partnerId: number, path: string): string {
  if (typeof value !== 'string' || logoKeyOwner(value) !== partnerId) {
    fail(path, 'not one of your uploaded logos');
  }
  return value as string;
}

function imageKey(value: unknown, partnerId: number, path: string): string {
  if (typeof value !== 'string' || imageKeyOwner(value) !== partnerId) {
    fail(path, 'not one of your uploaded photos');
  }
  return value as string;
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path || '(document)', 'must be an object');
  }
  return value as Record<string, unknown>;
}

function onlyKeys(
  value: Record<string, unknown>,
  allowed: string[],
  path: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      fail(path ? `${path}.${key}` : key, 'unknown property');
    }
  }
}

function text(value: unknown, path: string, min: number, max: number): string {
  if (typeof value !== 'string') fail(path, 'must be text');
  const str = value as string;
  // Control characters other than line breaks and tabs have no place in copy.

  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(str)) {
    fail(path, 'contains control characters');
  }
  if (str.trim().length < min) fail(path, 'is required');
  if (str.length > max) fail(path, `at most ${max} characters`);
  return str;
}

function integer(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number {
  if (
    !Number.isInteger(value) ||
    (value as number) < min ||
    (value as number) > max
  ) {
    fail(path, `must be a whole number from ${min} to ${max}`);
  }
  return value as number;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'must be true or false');
  return value as boolean;
}

function fail(path: string, reason: string): never {
  throw new CodedBadRequestException(
    'storefront.page.invalid',
    `Invalid storefront page at ${path}: ${reason}`,
    { path },
  );
}
