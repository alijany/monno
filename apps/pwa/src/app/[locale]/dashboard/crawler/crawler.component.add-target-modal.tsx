'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import {
  IconAlertTriangle,
  IconCheck,
  IconPlus,
  IconWorldWww,
  IconX,
} from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import {
  activateRecipe,
  addAgencyChannel,
  linkChannelToTarget,
  useCreateAgency,
  useCreateCrawlTarget,
  useCreateRecipeDraft,
  useLinkableAgencies,
} from './crawler.api';
import {
  AGENCY_SITE_KEY,
  LinkableAgency,
  linkBlocker,
  linkBlockerText,
} from './crawler.types';

/** A minimal starting point — a single listing→detail page-type graph. */
const RECIPE_EXAMPLE = `{
  "engineVersion": 1,
  "engine": "http",
  "entrypoints": [{ "url": "/tours", "pageType": "listing" }],
  "pageTypes": {
    "listing": {
      "detect": [{ "selector": "a[href*='/tour/']", "min": 1 }],
      "navigate": [
        { "op": "follow", "selector": "a[href*='/tour/']", "to": "detail" }
      ]
    },
    "detail": {
      "detect": [{ "selector": "h1", "min": 1 }],
      "identity": [{ "strategy": "content-fingerprint" }],
      "fields": {
        "title": { "rules": [{ "selector": "h1", "transform": ["trim"] }], "required": true },
        "priceAmount": { "rules": [{ "selector": ".price", "transform": ["normalizeDigits", "parsePrice"] }], "type": "number" }
      }
    }
  },
  "limits": { "maxDepth": 3, "maxUrls": 200 },
  "politeness": { "crawlDelayMs": 500 }
}`;

type Step = { label: string; done: boolean };

/**
 * Registers a crawl target, in one of two modes:
 *
 * - **آژانس ثبت‌شده** — attach the target to an agency that signed itself up
 *   (E4-8), by linking its *existing* website channel. This is the seam between
 *   E4 and E1, and the reason the mode exists: the other mode cannot serve a
 *   real agency, because it would have to invent their consent.
 * - **آژانس آزمایشی** — mint a throwaway agency + channel + target together
 *   (E1-9 dogfooding, the dashboard form of `tools/seed-pilot.ts`). Honest only
 *   because the agency being consented for is one we just created ourselves.
 */
