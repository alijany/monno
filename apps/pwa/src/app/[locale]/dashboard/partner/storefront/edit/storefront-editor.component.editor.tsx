'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import type { ApiError } from '@/libs/api/api.types.error';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  createUsePuck,
  Puck,
  type Data,
  type FieldTransforms,
  type Overrides,
} from '@puckeditor/core';
// Never `puck.css`: it fetches a font from a Puck-hosted CDN, and the editor
// makes no third-party request.
import '@puckeditor/core/no-external.css';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconLoader2,
  IconWorldUpload,
} from '@tabler/icons-react';
import { useLocale, useMessages, useTranslations } from 'next-intl';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'react-toastify';
import type { StorefrontPageData } from '../../../../s/storefront.types';
import {
  changeStorefrontPage,
  discardStorefrontDraft,
  publishStorefrontDraft,
  useSaveStorefrontDraft,
} from '../../partner.api';
import { storefrontHost } from '../../partner.component.storefront';
import type { MyPartner, MyStorefrontPage } from '../../partner.types';
import type { Editor } from '@tiptap/core';
import {
  LinkDialog,
  StorefrontEditorConfig,
  StorefrontEditorContext,
  StorefrontEditorServices,
  useStorefrontEditorConfig,
} from './storefront-editor.config';
import { toRichTextDoc } from './storefront-editor.rich-text';

/**
 * The storefront page editor (brief 031): Puck, autosaving a draft two
 * seconds after the last change, publishing it on Publish, and discarding it
 * on request. Every save goes through the API validator; the canvas only ever
 * starts from data that validator accepted (the draft, the published page or
 * the default template), and admins never open it — they review the rendered
 * storefront.
 *
 * Local editor state is never replaced by a failed save: a refused page keeps
 * what the partner typed, names and selects the block the API pointed at, and
 * is saved again with the next change.
 */

const AUTOSAVE_DELAY_MS = 2000;
const MAX_BLOCKS = 20;
const ROOT_ZONE = 'root:default-zone';

type SaveStatus = 'clean' | 'saving' | 'saved' | 'failed' | 'invalid';

interface EditorUi {
  status: SaveStatus;
  /** The refused block's label, when the API named one. */
  invalidBlock: string | null;
  hasDraft: boolean;
  busy: boolean;
  retry: () => void;
  askDiscard: () => void;
  publish: (data: Data) => void;
  /** Called from inside Puck, so a refused save can select a block. */
  registerSelect: (select: (index: number) => void) => void;
}

const EditorUiContext = createContext<EditorUi | null>(null);

/**
 * Puck's default canvas transform turns a rich-text prop into its own
 * renderer, which writes Tiptap HTML with `dangerouslySetInnerHTML`. Passing
 * the raw value instead lets the block convert it to the stored JSON subset
 * and draw it as React text, like the storefront does.
 */
const FIELD_TRANSFORMS: FieldTransforms<StorefrontEditorConfig> = {
  richtext: ({ value }) => value,
};
const usePuck = createUsePuck<StorefrontEditorConfig>();

/** Puck's data as the API's page document. HTML rich text becomes JSON. */
function toPage(data: Data): StorefrontPageData {
  const root = (data.root?.props ?? {}) as StorefrontPageData['root']['props'];
  return {
    root: {
      props: {
        theme: root.theme,
        ...(root.logoAssetKey ? { logoAssetKey: root.logoAssetKey } : {}),
      },
    },
    content: (data.content ?? []).map((block) =>
      block.type === 'RichText'
        ? { ...block, props: { ...block.props, doc: toRichTextDoc(block.props.doc) } }
        : block,
    ) as StorefrontPageData['content'],
  };
}

