import type { RichtextField } from '@puckeditor/core';
import type { Extensions } from '@tiptap/core';
import Bold from '@tiptap/extension-bold';
import Document from '@tiptap/extension-document';
import Heading from '@tiptap/extension-heading';
import Italic from '@tiptap/extension-italic';
import Link from '@tiptap/extension-link';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { generateJSON } from '@tiptap/html';
import type {
  RichTextMark,
  RichTextNode,
} from '../../../../s/storefront.types';

/**
 * Rich text in the storefront editor (brief 031).
 *
 * Puck's rich-text field edits with Tiptap and reports its value as an HTML
 * string. HTML never leaves the browser: before a draft is saved, and before
 * the canvas previews it, the string is parsed into Tiptap JSON with exactly
 * the node and mark set the API accepts (`storefront-page.validator.ts`) —
 * anything else in the markup has no schema entry and is dropped. The API
 * still refuses a string, so this is a conversion, not the security boundary.
 */

/** Only absolute `https:` links, the same rule as the API's. */
export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

const LinkHttpsOnly = Link.configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: 'https',
  isAllowedUri: (url) => isHttpsUrl(url),
});

/** The allowed set, for parsing. Mirrors the validator's nodes and marks. */
const STOREFRONT_RICH_TEXT_EXTENSIONS: Extensions = [
  Document,
  Paragraph,
  Text,
  Heading.configure({ levels: [2, 3] }),
  BulletList,
  OrderedList,
  ListItem,
  Bold,
  Italic,
  LinkHttpsOnly,
];

/**
 * The same set for Puck's field, which builds its editor from options: every
 * extension the storefront cannot store is switched off, so its toolbar
 * button disappears too.
 */
export const STOREFRONT_RICH_TEXT_OPTIONS: NonNullable<RichtextField['options']> = {
  blockquote: false,
  code: false,
  codeBlock: false,
  hardBreak: false,
  horizontalRule: false,
  strike: false,
  underline: false,
  textAlign: false,
  heading: { levels: [2, 3] },
  link: {
    openOnClick: false,
    autolink: true,
    linkOnPaste: true,
    defaultProtocol: 'https',
    isAllowedUri: (url) => isHttpsUrl(url),
  },
};

/**
 * A RichText value as the storefront stores it. Puck holds the stored JSON
 * until the partner edits the field, and an HTML string afterwards.
 */
export function toRichTextDoc(value: unknown): RichTextNode {
  if (typeof value === 'object' && value !== null) {
    return value as RichTextNode;
  }
  if (typeof value !== 'string' || !value.trim()) {
    return { type: 'doc', content: [] };
  }
  return stripEmpty(
    generateJSON(value, STOREFRONT_RICH_TEXT_EXTENSIONS) as RichTextNode,
  );
}

/**
 * A link keeps only its address; Tiptap also writes `target`, `rel`, `class`
 * and `title`, and the storefront renderer decides those itself.
 */
function cleanMark(mark: RichTextMark): RichTextMark {
  return mark.type === 'link'
    ? { type: 'link', attrs: { href: mark.attrs?.href ?? '' } }
    : { type: mark.type };
}

/**
 * Tiptap writes `attrs` with default values (`{start: 1, type: null}` on an
 * ordered list) and empty `content` arrays. The API accepts those, but the
 * stored document stays smaller and stable without them.
 */
function stripEmpty(node: RichTextNode): RichTextNode {
  const clean: RichTextNode = { type: node.type };
  if (node.text !== undefined) clean.text = node.text;
  if (node.marks?.length) clean.marks = node.marks.map(cleanMark);
  if (node.type === 'heading' && node.attrs?.level) {
    clean.attrs = { level: node.attrs.level };
  }
  if (node.type === 'orderedList' && node.attrs?.start && node.attrs.start !== 1) {
    clean.attrs = { start: node.attrs.start };
  }
  if (node.content?.length) clean.content = node.content.map(stripEmpty);
  else if (node.type === 'doc') clean.content = [];
  return clean;
}
