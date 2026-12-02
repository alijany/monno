'use client';

import { brand } from '@/config/brand.config';
import { fetcher } from '@/libs/api/api.util.fetcher';
import {
  STOREFRONT_THEME_IDS,
  StorefrontTheme,
  storefrontThemeStyle,
} from '@/libs/storefront/storefront.theme';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import type { Config, Fields } from '@puckeditor/core';
import { FieldLabel, RichTextMenu } from '@puckeditor/core';
import { IconLink, IconLinkOff, IconPhoto, IconTrash } from '@tabler/icons-react';
import type { Editor } from '@tiptap/core';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { createContext, useContext, useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  FaqBlock,
  HeroBlock,
  ProfileBlock,
  RichTextBlock,
  TourGridBlock,
} from '../../../../s/storefront.component.blocks';
import { StorefrontToursBrowser } from '../../../../s/storefront.component.browser';
import type {
  StorefrontBlockProps,
  StorefrontBlockType,
  StorefrontToursResponse,
} from '../../../../s/storefront.types';
import {
  DEFAULT_STOREFRONT_FILTERS,
  storefrontToursPath,
} from '../../../../s/storefront.util';
import {
  STOREFRONT_LOGO_MAX_BYTES,
  STOREFRONT_LOGO_TYPES,
  type MyPartner,
} from '../../partner.types';
import {
  isHttpsUrl,
  STOREFRONT_RICH_TEXT_OPTIONS,
  toRichTextDoc,
} from './storefront-editor.rich-text';

/**
 * The storefront editor's client config (brief 031): one entry per block of
 * the closed v1 set, typed by the same `StorefrontBlockProps` as the server
 * render config, and drawn with the same block markup. Previews are
 * client-safe: the tour grid reads the partner's live storefront listing
 * through SWR, and the profile reads the partner record.
 *
 * Values typed here are only ever rendered as React text, in the canvas as on
 * the storefront. RichText holds Puck's HTML string while it is being edited;
 * the preview converts it to the stored JSON subset first and draws that.
 */

export type StorefrontEditorComponents = {
  [Type in StorefrontBlockType]: StorefrontBlockProps[Type];
};

export interface StorefrontEditorRoot {
  theme: StorefrontTheme;
  logoAssetKey?: string;
}

export type StorefrontEditorConfig = Config<{
  components: StorefrontEditorComponents;
  root: StorefrontEditorRoot;
}>;

/** What the root's logo field and header preview need from the page. */
export interface StorefrontEditorServices {
  partner: MyPartner;
  /** The public URL of a stored logo key, when the page state knows it. */
  logoUrlFor: (key: string | undefined) => string | null;
  /** Saves the current draft, uploads `file` into it, and returns its key. */
  uploadLogo: (file: File) => Promise<string | undefined>;
  /** Opens the link dialog for a rich-text editor. */
  openLink: (editor: Editor) => void;
}

export const StorefrontEditorContext =
  createContext<StorefrontEditorServices | null>(null);

function useServices(): StorefrontEditorServices {
  const services = useContext(StorefrontEditorContext);
  if (!services) throw new Error('StorefrontEditorContext is missing');
  return services;
}

