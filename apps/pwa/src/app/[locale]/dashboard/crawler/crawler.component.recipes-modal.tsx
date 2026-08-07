'use client';

import { Button } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import {
  IconCheck,
  IconChevronDown,
  IconPlayerPlay,
  IconRotateClockwise,
  IconX,
} from '@tabler/icons-react';
import { useState } from 'react';
import {
  activateRecipe,
  useRecipeSamples,
  useRecipes,
  useRunRegression,
  useValidateRecipe,
} from './crawler.api';
import { GateBadge, RecipeStatusPill } from './crawler.component.status-pill';
import {
  CrawlTarget,
  RecipeStatus,
  RecipeVersion,
  RegressionRunResult,
} from './crawler.types';

interface RecipesModalProps {
  target: CrawlTarget;
  isOpen: boolean;
  onClose: () => void;
}

/** Matches the backend's gate thresholds (validation.comparator.ts): price/date fields need 0.95, everything else 0.85. */
const PRICE_DATE_RE = /price|date/i;
const fieldThreshold = (field: string) => (PRICE_DATE_RE.test(field) ? 0.95 : 0.85);

const fmtDateTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('fa-IR') : '—';

const fmtCost = (usd?: number) =>
  usd != null ? `$${usd.toFixed(2)}` : undefined;

function AccuracyTable({
  perFieldAccuracy,
  gateFailures,
  skippedFields,
}: {
  perFieldAccuracy: Record<string, number>;
  gateFailures?: string[];
  skippedFields?: string[];
}) {
  const rows = Object.entries(perFieldAccuracy).sort((a, b) => a[1] - b[1]);
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2 text-[12px]">
      <table className="w-full text-right">
        <thead>
          <tr className="text-slate-400">
            <th className="py-1 px-2 font-medium">فیلد</th>
            <th className="py-1 px-2 font-medium">دقت</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([field, accuracy]) => {
            const pass = accuracy >= fieldThreshold(field);
            return (
              <tr key={field} className="border-t border-slate-100">
                <td className="py-1 px-2 font-mono text-slate-600">{field}</td>
                <td
                  className={`py-1 px-2 font-medium ${pass ? 'text-emerald-600' : 'text-rose-600'}`}
                >
                  {(accuracy * 100).toFixed(1)}٪
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!!gateFailures?.length && (
        <div className="mt-2 space-y-0.5">
          {gateFailures.map((f) => (
            <div key={f} className="text-[11px] text-rose-500">
              {f}
            </div>
          ))}
        </div>
      )}
      {!!skippedFields?.length && (
        <div className="mt-1 text-[11px] text-slate-400">
          فیلدهای بدون معیار مقایسه: {skippedFields.join('، ')}
        </div>
      )}
    </div>
  );
}

function SamplesTable({ recipeId }: { recipeId: number }) {
  const { data, error, isLoading } = useRecipeSamples(recipeId);
  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      isEmpty={(d) => !d.length}
      emptyMessage="نمونه‌ای ثبت نشده."
      variant="inline"
    >
      <div className="space-y-2">
        {data?.map((s) => (
          <div
            key={s.id}
            className="rounded-lg border border-slate-100 bg-white p-2 text-[12px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-slate-600" title={s.url}>
                {s.url}
              </span>
              <span className="shrink-0 text-slate-400">{s.pageType}</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {s.labeledExtraction.title ?? 'نامشخص'} ·{' '}
              {s.labeledExtraction.destination ?? 'نامشخص'} ·{' '}
              {s.labeledExtraction.priceText ?? 'نامشخص'} ·{' '}
              {s.labeledExtraction.capacityStatus} ·{' '}
              {s.labeledExtraction.variants.length.toLocaleString('fa-IR')} گزینه هتل
            </div>
            <div className="mt-1 text-[11px] text-slate-300">
              برچسب‌گذاری: {fmtDateTime(s.labeledAt)}
              {s.model ? ` · ${s.model}` : ''}
            </div>
          </div>
        ))}
      </div>
    </DataView>
  );
}

