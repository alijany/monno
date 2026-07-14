'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconCheck, IconPlus, IconX } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import {
  activateRecipe,
  addAgencyChannel,
  useCreateAgency,
  useCreateCrawlTarget,
  useCreateRecipeDraft,
} from './crawler.api';
import { AGENCY_SITE_KEY } from './crawler.types';

interface AddTargetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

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
 * "Easy to test target websites" (E1-9 dogfooding): registers a crawl
 * target + a pilot agency + an opted-in website channel linked to it, and
 * optionally validates+activates a pasted recipe — the same sequence
 * `tools/seed-pilot.ts` does from the CLI, but from the dashboard. On
 * success the target shows up in the list, ready for "اجرای کراول".
 */
export function AddTargetModal({
  isOpen,
  onClose,
  onCreated,
}: AddTargetModalProps) {
  const createTarget = useCreateCrawlTarget();
  const createAgency = useCreateAgency();
  const createRecipe = useCreateRecipeDraft();

  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [recipeJson, setRecipeJson] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setBaseUrl('');
      setRecipeJson('');
      setHint(undefined);
      setSteps([]);
    }
  }, [isOpen]);

  const markDone = (label: string) =>
    setSteps((prev) => [...prev, { label, done: true }]);

  const submit = async () => {
    if (!name.trim() || !baseUrl.trim()) {
      setHint('نام و آدرس سایت الزامی است.');
      return;
    }
    let recipeSpec: Record<string, unknown> | undefined;
    if (recipeJson.trim()) {
      try {
        recipeSpec = JSON.parse(recipeJson);
      } catch {
        setHint('رسپی معتبر نیست — JSON را بررسی کنید.');
        return;
      }
    }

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

      const agency = await createAgency.submit({ name: `${name.trim()} (آزمایشی)` });
      markDone('آژانس آزمایشی ساخته شد.');

      await addAgencyChannel(agency.id, {
        type: 'website',
        address: baseUrl.trim(),
        optIn: true,
        crawlTargetId: target.id,
      });
      markDone('کانال وب‌سایت با رضایت ثبت‌شده متصل شد.');

      if (recipeSpec) {
        const recipe = await createRecipe.submit({
          targetId: target.id,
          spec: recipeSpec,
          notes: 'از داشبورد',
        });
        await activateRecipe(recipe.id);
        markDone(`رسپی نسخه ${recipe.version} فعال شد.`);
      }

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
      <div className="p-6 flex flex-col gap-4 overflow-auto">
        <div className="flex justify-between items-center">
          <div>
            <div className="font-bold text-lg text-slate-700">
              افزودن سایت هدف آزمایشی
            </div>
            <div className="text-[12px] text-slate-400">
              آژانس، کانال وب‌سایت (با رضایت) و در صورت نیاز رسپی را یک‌جا
              می‌سازد — معادل داشبوردیِ seed-pilot.ts.
            </div>
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Input
            label="نام سایت"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="namigasht"
          />
          <Input
            label="آدرس پایه"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://www.example.com"
            dir="ltr"
          />
        </div>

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
            rows={10}
            value={recipeJson}
            onChange={(e) => setRecipeJson(e.target.value)}
            placeholder="JSON رسپی را اینجا paste کنید…"
            dir="ltr"
            className="font-mono text-[12px]"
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
              {running ? 'در حال ثبت...' : 'ثبت سایت هدف'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