export function useStorefrontEditorConfig(
  partner: MyPartner,
): StorefrontEditorConfig {
  const t = useTranslations('partner.editor');
  const tTheme = useTranslations('partner.design.theme');

  return useMemo(() => {
    const blocks: Record<StorefrontBlockType, string> = {
      Hero: t('blocks.Hero'),
      PartnerProfile: t('blocks.PartnerProfile'),
      TourGrid: t('blocks.TourGrid'),
      RichText: t('blocks.RichText'),
      Faq: t('blocks.Faq'),
    };
    const hint = (text: string) => (
      <p className="px-4 pt-4 text-[13px] leading-6 text-slate-600">{text}</p>
    );

    const faqFields: Fields<StorefrontBlockProps['Faq']> = {
      items: {
        type: 'array',
        label: t('fields.items'),
        min: 1,
        max: 12,
        arrayFields: {
          question: { type: 'text', label: t('fields.question') },
          answer: { type: 'textarea', label: t('fields.answer') },
        },
        defaultItemProps: {
          question: t('defaults.question'),
          answer: t('defaults.answer'),
        },
        getItemSummary: (item, index) =>
          item?.question || `${t('fields.question')} ${(index ?? 0) + 1}`,
      },
    };

    const config: StorefrontEditorConfig = {
      // The grid is on every page already and cannot be added twice, so it
      // is left out of the blocks a partner can drag in.
      categories: {
        blocks: {
          title: t('drawerTitle'),
          components: ['Hero', 'PartnerProfile', 'RichText', 'Faq'],
        },
        other: { visible: false },
      },
      root: {
        fields: {
          theme: {
            type: 'select',
            label: t('fields.theme'),
            options: STOREFRONT_THEME_IDS.map((id) => ({
              label: tTheme(id),
              value: id,
            })),
          },
          logoAssetKey: {
            type: 'custom',
            label: t('fields.logo'),
            render: ({ field, value, onChange, readOnly }) => (
              <FieldLabel label={field.label ?? ''} el="div" readOnly={readOnly}>
                <LogoField
                  value={value as string | undefined}
                  onChange={onChange}
                  readOnly={!!readOnly}
                />
              </FieldLabel>
            ),
          },
        },
        render: ({ theme, logoAssetKey, children }) => (
          <PreviewRoot theme={theme} logoAssetKey={logoAssetKey}>
            {children}
          </PreviewRoot>
        ),
      },
      components: {
        Hero: {
          label: blocks.Hero,
          fields: {
            title: { type: 'text', label: t('fields.title') },
            subtitle: { type: 'textarea', label: t('fields.subtitle') },
          },
          defaultProps: { title: partner.displayName, subtitle: '' },
          render: ({ title, subtitle }) => (
            <HeroBlock title={title} subtitle={subtitle} heading="h2" />
          ),
        },
        PartnerProfile: {
          label: blocks.PartnerProfile,
          renderFields: () => hint(t('fields.profileHint')),
          render: () => <ProfilePreview />,
        },
        TourGrid: {
          label: blocks.TourGrid,
          // A storefront always lists tours; the API refuses a page with
          // none or two, so the editor never offers either.
          permissions: { delete: false, duplicate: false },
          fields: {
            heading: { type: 'text', label: t('fields.heading') },
            maxItems: {
              type: 'number',
              label: t('fields.maxItems'),
              min: 1,
              max: 24,
            },
            showFilters: {
              type: 'radio',
              label: t('fields.showFilters'),
              options: [
                { label: t('fields.filtersOn'), value: true },
                { label: t('fields.filtersOff'), value: false },
              ],
            },
          },
          renderFields: ({ fields }) => (
            <>
              {hint(t('fields.tourGridHint'))}
              {Object.values(fields)}
            </>
          ),
          defaultProps: { heading: '', maxItems: 12, showFilters: true },
          render: ({ id, heading, maxItems, showFilters }) => (
            <TourGridPreview
              id={id}
              heading={heading}
              maxItems={maxItems}
              showFilters={showFilters}
            />
          ),
        },
        RichText: {
          label: blocks.RichText,
          fields: {
            doc: {
              type: 'richtext',
              label: t('fields.doc'),
              contentEditable: false,
              options: STOREFRONT_RICH_TEXT_OPTIONS,
              renderMenu: ({ editor }) => <RichTextToolbar editor={editor} />,
            },
          },
          defaultProps: {
            doc: {
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: t('defaults.richText') }],
                },
              ],
            },
          },
          render: ({ doc }) => <RichTextBlock doc={toRichTextDoc(doc)} />,
        },
        Faq: {
          label: blocks.Faq,
          fields: faqFields,
          defaultProps: {
            items: [
              { question: t('defaults.question'), answer: t('defaults.answer') },
            ],
          },
          render: ({ id, items }) => <FaqPreview id={id} items={items} />,
        },
      },
    };
    return config;
  }, [t, tTheme, partner.displayName]);
}

// --- previews ---------------------------------------------------------------

