import { readFileSync } from 'fs';
import { join } from 'path';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import {
  buildStorefrontTemplate,
  STOREFRONT_TEMPLATE_IDS,
} from './storefront-page.templates';
import {
  STOREFRONT_BLOCK_FIELDS,
  STOREFRONT_ROOT_FIELDS,
  STOREFRONT_THEMES,
  validateStorefrontPage,
} from './storefront-page.validator';

const PARTNER = 7;
const options = { partnerId: PARTNER };

const tourGrid = (id = 'tour-grid-1') => ({
  type: 'TourGrid',
  props: { id, heading: '', maxItems: 12, showFilters: true },
});

/** A page of `content` followed by the one TourGrid every page must have. */
function page(content: unknown[], root: Record<string, unknown> = {}) {
  return pageOf([...content, tourGrid()], root);
}

/** A page of exactly `content`. */
function pageOf(content: unknown[], root: Record<string, unknown> = {}) {
  return { root: { props: { theme: 'meadow', ...root } }, content };
}

function failingPath(input: unknown): string {
  try {
    validateStorefrontPage(input, options);
  } catch (error) {
    expect(error).toBeInstanceOf(CodedBadRequestException);
    const body = (error as CodedBadRequestException).getResponse() as {
      code: string;
      params: { path: string };
    };
    expect(body.code).toBe('storefront.page.invalid');
    return body.params.path;
  }
  throw new Error('expected the page to be refused');
}

const hero = (props: Record<string, unknown> = {}) => ({
  type: 'Hero',
  props: { id: 'hero-1', title: 'Sara', subtitle: '', ...props },
});

const richText = (doc: unknown) => ({
  type: 'RichText',
  props: { id: 'rt-1', doc },
});

const linkDoc = (href: string) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'site',
          marks: [{ type: 'link', attrs: { href } }],
        },
      ],
    },
  ],
});