export function AddTargetModal({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const createTarget = useCreateCrawlTarget();
  const createAgency = useCreateAgency();
  const createRecipe = useCreateRecipeDraft();
  const agencies = useLinkableAgencies();

  const [mode, setMode] = useState<'existing' | 'test'>('existing');
  const [agencyId, setAgencyId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [recipeJson, setRecipeJson] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode('existing');
      setAgencyId(null);
      setName('');
      setBaseUrl('');
      setRecipeJson('');
      setHint(undefined);
      setSteps([]);
    }
  }, [isOpen]);

  const selected =
    agencies.data?.items.find((item) => item.id === agencyId) ?? null;

  /** Picking an agency fills in what they already told us. */
  const pickAgency = (agency: LinkableAgency) => {
    setAgencyId(agency.id);
    setName(agency.name);
    setBaseUrl(agency.website?.url ?? '');
    setHint(undefined);
  };

  const markDone = (label: string) =>
    setSteps((prev) => [...prev, { label, done: true }]);

  const parseRecipe = (): Record<string, unknown> | null | false => {
    if (!recipeJson.trim()) return null;
    try {
      return JSON.parse(recipeJson) as Record<string, unknown>;
    } catch {
      setHint('رسپی معتبر نیست — JSON را بررسی کنید.');
      return false;
    }
  };

  const applyRecipe = async (
    targetId: number,
    spec: Record<string, unknown>,
  ) => {
    const recipe = await createRecipe.submit({
      targetId,
      spec,
      notes: 'از داشبورد',
    });
    await activateRecipe(recipe.id);
    markDone(`رسپی نسخه ${recipe.version} فعال شد.`);
  };

  const submit = async () => {
    if (!name.trim() || !baseUrl.trim()) {
      setHint('نام و آدرس سایت الزامی است.');
      return;
    }

    // Re-checked at submit, not just at render: the agency could have withdrawn
    // consent while this modal sat open.
    if (mode === 'existing') {
      if (!selected) {
        setHint('یک آژانس را انتخاب کنید.');
        return;
      }
      const blocker = linkBlocker(selected);
      if (blocker) {
        setHint(`این آژانس ${linkBlockerText[blocker]} است.`);
        return;
      }
    }

    const recipeSpec = parseRecipe();
    if (recipeSpec === false) return;

    setHint(undefined);
    setSteps([]);
    setRunning(true);
    try {
      const target = await createTarget.submit({
        siteKey: AGENCY_SITE_KEY,
        name: name.trim(),
        baseUrl: baseUrl.trim(),
        requiresAuth: false,
      });
      markDone(`سایت هدف «${target.name}» ثبت شد.`);

      if (mode === 'existing' && selected?.website) {
        await linkChannelToTarget(selected.website.id, target.id);
        markDone(
          `به کانال وب‌سایتِ «${selected.name}» متصل شد — رضایت از قبل ثبت شده بود.`,
        );
      } else {
        const agency = await createAgency.submit({
          name: `${name.trim()} (آزمایشی)`,
        });
        markDone('آژانس آزمایشی ساخته شد.');

        await addAgencyChannel(agency.id, {
          type: 'website',
          address: baseUrl.trim(),
          optIn: true,
          crawlTargetId: target.id,
        });
        markDone('کانال وب‌سایت با رضایت ثبت‌شده متصل شد.');
      }

      if (recipeSpec) await applyRecipe(target.id, recipeSpec);

      agencies.refresh();
      onCreated?.();
    } catch (err) {
      setHint(
        (err as { message?: string })?.message ?? 'ثبت سایت هدف ناموفق بود.',
      );
    } finally {
      setRunning(false);
    }
  };

  const done = steps.length > 0 && !running && !hint;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="lg:min-w-[560px] flex flex-col overflow-hidden bg-white"
    >
      <div className="p-6 flex flex-col gap-4 overflow-auto max-h-[85vh]">
        <div className="flex justify-between items-center">
          <div>
            <div className="font-bold text-lg text-slate-700">
              افزودن سایت هدف
            </div>
            <div className="text-[12px] text-slate-400">
              سایت هدف را به آژانسی که خودش ثبت‌نام کرده وصل کنید، یا یک آژانس
              آزمایشی بسازید.
            </div>
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        {!done && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-1.5">
            <ModeTab
              active={mode === 'existing'}
              onClick={() => setMode('existing')}
              label="آژانس ثبت‌شده"
            />
            <ModeTab
              active={mode === 'test'}
              onClick={() => {
                setMode('test');
                setAgencyId(null);
              }}
              label="آژانس آزمایشی"
            />
          </div>
        )}

        {mode === 'existing' && !done && (
          <AgencyPicker
            agencies={agencies.data?.items}
            isLoading={agencies.isLoading}
            selectedId={agencyId}
            onPick={pickAgency}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Input
            label="نام سایت"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="namigasht"
            disabled={running}
          />
          <Input
            label="آدرس پایه"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://www.example.com"
            dir="ltr"
            disabled={running}
          />
        </div>

        {mode === 'existing' && selected?.website && (
          <p className="text-[11px] leading-5 text-slate-400">
            آدرس از کانال وب‌سایت آژانس پر شده است. اگر تغییرش دهید، خزش از آدرس
            جدید انجام می‌شود ولی آدرسِ ثبت‌شدهٔ آژانس دست‌نخورده می‌ماند.
          </p>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <div className="text-sm text-slate-500">
              رسپی DSL (اختیاری — بعداً هم می‌توان اضافه کرد)
            </div>
            <button
              type="button"
              className="text-[12px] text-sky-600 hover:underline"
              onClick={() => setRecipeJson(RECIPE_EXAMPLE)}
            >
              درج نمونه
            </button>
          </div>
          <Input
            textarea
            rows={8}
            value={recipeJson}
            onChange={(e) => setRecipeJson(e.target.value)}
            placeholder="JSON رسپی را اینجا paste کنید…"
            dir="ltr"
            className="font-mono text-[12px]"
            disabled={running}
          />
        </div>

        {steps.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3">
            {steps.map((step, i) => (
              <div
                key={i}
                className="flex items-center gap-2 text-[12px] text-slate-600"
              >
                <IconCheck className="size-3.5 text-emerald-500" />
                {step.label}
              </div>
            ))}
          </div>
        )}

        {hint && <div className="text-sm text-rose-500">{hint}</div>}
        {done && (
          <div className="text-sm text-emerald-600">
            آماده است — از کارت سایت هدف «اجرای کراول» را بزنید.
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {done ? 'بستن' : 'انصراف'}
          </Button>
          {!done && (
            <Button onClick={submit} disabled={running}>
              <IconPlus className="size-4 ml-1" />
              {running
                ? 'در حال ثبت...'
                : mode === 'existing'
                  ? 'ثبت و اتصال'
                  : 'ثبت سایت هدف'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function ModeTab({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
        active ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-500',
      )}
    >
      {label}
    </button>
  );
}

/**
 * Every agency is listed, including the ones that can't be attached — an
 * operator who can't find the agency they're looking for assumes a bug, whereas
 * a greyed row with a reason tells them what to go fix (and, for missing
 * consent, that only the agency itself can fix it).
 */
function AgencyPicker({
  agencies,
  isLoading,
  selectedId,
  onPick,
}: {
  agencies?: LinkableAgency[];
  isLoading: boolean;
  selectedId: number | null;
  onPick: (agency: LinkableAgency) => void;
}) {
  if (isLoading) {
    return (
      <div className="text-[12px] text-slate-400">در حال بارگذاری آژانس‌ها…</div>
    );
  }

  if (!agencies?.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-[12px] text-slate-400">
        هنوز آژانسی ثبت نشده است.
      </div>
    );
  }

  return (
    <div className="flex max-h-56 flex-col gap-1.5 overflow-auto">
      {agencies.map((agency) => {
        const blocker = linkBlocker(agency);
        const selected = agency.id === selectedId;

        return (
          <button
            key={agency.id}
            type="button"
            disabled={!!blocker}
            onClick={() => onPick(agency)}
            className={cn(
              'flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-right transition-colors',
              blocker
                ? 'cursor-not-allowed border-slate-100 opacity-60'
                : selected
                  ? 'border-sky-200 bg-sky-50/60'
                  : 'border-slate-100 hover:bg-slate-50',
            )}
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-slate-700">
                {agency.name}
              </span>
              <span
                dir="ltr"
                className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400"
              >
                {agency.website ? (
                  <>
                    <IconWorldWww className="size-3" />
                    {agency.website.url.replace(/^https?:\/\//, '')}
                  </>
                ) : (
                  <span dir="rtl">—</span>
                )}
              </span>
            </span>

            {blocker ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                <IconAlertTriangle className="size-3" />
                {linkBlockerText[blocker]}
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-100">
                رضایت ثبت‌شده
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