/** The storefront shell's header and theme, as `StorefrontShell` draws them. */
function PreviewRoot({
  theme,
  logoAssetKey,
  children,
}: {
  theme: StorefrontTheme;
  logoAssetKey?: string;
  children: React.ReactNode;
}) {
  const { partner, logoUrlFor } = useServices();
  const t = useTranslations('storefront');
  const logoUrl = logoUrlFor(logoAssetKey);

  return (
    <div className="min-h-full bg-canvas" style={storefrontThemeStyle(theme)}>
      <header className="border-b border-t-4 border-b-line border-t-storefront-accent bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8">
          <div className="min-w-0">
            {logoUrl ? (
              // A partner upload on Veravoy's own asset host.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={partner.displayName}
                className="block h-9 w-auto max-w-[10rem] object-contain ltr:object-left rtl:object-right"
              />
            ) : (
              <span className="block truncate text-[15px] font-bold text-storefront-ink">
                <bdi>{partner.displayName}</bdi>
              </span>
            )}
            <span className="block text-xs text-slate-500">{t('byline')}</span>
          </div>
          <Image
            src="/images/logo.svg"
            alt={brand.name}
            width={32}
            height={24}
            className="h-6 w-auto shrink-0"
          />
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pb-14 pt-7 sm:gap-12 sm:px-6 sm:pt-10 md:px-8">
        {children}
      </div>
    </div>
  );
}

function ProfilePreview() {
  const { partner } = useServices();
  const t = useTranslations('storefront.profile');
  return (
    <ProfileBlock
      displayName={partner.displayName}
      bio={partner.bio}
      channels={partner.channels}
      heading="h2"
      channelsAria={t('channelsAria')}
      channelLabel={(key) => t(`channels.${key}`)}
    />
  );
}

function FaqPreview({ id, items }: StorefrontBlockProps['Faq'] & { id: string }) {
  const t = useTranslations('storefront.faq');
  return <FaqBlock id={id} items={items} title={t('title')} />;
}

/**
 * The partner's selection as visitors see it: the storefront's own listing,
 * read through SWR with the first-page key the browser component also uses.
 */
function TourGridPreview({
  id,
  heading,
  maxItems,
  showFilters,
}: StorefrontBlockProps['TourGrid'] & { id: string }) {
  const { partner } = useServices();
  const locale = useLocale();
  const t = useTranslations('partner.editor.preview');
  const pageSize = Math.min(Math.max(Math.round(maxItems) || 1, 1), 24);
  const { data, error, isLoading, mutate } = useSWR<StorefrontToursResponse>(
    storefrontToursPath(partner.slug, locale, DEFAULT_STOREFRONT_FILTERS, pageSize),
    fetcher,
  );

  return (
    <TourGridBlock id={id} heading={heading}>
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        isEmpty={(d) => !d?.total}
        emptyMessage={t('toursEmpty')}
        onRetry={() => void mutate()}
      >
        {data && (
          <StorefrontToursBrowser
            slug={partner.slug}
            displayName={partner.displayName}
            initial={data}
            pageSize={pageSize}
            showFilters={showFilters}
          />
        )}
      </DataView>
    </TourGridBlock>
  );
}

// --- fields -----------------------------------------------------------------

/**
 * Puck's own toolbar controls for what the storefront can store, plus a link
 * control: Puck ships none, and links are part of the allowed set.
 */
function RichTextToolbar({ editor }: { editor: Editor | null }) {
  return (
    <RichTextMenu>
      <RichTextMenu.Group>
        <RichTextMenu.HeadingSelect />
        <RichTextMenu.ListSelect />
      </RichTextMenu.Group>
      <RichTextMenu.Group>
        <RichTextMenu.Bold />
        <RichTextMenu.Italic />
        <LinkControl editor={editor} />
      </RichTextMenu.Group>
    </RichTextMenu>
  );
}

function LinkControl({ editor }: { editor: Editor | null }) {
  const t = useTranslations('partner.editor.link');
  const { openLink } = useServices();
  const active = !!editor?.isActive('link');

  // Puck's field wrapper treats the blur of any element with a `name`
  // property — this button included — as the field losing focus, and then
  // ignores the editor's next change. Keep the button's focus events to
  // itself so the link edit is still recorded.
  return (
    <span
      className="contents"
      onFocus={(event) => event.stopPropagation()}
      onBlur={(event) => event.stopPropagation()}
    >
      <RichTextMenu.Control
        title={active ? t('remove') : t('add')}
        icon={active ? <IconLinkOff size={16} /> : <IconLink size={16} />}
        active={active}
        disabled={!editor}
        onClick={(event) => {
          event.preventDefault();
          if (!editor) return;
          if (active) {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
          } else {
            openLink(editor);
          }
        }}
      />
    </span>
  );
}