export function StorefrontEditor({
  partner,
  state: page,
  setState: setPage,
}: {
  partner: MyPartner;
  /** The cached page state: logo URLs and whether a draft exists. */
  state: MyStorefrontPage;
  /** Replaces the cached page state with an API answer. */
  setState: (next: MyStorefrontPage) => void;
}) {
  const t = useTranslations('partner.editor');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const config = useStorefrontEditorConfig(partner);
  const { submit: saveDraft } = useSaveStorefrontDraft(locale);

  // What Puck starts from. Replaced, with a remount, only after a discard.
  const [initial, setInitial] = useState<StorefrontPageData>(
    () => page.draftData ?? page.page,
  );
  const [generation, setGeneration] = useState(0);

  const [status, setStatus] = useState<SaveStatus>(
    page.draftData ? 'saved' : 'clean',
  );
  const [invalidBlock, setInvalidBlock] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [linkEditor, setLinkEditor] = useState<Editor | null>(null);

  const current = useRef<StorefrontPageData>(initial);
  const lastSaved = useRef<string>(JSON.stringify(initial));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const selectBlock = useRef<((index: number) => void) | null>(null);
  const registerSelect = useCallback((select: (index: number) => void) => {
    selectBlock.current = select;
  }, []);


  const refused = useCallback(
    (error: unknown, doc: StorefrontPageData) => {
      const apiError = error as ApiError;
      if (apiError.code !== 'storefront.page.invalid') {
        setInvalidBlock(null);
        setStatus('failed');
        return;
      }
      const match = /^content\[(\d+)\]/.exec(String(apiError.params?.path ?? ''));
      const index = match ? Number(match[1]) : null;
      const block = index !== null ? doc.content[index] : undefined;
      setInvalidBlock(block ? t(`blocks.${block.type}`) : null);
      setStatus('invalid');
      if (index !== null && block) selectBlock.current?.(index);
    },
    [t],
  );

  /**
   * Saves the current document when it differs from the last saved one.
   * Resolves false when the API refused it or the request failed.
   */
  const flush = useCallback(
    async (force = false): Promise<boolean> => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      // One save at a time; the next one starts from the newest document.
      if (inFlight.current) await inFlight.current;

      const doc = current.current;
      const json = JSON.stringify(doc);
      if (!force && json === lastSaved.current) return true;

      setStatus('saving');
      const run = (async () => {
        try {
          // `useSaveStorefrontDraft` puts the answer in the cache itself.
          await saveDraft(doc);
          lastSaved.current = json;
          setInvalidBlock(null);
          // A newer edit may have arrived while this one was in flight.
          setStatus(JSON.stringify(current.current) === json ? 'saved' : 'saving');
          return true;
        } catch (error) {
          refused(error, doc);
          return false;
        }
      })();
      inFlight.current = run;
      const ok = await run;
      inFlight.current = null;
      return ok;
    },
    [refused, saveDraft],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onChange = useCallback(
    (data: Data) => {
      const doc = toPage(data);
      current.current = doc;
      if (JSON.stringify(doc) === lastSaved.current) return;
      setStatus('saving');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  const onPublish = useCallback(
    async (data: Data) => {
      current.current = toPage(data);
      setBusy(true);
      try {
        if (!(await flush())) {
          toast.error(t('publishFailed'));
          return;
        }
        const next = await publishStorefrontDraft(locale);
        setPage(next);
        setStatus('clean');
        toast.success(t('published'));
      } catch (error) {
        toast.error(errorMessage(error, t('publishFailed')));
      } finally {
        setBusy(false);
      }
    },
    [errorMessage, flush, locale, setPage, t],
  );

  const discard = useCallback(async () => {
    setDiscarding(false);
    if (timer.current) clearTimeout(timer.current);
    setBusy(true);
    try {
      if (inFlight.current) await inFlight.current;
      const next = await discardStorefrontDraft(locale);
      setPage(next);
      current.current = next.page;
      lastSaved.current = JSON.stringify(next.page);
      setInitial(next.page);
      setGeneration((value) => value + 1);
      setInvalidBlock(null);
      setStatus('clean');
      toast.success(t('discarded'));
    } catch (error) {
      toast.error(errorMessage(error, t('discardFailed')));
    } finally {
      setBusy(false);
    }
  }, [errorMessage, locale, setPage, t]);

  const services: StorefrontEditorServices = useMemo(
    () => ({
      partner,
      logoUrlFor: (key) => {
        if (!key) return null;
        if (key === page.draftData?.root.props.logoAssetKey) return page.draftLogoUrl;
        if (key === page.page.root.props.logoAssetKey) return page.logoUrl;
        return null;
      },
      uploadLogo: async (file) => {
        // The upload edits the draft only when one exists, so make sure the
        // current work is saved as one first; otherwise it would go live.
        if (!(await flush(!page.draftData))) return undefined;
        const next = await changeStorefrontPage(locale, { action: 'logo', file });
        setPage(next);
        const saved = next.draftData ?? next.page;
        lastSaved.current = JSON.stringify(saved);
        current.current = saved;
        return saved.root.props.logoAssetKey;
      },
      imageUrlFor: (key) => (key && page.imageUrls?.[key]) || null,
      uploadHeroImage: async (blockId, file) => {
        // As with the logo: save the work as a draft first, so the upload
        // edits that draft (where the block exists) instead of going live.
        if (!(await flush(!page.draftData))) return undefined;
        const next = await changeStorefrontPage(locale, {
          action: 'heroImage',
          blockId,
          file,
        });
        setPage(next);
        const saved = next.draftData ?? next.page;
        lastSaved.current = JSON.stringify(saved);
        current.current = saved;
        const block = saved.content.find(
          (item) => item.type === 'Hero' && item.props.id === blockId,
        );
        return block?.type === 'Hero' ? block.props.imageAssetKey : undefined;
      },
      openLink: setLinkEditor,
    }),
    [flush, locale, page, partner, setPage],
  );

  const ui: EditorUi = {
    status,
    invalidBlock,
    hasDraft: !!page.draftData || status === 'saving' || status === 'invalid',
    busy,
    retry: () => void flush(true),
    askDiscard: () => setDiscarding(true),
    publish: (data) => void onPublish(data),
    registerSelect,
  };

  // Raw catalog strings: Puck fills its own `{title}`-style placeholders,
  // which ICU formatting would otherwise try to resolve.
  const messages = useMessages();
  const dictionary = messages.partner.editor.puck;
  const viewports = useMemo(
    () => [
      { width: 360, height: 'auto' as const, icon: 'Smartphone' as const, label: t('viewports.small') },
      { width: 768, height: 'auto' as const, icon: 'Tablet' as const, label: t('viewports.medium') },
      { width: 1280, height: 'auto' as const, icon: 'Monitor' as const, label: t('viewports.large') },
    ],
    [t],
  );
  const overrides: Partial<Overrides<StorefrontEditorConfig>> = useMemo(
    () => ({
      // Puck's own Publish control is a `span` a keyboard cannot reach; the
      // header renders an accessible button instead.
      headerActions: () => <HeaderActions />,
      iframe: ({ children, document }) => (
        <CanvasDocument document={document}>{children}</CanvasDocument>
      ),
    }),
    [],
  );

  return (
    <StorefrontEditorContext.Provider value={services}>
      <EditorUiContext.Provider value={ui}>
        <div
          className="h-dvh"
          style={
            {
              '--puck-font-family':
                locale === 'fa' ? 'var(--font-yekan), sans-serif' : 'var(--font-inter), sans-serif',
            } as React.CSSProperties
          }
        >
          <Puck
            key={generation}
            config={config}
            data={initial}
            onChange={onChange}
            dictionary={dictionary}
            viewports={viewports}
            overrides={overrides}
            fieldTransforms={FIELD_TRANSFORMS}
            headerTitle={t('headerTitle')}
            headerPath={storefrontHost(partner.slug) ?? undefined}
            height="100dvh"
          />
        </div>
        <LinkDialog editor={linkEditor} onClose={() => setLinkEditor(null)} />
        <ConfirmModal
          isOpen={discarding}
          onClose={() => setDiscarding(false)}
          onConfirm={() => void discard()}
          title={t('discardTitle')}
          message={t('discardMessage')}
          confirmButtonText={t('discardConfirm')}
        />
      </EditorUiContext.Provider>
    </StorefrontEditorContext.Provider>
  );
}

/** Save state, Discard and Publish, in Puck's header. */
function HeaderActions() {
  const ui = useContext(EditorUiContext)!;
  const t = useTranslations('partner.editor');
  const data = usePuck((s) => s.appState.data);
  const locale = useLocale();
  const dispatch = usePuck((s) => s.dispatch);
  const BackIcon = locale === 'fa' ? IconArrowRight : IconArrowLeft;

  const { registerSelect } = ui;
  useEffect(() => {
    registerSelect((index) =>
      dispatch({
        type: 'setUi',
        ui: { itemSelector: { index, zone: ROOT_ZONE }, rightSideBarVisible: true },
      }),
    );
  }, [dispatch, registerSelect]);

  const message =
    ui.status === 'invalid'
      ? ui.invalidBlock
        ? t('status.invalidBlock', { block: ui.invalidBlock })
        : t('status.invalidPage', { max: MAX_BLOCKS })
      : t(`status.${ui.status}`);

  return (
    <div className="flex items-center gap-2">
      <p
        role="status"
        aria-live="polite"
        className={cn(
          'flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium',
          ui.status === 'failed' || ui.status === 'invalid'
            ? 'text-red-700'
            : 'text-slate-600',
        )}
      >
        {ui.status === 'saving' && (
          <IconLoader2 className="size-4 shrink-0 animate-spin" aria-hidden />
        )}
        {ui.status === 'saved' && (
          <IconCheck className="size-4 shrink-0 text-emerald-700" aria-hidden />
        )}
        {(ui.status === 'failed' || ui.status === 'invalid') && (
          <IconAlertTriangle className="size-4 shrink-0" aria-hidden />
        )}
        <span>{message}</span>
      </p>
      {ui.status === 'failed' && (
        <Button variant="outline" className="min-h-9 whitespace-nowrap" onClick={ui.retry}>
          {t('status.retry')}
        </Button>
      )}
      {ui.hasDraft && (
        <Button
          variant="ghost"
          className="min-h-9 whitespace-nowrap text-red-700"
          disabled={ui.busy}
          onClick={ui.askDiscard}
        >
          {t('discard')}
        </Button>
      )}
      <Link
        href="/dashboard/partner/storefront"
        className="flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-3 text-[13px] font-semibold text-slate-700 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <BackIcon className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <Button
        className="min-h-9 gap-1.5 whitespace-nowrap"
        disabled={ui.busy}
        onClick={() => ui.publish(data)}
      >
        <IconWorldUpload className="size-4" aria-hidden />
        {t('puck.header-publish')}
      </Button>
    </div>
  );
}

/**
 * The canvas is an iframe: give its document the dashboard's language,
 * direction and font classes, so the preview reads as the storefront does.
 */
function CanvasDocument({
  document: frame,
  children,
}: {
  document?: Document;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!frame) return;
    const host = globalThis.document;
    frame.documentElement.setAttribute('lang', host.documentElement.lang);
    frame.documentElement.setAttribute('dir', host.documentElement.dir);
    frame.body.setAttribute('class', host.body.className);
  }, [frame]);
  return <>{children}</>;
}