describe('validateStorefrontPage', () => {
  describe('refuses', () => {
    it('an unknown block type', () => {
      expect(failingPath(page([{ type: 'Html', props: { id: 'x' } }]))).toBe(
        'content[0].type',
      );
    });

    it('an unknown prop', () => {
      expect(failingPath(page([hero({ onClick: 'alert(1)' })]))).toBe(
        'content[0].props.onClick',
      );
    });

    it('a RichText string value', () => {
      expect(failingPath(page([richText('<p>hello</p>')]))).toBe(
        'content[0].props.doc',
      );
    });

    it('a javascript: link', () => {
      expect(
        failingPath(page([richText(linkDoc('javascript:alert(1)'))])),
      ).toBe('content[0].props.doc.content[0].content[0].marks[0].attrs.href');
    });

    it('an http: link', () => {
      expect(
        failingPath(page([richText(linkDoc('http://example.com'))])),
      ).toMatch(/attrs\.href$/);
    });

    it('a zones entry', () => {
      expect(
        failingPath({ ...page([hero()]), zones: { 'hero-1:extra': [] } }),
      ).toBe('zones.hero-1:extra');
    });

    it('25 blocks', () => {
      const blocks = Array.from({ length: 25 }, (_, i) =>
        hero({ id: `hero-${i}` }),
      );
      expect(failingPath(page(blocks))).toBe('content');
    });

    it('a 300-character Hero.title', () => {
      expect(failingPath(page([hero({ title: 'a'.repeat(300) })]))).toBe(
        'content[0].props.title',
      );
    });

    it('a wrong value type', () => {
      expect(
        failingPath(
          page([
            {
              type: 'TourGrid',
              props: {
                id: 'g',
                heading: '',
                maxItems: '12',
                showFilters: true,
              },
            },
          ]),
        ),
      ).toBe('content[0].props.maxItems');
    });

    it('a custom theme without a brand color', () => {
      expect(failingPath(page([], { theme: 'custom' }))).toBe(
        'root.props.brandColor',
      );
    });

    it('a brand color that is not #rrggbb', () => {
      expect(
        failingPath(page([], { theme: 'custom', brandColor: 'red' })),
      ).toBe('root.props.brandColor');
      expect(failingPath(page([], { brandColor: '#12345' }))).toBe(
        'root.props.brandColor',
      );
    });

    it('an unknown theme', () => {
      expect(failingPath(page([], { theme: 'neon' }))).toBe('root.props.theme');
    });

    it("another partner's logo", () => {
      expect(
        failingPath(
          page([], {
            logoAssetKey:
              'storefront-logos/partner-8/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.png',
          }),
        ),
      ).toBe('root.props.logoAssetKey');
    });

    it("another partner's hero photo", () => {
      expect(
        failingPath(
          page([
            hero({
              imageAssetKey:
                'storefront-images/partner-8/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.jpg',
            }),
          ]),
        ),
      ).toBe('content[0].props.imageAssetKey');
    });

    it('a logo key used as a hero photo', () => {
      expect(
        failingPath(
          page([
            hero({
              imageAssetKey:
                'storefront-logos/partner-7/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.jpg',
            }),
          ]),
        ),
      ).toBe('content[0].props.imageAssetKey');
    });

    it('a disallowed rich-text node', () => {
      expect(
        failingPath(
          page([
            richText({
              type: 'doc',
              content: [{ type: 'image', attrs: { src: 'x' } }],
            }),
          ]),
        ),
      ).toBe('content[0].props.doc.content[0].type');
    });

    it('a level-1 heading', () => {
      expect(
        failingPath(
          page([
            richText({
              type: 'doc',
              content: [{ type: 'heading', attrs: { level: 1 } }],
            }),
          ]),
        ),
      ).toBe('content[0].props.doc.content[0].attrs.level');
    });

    it('more than 5,000 characters of rich text', () => {
      expect(
        failingPath(
          page([
            richText({
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'a'.repeat(5001) }],
                },
              ],
            }),
          ]),
        ),
      ).toMatch(/^content\[0\]\.props\.doc/);
    });

    it('duplicate block ids', () => {
      expect(failingPath(page([hero(), hero()]))).toBe('content[1].props.id');
    });

    it('a page without a TourGrid', () => {
      expect(failingPath(pageOf([hero()]))).toBe('content');
    });

    it('a second TourGrid', () => {
      expect(
        failingPath(pageOf([tourGrid('grid-a'), hero(), tourGrid('grid-b')])),
      ).toBe('content[2]');
    });
  });

  describe('accepts', () => {
    for (const id of STOREFRONT_TEMPLATE_IDS) {
      for (const locale of ['fa', 'en'] as const) {
        it(`the ${id} template in ${locale}`, () => {
          const template = buildStorefrontTemplate(
            id,
            locale,
            { displayName: 'سارا' },
            { theme: 'harbor' },
          );
          expect(validateStorefrontPage(template, options)).toEqual(template);
        });
      }
    }

    it('a template that keeps the cover photo on its Hero', () => {
      const photo =
        'storefront-images/partner-7/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.webp';
      const template = buildStorefrontTemplate(
        'featured',
        'fa',
        { displayName: 'سارا' },
        { theme: 'night' },
        photo,
      );
      expect(template.content[0]).toMatchObject({
        type: 'Hero',
        props: { imageAssetKey: photo },
      });
      expect(validateStorefrontPage(template, options)).toEqual(template);
    });

    it('hostile text as plain text, unchanged', () => {
      const payload = '<img src=x onerror=alert(1)>';
      const clean = validateStorefrontPage(
        page([hero({ title: payload, subtitle: payload })]),
        options,
      );
      expect(clean.content[0]).toEqual(
        hero({ title: payload, subtitle: payload }),
      );
    });

    it('an https link, dropping Tiptap default attributes', () => {
      const doc = linkDoc('https://example.com/a');
      (doc.content[0].content[0].marks[0].attrs as Record<string, unknown>) = {
        href: 'https://example.com/a',
        target: '_blank',
        rel: 'noopener',
        class: null,
      };
      const clean = validateStorefrontPage(page([richText(doc)]), options);
      expect(clean.content[0]).toEqual(
        richText(linkDoc('https://example.com/a')),
      );
    });

    it('an own logo and an empty zones map', () => {
      const logo =
        'storefront-logos/partner-7/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.webp';
      const clean = validateStorefrontPage(
        { ...page([], { logoAssetKey: logo }), zones: {} },
        options,
      );
      expect(clean).toEqual(page([], { logoAssetKey: logo }));
    });

    it('a custom theme, upper-casing its brand color', () => {
      expect(
        validateStorefrontPage(
          page([], { theme: 'custom', brandColor: '#1d4ed8' }),
          options,
        ),
      ).toEqual(page([], { theme: 'custom', brandColor: '#1D4ED8' }));
    });

    it('an own hero photo, and drops a null one', () => {
      const photo =
        'storefront-images/partner-7/0b7c1f0e-4c9a-4b8e-9a52-1c2d3e4f5a6b.jpg';
      expect(
        validateStorefrontPage(page([hero({ imageAssetKey: photo })]), options),
      ).toEqual(page([hero({ imageAssetKey: photo })]));
      expect(
        validateStorefrontPage(page([hero({ imageAssetKey: null })]), options),
      ).toEqual(page([hero()]));
    });
  });
});

/**
 * The PWA renders what this validator accepts. Its block, field and theme
 * names live in `storefront.page.manifest.json`, which its Puck config is
 * typed against; a block added on one side only fails here.
 */
describe('storefront page manifest parity', () => {
  const manifest = JSON.parse(
    readFileSync(
      join(
        __dirname,
        '../../../pwa/src/app/[locale]/s/storefront.page.manifest.json',
      ),
      'utf8',
    ),
  ) as { blocks: Record<string, string[]>; root: string[]; themes: string[] };

  it('has the same blocks and fields', () => {
    expect(manifest.blocks).toEqual(STOREFRONT_BLOCK_FIELDS);
  });

  it('has the same root fields', () => {
    expect(manifest.root).toEqual(STOREFRONT_ROOT_FIELDS);
  });

  it('has the same themes', () => {
    expect(manifest.themes).toEqual([...STOREFRONT_THEMES]);
  });
});
