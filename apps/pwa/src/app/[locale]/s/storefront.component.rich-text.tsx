import type { ReactNode } from 'react';
import type { RichTextMark, RichTextNode } from './storefront.types';

/**
 * Renders a RichText block's Tiptap JSON as React elements (E10-6).
 *
 * The API stores only the allowed node and mark subset
 * (`storefront-page.validator.ts`), and this renderer knows nothing else: an
 * unknown node renders nothing, text is always a React text child, and no HTML
 * string is parsed or injected anywhere. Links are re-checked for `https:`
 * even though the API already refused every other scheme.
 *
 * Each block takes `dir="auto"`: a partner may write in either script on
 * either locale's page.
 */
export function StorefrontRichText({ doc }: { doc: RichTextNode }) {
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-7 text-slate-700">
      {renderChildren(doc.content)}
    </div>
  );
}

function renderChildren(nodes: RichTextNode[] | undefined): ReactNode {
  return nodes?.map((node, index) => renderNode(node, index));
}

function renderNode(node: RichTextNode, key: number): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return (
        <p key={key} dir="auto">
          {renderChildren(node.content)}
        </p>
      );
    case 'heading':
      return node.attrs?.level === 3 ? (
        <h3 key={key} dir="auto" className="mt-1 text-[15px] font-bold text-storefront-ink">
          {renderChildren(node.content)}
        </h3>
      ) : (
        <h2
          key={key}
          dir="auto"
          className="mt-2 text-xl font-black tracking-[-0.02em] text-storefront-ink"
        >
          {renderChildren(node.content)}
        </h2>
      );
    case 'bulletList':
      return (
        <ul key={key} dir="auto" className="flex list-disc flex-col gap-1 ps-5">
          {renderChildren(node.content)}
        </ul>
      );
    case 'orderedList':
      return (
        <ol
          key={key}
          dir="auto"
          start={node.attrs?.start}
          className="flex list-decimal flex-col gap-1 ps-5"
        >
          {renderChildren(node.content)}
        </ol>
      );
    case 'listItem':
      return (
        <li key={key} className="[&>p]:inline">
          {renderChildren(node.content)}
        </li>
      );
    case 'text':
      return applyMarks(node.text ?? '', node.marks, key);
    default:
      return null;
  }
}

function applyMarks(
  text: string,
  marks: RichTextMark[] | undefined,
  key: number,
): ReactNode {
  let result: ReactNode = text;
  for (const mark of marks ?? []) {
    if (mark.type === 'bold') result = <strong>{result}</strong>;
    else if (mark.type === 'italic') result = <em>{result}</em>;
    else if (mark.type === 'link' && isHttps(mark.attrs?.href)) {
      result = (
        <a
          href={mark.attrs!.href}
          rel="nofollow ugc noopener noreferrer"
          className="font-semibold text-storefront-accent underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {result}
        </a>
      );
    }
  }
  return <span key={key}>{result}</span>;
}

function isHttps(href: string | undefined): href is string {
  if (!href) return false;
  try {
    return new URL(href).protocol === 'https:';
  } catch {
    return false;
  }
}