function RecipeRow({
  recipe,
  onChanged,
}: {
  recipe: RecipeVersion;
  onChanged?: () => void;
}) {
  const [accuracyOpen, setAccuracyOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [regressionResult, setRegressionResult] = useState<RegressionRunResult | null>(null);
  const [activateLoading, setActivateLoading] = useState(false);
  const [hint, setHint] = useState<string | undefined>();

  const validate = useValidateRecipe(recipe.id);
  const regression = useRunRegression(recipe.id);
  const validation = recipe.validation;

  const handleValidate = async () => {
    setHint(undefined);
    try {
      await validate.submit({});
      onChanged?.();
    } catch (err) {
      setHint((err as { message?: string })?.message ?? 'اعتبارسنجی ناموفق بود.');
    }
  };

  const handleRegression = async () => {
    setHint(undefined);
    try {
      const result = await regression.submit(undefined);
      setRegressionResult(result);
    } catch (err) {
      setHint((err as { message?: string })?.message ?? 'رگرسیون ناموفق بود.');
    }
  };

  const handleActivate = async () => {
    setHint(undefined);
    setActivateLoading(true);
    try {
      await activateRecipe(recipe.id);
      onChanged?.();
    } catch (err) {
      setHint((err as { message?: string })?.message ?? 'فعال‌سازی ناموفق بود.');
    } finally {
      setActivateLoading(false);
    }
  };

  const validating = recipe.status === RecipeStatus.VALIDATING;
  const canActivate =
    recipe.status === RecipeStatus.DRAFT || recipe.status === RecipeStatus.REJECTED;

  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="font-medium text-slate-700">
          نسخه {recipe.version.toLocaleString('fa-IR')}
          {recipe.notes && (
            <span className="mr-2 text-[12px] font-normal text-slate-400">
              {recipe.notes}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <RecipeStatusPill status={recipe.status} />
          <GateBadge gatePassed={validation?.gatePassed} />
        </div>
      </div>

      {validation && (
        <div className="text-[11px] text-slate-400">
          {validation.sampleSize != null &&
            `${validation.sampleSize.toLocaleString('fa-IR')} نمونه · `}
          {validation.model && `مدل ${validation.model} · `}
          {fmtCost(validation.costUsd) && `${fmtCost(validation.costUsd)} · `}
          {fmtDateTime(validation.validatedAt)}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {validation?.perFieldAccuracy && (
          <button
            type="button"
            onClick={() => setAccuracyOpen((v) => !v)}
            className="flex items-center gap-1 text-[12px] text-slate-600 hover:text-slate-800"
          >
            جزئیات دقت
            <IconChevronDown
              className={`size-3.5 transition-transform ${accuracyOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSamplesOpen((v) => !v)}
          className="flex items-center gap-1 text-[12px] text-slate-600 hover:text-slate-800"
        >
          نمونه‌ها
          <IconChevronDown
            className={`size-3.5 transition-transform ${samplesOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {accuracyOpen && validation?.perFieldAccuracy && (
        <AccuracyTable
          perFieldAccuracy={validation.perFieldAccuracy}
          gateFailures={validation.gateFailures}
          skippedFields={validation.skippedFields}
        />
      )}

      {samplesOpen && <SamplesTable recipeId={recipe.id} />}

      {regressionResult && (
        <div className="rounded-lg border border-sky-100 bg-sky-50/60 p-2 text-[11px] text-sky-700">
          نتیجه رگرسیون (محلی، ذخیره نشد): {regressionResult.replayed.toLocaleString('fa-IR')}{' '}
          نمونه بازپخش شد ·{' '}
          {regressionResult.report.gatePassed ? 'گیت: پاس' : 'گیت: رد'}
          {!!regressionResult.skipped.length &&
            ` · ${regressionResult.skipped.length.toLocaleString('fa-IR')} نمونه رد شد`}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          variant="outline"
          size="sm"
          onClick={handleValidate}
          disabled={validating || validate.isLoading}
        >
          <IconPlayerPlay className="size-4 ml-1" />
          {validating ? 'در حال اعتبارسنجی...' : 'اعتبارسنجی'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRegression}
          disabled={regression.isLoading}
        >
          <IconRotateClockwise className="size-4 ml-1" />
          {regression.isLoading ? 'در حال بازپخش...' : 'رگرسیون'}
        </Button>
        {canActivate && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleActivate}
            disabled={activateLoading}
          >
            <IconCheck className="size-4 ml-1" />
            {activateLoading ? 'در حال فعال‌سازی...' : 'فعال‌سازی'}
          </Button>
        )}
      </div>

      {hint && <div className="text-[11px] text-rose-500">{hint}</div>}
    </div>
  );
}

/**
 * Operator window into the M3 validation harness (E1's remaining MVP item —
 * M4/M5/M6 automation is descoped, so a human watches gate/accuracy and
 * decides when to (re)validate/activate a recipe by hand). Docs:
 * docs/engine/e1-extraction-engine.md §9.6, docs/e1-state.md.
 */
export function RecipesModal({ target, isOpen, onClose }: RecipesModalProps) {
  const { data: recipes, error, isLoading, refresh } = useRecipes(target.id);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="lg:min-w-[720px] bg-white">
      <div className="p-6 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center">
          <div className="font-bold text-lg text-slate-700">
            دستورالعمل‌های استخراج — {target.name}
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-5" />
          </Button>
        </div>

        <DataView
          data={recipes}
          error={error}
          isLoading={isLoading}
          isEmpty={(d) => !d.length}
          emptyMessage="هنوز دستورالعملی برای این سایت ثبت نشده."
          onRetry={refresh}
        >
          <div className="flex flex-col gap-2">
            {recipes?.map((recipe) => (
              <RecipeRow key={recipe.id} recipe={recipe} onChanged={refresh} />
            ))}
          </div>
        </DataView>
      </div>
    </Modal>
  );
}
