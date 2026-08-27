'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconCheck, IconFlask, IconPlus, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  activateRecipe,
  addAgencyChannel,
  useCreateAgency,
  useCreateCrawlTarget,
  useCreateRecipeDraft,
} from './crawler.api';
import { AGENCY_SITE_KEY } from './crawler.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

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

/**
 * Mints a throwaway agency + self-accepted website channel + target together
 * (E1-9 dogfooding, the dashboard form of `tools/seed-pilot.ts`).
 *
 * This used to have a second mode that attached a target to a *registered*
 * agency, which made this screen a second onboarding route competing with the
 * review queue — and one where the operator retyped a name and a URL the system
 * already held. Real agencies are now configured where their address was
 * approved (`/dashboard/agencies`), so all that is left here is the honest
 * case: the agency being consented for is one we just invented ourselves.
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
  const t = useTranslations('dashboard.crawler.addTest');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const createTarget = useCreateCrawlTarget();
  const createAgency = useCreateAgency();
  const createRecipe = useCreateRecipeDraft();

  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [recipeJson, setRecipeJson] = useState('');
  const [hint, setHint] = useState<string | undefined>();
  const [steps, setSteps] = useState<string[]>([]);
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

  const markDone = (label: string) => setSteps((prev) => [...prev, label]);

  const submit = async () => {
    if (!name.trim() || !baseUrl.trim()) {
      setHint(t('errors.required'));
      return;
    }

    let recipeSpec: Record<string, unknown> | undefined;
    if (recipeJson.trim()) {
      try {
        recipeSpec = JSON.parse(recipeJson) as Record<string, unknown>;
      } catch {
        setHint(t('errors.json'));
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
      markDone(t('steps.target', { name: target.name }));

      const agency = await createAgency.submit({
        name: t('testAgencyName', { name: name.trim() }),
      });
      markDone(t('steps.agency'));

      // Created *with* the target, which is what makes the server record the
      // acceptance decision here — a test site must not file itself into the
      // operator's own review queue.
      await addAgencyChannel(agency.id, {
        type: 'website',
        address: baseUrl.trim(),
        optIn: true,
        crawlTargetId: target.id,
      });
      markDone(t('steps.channel'));

      if (recipeSpec) {
        const recipe = await createRecipe.submit({
          targetId: target.id,
          spec: recipeSpec,
          notes: t('recipeNote'),
        });
        await activateRecipe(recipe.id);
        markDone(
          t('steps.recipe', { version: format.number(recipe.version) }),
        );
      }

      onCreated?.();
    } catch (err) {
      setHint(errorMessage(err, t('errors.failed')));
    } finally {
      setRunning(false);
    }
  };

  const done = steps.length > 0 && !running && !hint;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="flex flex-col overflow-hidden bg-white lg:min-w-[560px]"
    >
      <div className="flex max-h-[85vh] flex-col gap-4 overflow-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-800">{t('title')}</h2>
            <p className="mt-1 text-[12px] leading-5 text-slate-500">
              {t('intro')}
            </p>
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        {/* Says what this creates before it creates it: an operator who wanted
            to onboard a real agency must find out here, not afterwards. */}
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-6 text-amber-700">
          <IconFlask className="mt-0.5 size-4 shrink-0" />
          {t('notice')}
        </p>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Input
            label={t('nameLabel')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="namigasht"
            disabled={running}
          />
          <Input
            label={t('urlLabel')}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://www.example.com"
            dir="ltr"
            className="ltr:text-left"
            disabled={running}
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-sm text-slate-600">{t('recipeLabel')}</span>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-[12px] font-medium text-primary-700 hover:bg-canvas"
              onClick={() => setRecipeJson(RECIPE_EXAMPLE)}
            >
              {t('insertExample')}
            </button>
          </div>
          <Input
            textarea
            rows={8}
            value={recipeJson}
            onChange={(e) => setRecipeJson(e.target.value)}
            placeholder={t('recipePlaceholder')}
            dir="ltr"
            className="font-mono text-[12px] ltr:text-left"
            disabled={running}
          />
        </div>

        {steps.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-slate-50 p-3">
            {steps.map((step) => (
              <div
                key={step}
                className="flex items-center gap-2 text-[12px] text-slate-600"
              >
                <IconCheck className="size-3.5 shrink-0 text-emerald-600" />
                {step}
              </div>
            ))}
          </div>
        )}

        {hint && (
          <p className="text-sm text-red-600" role="alert">
            {hint}
          </p>
        )}
        {done && <p className="text-sm text-emerald-700">{t('done')}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {done ? t('close') : t('cancel')}
          </Button>
          {!done && (
            <Button onClick={submit} disabled={running} className="gap-1.5">
              <IconPlus className="size-4" />
              {running ? t('saving') : t('action')}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