/**
 * The link address dialog. Rendered by the editor page, outside Puck: the
 * toolbar that opens it is remounted when the rich-text field loses focus,
 * and a dialog inside it would close with it.
 */
export function LinkDialog({
  editor,
  onClose,
}: {
  editor: Editor | null;
  onClose: () => void;
}) {
  const t = useTranslations('partner.editor.link');
  const [href, setHref] = useState('https://');
  const [invalid, setInvalid] = useState(false);

  const close = () => {
    setHref('https://');
    setInvalid(false);
    onClose();
  };

  const save = () => {
    const url = href.trim();
    if (!editor || !isHttpsUrl(url)) {
      setInvalid(true);
      return;
    }
    const target = editor;
    close();
    // After the dialog has let go of focus: focusing the editor tells Puck
    // the field is active again, so the change below reaches its data.
    setTimeout(() => {
      if (target.isDestroyed) return;
      const chain = target.chain().focus();
      if (target.state.selection.empty) {
        chain
          .insertContent({
            type: 'text',
            text: url,
            marks: [{ type: 'link', attrs: { href: url } }],
          })
          .run();
      } else {
        chain.extendMarkRange('link').setLink({ href: url }).run();
      }
    }, 0);
  };

  return (
    <Modal isOpen={!!editor} onClose={close} className="lg:w-[28rem]">
      <form
        className="flex flex-col gap-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">{t('label')}</span>
          <input
            type="url"
            dir="ltr"
            autoFocus
            value={href}
            onChange={(event) => {
              setHref(event.target.value);
              setInvalid(false);
            }}
            aria-invalid={invalid}
            aria-describedby="storefront-link-hint"
            className={cn(
              'min-h-11 rounded-xl border bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary',
              invalid ? 'border-red-500' : 'border-line',
            )}
          />
          <span
            id="storefront-link-hint"
            className={cn('text-xs', invalid ? 'text-red-700' : 'text-slate-500')}
          >
            {invalid ? t('invalid') : t('hint')}
          </span>
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={close}>
            {t('cancel')}
          </Button>
          <Button type="submit" className="min-h-11">
            {t('save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** The 030 logo upload, into the draft; the key is what the page stores. */
function LogoField({
  value,
  onChange,
  readOnly,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  readOnly: boolean;
}) {
  const { logoUrlFor, uploadLogo } = useServices();
  const t = useTranslations('partner.design.logo');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const url = logoUrlFor(value);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    if (!STOREFRONT_LOGO_TYPES.includes(file.type)) {
      setProblem(t('badType'));
      return;
    }
    if (file.size > STOREFRONT_LOGO_MAX_BYTES) {
      setProblem(t('tooLarge', { size: 1 }));
      return;
    }
    setBusy(true);
    try {
      const key = await uploadLogo(file);
      if (key) onChange(key);
    } catch {
      setProblem(t('failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-16 items-center justify-center rounded-xl border border-line bg-slate-50 p-2">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={t('alt')} className="max-h-full max-w-full object-contain" />
        ) : (
          <IconPhoto className="size-6 text-slate-300" aria-hidden />
        )}
      </div>
      <p className="text-xs leading-5 text-slate-500">{t('hint', { size: 1 })}</p>
      <div className="flex flex-wrap gap-2">
        <label
          className={cn(
            'flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-white px-3 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:border-slate-300 focus-within:ring-2 focus-within:ring-primary',
            (busy || readOnly) && 'pointer-events-none opacity-60',
          )}
        >
          <input
            type="file"
            accept={STOREFRONT_LOGO_TYPES.join(',')}
            className="sr-only"
            disabled={busy || readOnly}
            onChange={(event) => {
              void pick(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          {value ? t('replace') : t('upload')}
        </label>
        {value && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 gap-1.5 text-red-700"
            disabled={busy || readOnly}
            onClick={() => onChange(undefined)}
          >
            <IconTrash className="size-4" aria-hidden />
            {t('remove')}
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-xs text-red-700">
          {problem}
        </p>
      )}
    </div>
  );
}
