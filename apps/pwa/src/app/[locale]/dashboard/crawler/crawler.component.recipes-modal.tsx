'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import {
  IconCheck,
  IconChevronDown,
  IconPencilPlus,
  IconPlayerPlay,
  IconPlus,
  IconRotateClockwise,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  activateRecipe,
  useCreateRecipeDraft,
  useRecipeSamples,
  useRecipes,
  useRunRegression,
  useValidateRecipe,
} from './crawler.api';
import { GateBadge, RecipeStatusPill } from './crawler.component.status-pill';
import {
  CrawlTarget,
  RecipeSpecIssue,
  RecipeStatus,
  RecipeVersion,
  RegressionRunResult,
} from './crawler.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

interface RecipesModalProps {
  target: CrawlTarget;
  isOpen: boolean;
  onClose: () => void;
}

/** Matches the backend's gate thresholds (validation.comparator.ts): price/date fields need 0.95, everything else 0.85. */
const PRICE_DATE_RE = /price|date/i;
const fieldThreshold = (field: string) =>
  PRICE_DATE_RE.test(field) ? 0.95 : 0.85;

function AccuracyTable({
  perFieldAccuracy,
  gateFailures,
  skippedFields,
}: {
  perFieldAccuracy: Record<string, number>;
  gateFailures?: string[];
  skippedFields?: string[];
}) {
  const t = useTranslations('dashboard.crawler.recipes');
  const format = useFormatter();
  const rows = Object.entries(perFieldAccuracy).sort((a, b) => a[1] - b[1]);

  return (
    <div className="rounded-xl bg-slate-50 p-2 text-[12px]">
      <div className="overflow-x-auto">
        <table className="w-full text-start">
          <thead>
            <tr className="text-slate-400">
              <th className="px-2 py-1 text-start font-medium">
                {t('accuracy.field')}
              </th>
              <th className="px-2 py-1 text-start font-medium">
                {t('accuracy.value')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([field, accuracy]) => {
              const pass = accuracy >= fieldThreshold(field);
              return (
                <tr key={field} className="border-t border-line">
                  <td className="px-2 py-1 font-mono text-slate-600" dir="ltr">
                    {field}
                  </td>
                  <td
                    className={`px-2 py-1 font-medium ${
                      pass ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {format.number(accuracy, 'percent')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!!gateFailures?.length && (
        <div className="mt-2 space-y-0.5">
          {gateFailures.map((failure) => (
            <p key={failure} className="text-[11px] text-red-700">
              {failure}
            </p>
          ))}
        </div>
      )}
      {!!skippedFields?.length && (
        <p className="mt-1 text-[11px] text-slate-500">
          {/* The separator is the locale's, not ours: a hardcoded `،` renders
              in English too, and a hardcoded `,` reads wrong in Persian. */}
          {t('accuracy.skipped', { fields: format.list(skippedFields) })}
        </p>
      )}
    </div>
  );
}

function SamplesTable({ recipeId }: { recipeId: number }) {
  const t = useTranslations('dashboard.crawler.recipes');
  const format = useFormatter();
  const { data, error, isLoading } = useRecipeSamples(recipeId);

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      isEmpty={(d) => !d.length}
      emptyMessage={t('samples.empty')}
      errorTitle={t('dataError.title')}
      errorMessage={t('dataError.message')}
      variant="inline"
    >
      <div className="space-y-2">
        {data?.map((sample) => (
          <div
            key={sample.id}
            className="rounded-xl border border-line bg-white p-2 text-[12px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                dir="ltr"
                className="truncate text-slate-600"
                title={sample.url}
              >
                {sample.url}
              </span>
              <span className="shrink-0 text-slate-400">{sample.pageType}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {[
                sample.labeledExtraction.title ?? t('samples.unknown'),
                sample.labeledExtraction.destination ?? t('samples.unknown'),
                sample.labeledExtraction.priceText ?? t('samples.unknown'),
                t(`samples.capacity.${sample.labeledExtraction.capacityStatus}`),
                t('samples.variants', {
                  count: format.number(sample.labeledExtraction.variants.length),
                }),
              ].join(' · ')}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {t('samples.labeledAt', {
                date: format.dateTime(new Date(sample.labeledAt), 'stamp'),
              })}
              {sample.model ? ` · ${sample.model}` : ''}
            </p>
          </div>
        ))}
      </div>
    </DataView>
  );
}

function RecipeRow({
  recipe,
  onChanged,
  onUseAsBase,
}: {
  recipe: RecipeVersion;
  onChanged?: () => void;
  /** Opens the editor seeded with this version's stored spec. */
  onUseAsBase?: () => void;
}) {
  const t = useTranslations('dashboard.crawler.recipes');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [accuracyOpen, setAccuracyOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [regressionResult, setRegressionResult] =
    useState<RegressionRunResult | null>(null);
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
      setHint(errorMessage(err, t('errors.validate')));
    }
  };

  const handleRegression = async () => {
    setHint(undefined);
    try {
      setRegressionResult(await regression.submit(undefined));
    } catch (err) {
      setHint(errorMessage(err, t('errors.regression')));
    }
  };

  const handleActivate = async () => {
    setHint(undefined);
    setActivateLoading(true);
    try {
      await activateRecipe(recipe.id);
      onChanged?.();
    } catch (err) {
      setHint(errorMessage(err, t('errors.activate')));
    } finally {
      setActivateLoading(false);
    }
  };

  const validating = recipe.status === RecipeStatus.VALIDATING;
  const canActivate =
    recipe.status === RecipeStatus.DRAFT ||
    recipe.status === RecipeStatus.REJECTED;

  /** Assembled from present facts only — an absent cost is not "$0.00". */
  const meta = validation
    ? [
        validation.sampleSize != null
          ? t('meta.samples', { count: format.number(validation.sampleSize) })
          : null,
        validation.model ? t('meta.model', { model: validation.model }) : null,
        validation.costUsd != null ? `$${validation.costUsd.toFixed(2)}` : null,
        validation.validatedAt
          ? format.dateTime(new Date(validation.validatedAt), 'stamp')
          : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-slate-900">
          {t('version', { version: format.number(recipe.version) })}
          {recipe.notes && (
            <span className="ms-2 text-[12px] font-normal text-slate-500">
              {recipe.notes}
            </span>
          )}
        </p>
        <div className="flex items-center gap-1.5">
          <RecipeStatusPill status={recipe.status} />
          <GateBadge gatePassed={validation?.gatePassed} />
        </div>
      </div>

      {!!meta.length && (
        <p className="text-[11px] text-slate-500">{meta.join(' · ')}</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {validation?.perFieldAccuracy && (
          <button
            type="button"
            onClick={() => setAccuracyOpen((v) => !v)}
            aria-expanded={accuracyOpen}
            className="flex items-center gap-1 text-[12px] text-slate-600 hover:text-slate-900"
          >
            {t('accuracy.toggle')}
            <IconChevronDown
              className={`size-3.5 transition-transform ${accuracyOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSamplesOpen((v) => !v)}
          aria-expanded={samplesOpen}
          className="flex items-center gap-1 text-[12px] text-slate-600 hover:text-slate-900"
        >
          {t('samples.toggle')}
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
        <p className="rounded-xl bg-sky-50 p-2 text-[11px] leading-6 text-sky-700 ring-1 ring-sky-100">
          {t('regression.result', {
            replayed: format.number(regressionResult.replayed),
            gate: regressionResult.report.gatePassed
              ? t('regression.passed')
              : t('regression.failed'),
          })}
          {!!regressionResult.skipped.length &&
            ` · ${t('regression.skipped', {
              count: format.number(regressionResult.skipped.length),
            })}`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          variant="outline"
          size="sm"
          onClick={handleValidate}
          disabled={validating || validate.isLoading}
          className="min-h-11 gap-1.5"
        >
          <IconPlayerPlay className="size-4" />
          {validating ? t('validating') : t('validate')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRegression}
          disabled={regression.isLoading}
          className="min-h-11 gap-1.5"
        >
          <IconRotateClockwise className="size-4" />
          {regression.isLoading
            ? t('regression.running')
            : t('regression.action')}
        </Button>
        {canActivate && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleActivate}
            disabled={activateLoading}
            className="min-h-11 gap-1.5"
          >
            <IconCheck className="size-4" />
            {activateLoading ? t('activating') : t('activate')}
          </Button>
        )}
        {recipe.spec && onUseAsBase && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onUseAsBase}
            className="min-h-11 gap-1.5"
          >
            <IconPencilPlus className="size-4" />
            {t('editor.useAsBase')}
          </Button>
        )}
      </div>

      {hint && (
        <p className="text-[11px] text-red-700" role="alert">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Write a new version of this target's recipe.
 *
 * Deliberately lands as a DRAFT rather than going live: a target reached here
 * because something already runs against it, and replacing what a schedule is
 * about to execute is a second decision — the row's own Activate button, next
 * to the gate result that should inform it. Starting from an existing version
 * is the point ("Use as base"): the common edit is one rule on a recipe that
 * mostly works.
 */
function NewVersionForm({
  targetId,
  json,
  setJson,
  onClose,
  onCreated,
}: {
  targetId: number;
  json: string;
  setJson: (next: string) => void;
  onClose: () => void;
  onCreated: () => void;
}) {
  const t = useTranslations('dashboard.crawler.recipes.editor');
  const createRecipe = useCreateRecipeDraft();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [detail, setDetail] = useState<string | undefined>();
  const [issues, setIssues] = useState<RecipeSpecIssue[]>([]);

  const clearErrors = () => {
    setError(undefined);
    setDetail(undefined);
    setIssues([]);
  };

  /** Parse once, and hand back the parser's own words when it refuses. */
  const parse = (): Record<string, unknown> | null => {
    try {
      return JSON.parse(json) as Record<string, unknown>;
    } catch (parseError) {
      setError(t('errors.json'));
      // Untranslated on purpose — it comes from the JS engine and names a
      // character position, which is more use than any sentence we could write.
      setDetail((parseError as Error).message);
      setIssues([]);
      return null;
    }
  };

  const format = () => {
    clearErrors();
    const spec = parse();
    if (spec) setJson(JSON.stringify(spec, null, 2));
  };

  const save = async () => {
    clearErrors();
    const spec = parse();
    if (!spec) return;

    try {
      await createRecipe.submit({
        targetId,
        spec,
        notes: note.trim() || undefined,
      });
      onCreated();
      onClose();
    } catch (submitError) {
      const api = submitError as {
        message?: string;
        info?: { issues?: RecipeSpecIssue[] };
      };
      setError(api.message ?? t('errors.save'));
      // The schema's per-path complaints, which is the whole reason the API
      // sends them: "priceAmount.rules.0.selector is required" ends the search
      // that "spec failed validation" would have started.
      setIssues(api.info?.issues ?? []);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-slate-700">{t('title')}</p>
        <button
          type="button"
          onClick={format}
          disabled={!json.trim()}
          className="rounded-lg px-2 py-1 text-[12px] font-medium text-primary-700 hover:bg-canvas disabled:opacity-50"
        >
          {t('format')}
        </button>
      </div>

      <Input
        textarea
        rows={12}
        value={json}
        onChange={(event) => setJson(event.target.value)}
        placeholder={t('placeholder')}
        dir="ltr"
        className="font-mono text-[12px] ltr:text-left"
        disabled={createRecipe.isLoading}
      />

      <Input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t('notePlaceholder')}
        disabled={createRecipe.isLoading}
      />

      {error && (
        <div className="space-y-1 rounded-xl bg-red-50 px-3 py-2" role="alert">
          <p className="text-[12px] leading-6 text-red-700">{error}</p>
          {detail && (
            <p dir="ltr" className="font-mono text-[11px] text-red-700/80">
              {detail}
            </p>
          )}
          {issues.map((issue) => (
            <p
              key={`${issue.path}-${issue.message}`}
              dir="ltr"
              className="font-mono text-[11px] text-red-700/80"
            >
              {issue.path ? `${issue.path}: ` : ''}
              {issue.message}
            </p>
          ))}
        </div>
      )}

      <p className="text-[11px] leading-5 text-slate-500">{t('draftHint')}</p>

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onClose}
          className="min-h-11"
        >
          {t('cancel')}
        </Button>
        <Button
          size="sm"
          onClick={save}
          disabled={createRecipe.isLoading || !json.trim()}
          className="min-h-11 gap-1.5"
        >
          <IconPlus className="size-4" />
          {createRecipe.isLoading ? t('saving') : t('save')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Operator window into the M3 validation harness (E1's remaining MVP item —
 * M4/M5/M6 automation is descoped, so a human watches gate/accuracy and
 * decides when to (re)validate/activate a recipe by hand). Docs:
 * docs/engine/e1-extraction-engine.md §9.6, docs/e1-state.md.
 *
 * Also where a recipe is *written*. Until now every door into this modal could
 * only judge versions that already existed: the sole way to add one was the
 * wizard that creates a brand-new target, so correcting a live recipe meant
 * leaving the product for curl.
 */
export function RecipesModal({ target, isOpen, onClose }: RecipesModalProps) {
  const t = useTranslations('dashboard.crawler.recipes');
  const { data: recipes, error, isLoading, refresh } = useRecipes(target.id);
  const [editorOpen, setEditorOpen] = useState(false);
  const [json, setJson] = useState('');

  const openWith = (spec?: Record<string, unknown>) => {
    if (spec) setJson(JSON.stringify(spec, null, 2));
    setEditorOpen(true);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="bg-white lg:min-w-[720px]"
    >
      <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg font-bold text-slate-800">
            {t('title', { name: target.name })}
          </h2>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-5" />
          </Button>
        </div>

        {editorOpen ? (
          <NewVersionForm
            targetId={target.id}
            json={json}
            setJson={setJson}
            onClose={() => setEditorOpen(false)}
            onCreated={refresh}
          />
        ) : (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => openWith()}
              className="min-h-11 gap-1.5"
            >
              <IconPlus className="size-4" />
              {t('editor.open')}
            </Button>
          </div>
        )}

        <DataView
          data={recipes}
          error={error}
          isLoading={isLoading}
          isEmpty={(d) => !d.length}
          emptyMessage={t('empty')}
          errorTitle={t('dataError.title')}
          errorMessage={t('dataError.message')}
          retryText={t('dataError.retry')}
          onRetry={refresh}
        >
          <div className="flex flex-col gap-2">
            {recipes?.map((recipe) => (
              <RecipeRow
                key={recipe.id}
                recipe={recipe}
                onChanged={refresh}
                onUseAsBase={() => openWith(recipe.spec)}
              />
            ))}
          </div>
        </DataView>
      </div>
    </Modal>
  );
}
