'use client';

import { storefrontThemeStyle } from '@/libs/storefront/storefront.theme';
import { cn } from '@/libs/style/style.util.helpers';
import { CurrencyInput } from '@/ui/atoms/ui.currency-input';
import { Modal } from '@/ui/atoms/ui.modal';
import {
  DialogTitle,
  Popover,
  PopoverButton,
  PopoverPanel,
  Radio,
  RadioGroup,
} from '@headlessui/react';
import {
  IconAdjustmentsHorizontal,
  IconCalendarEvent,
  IconCheck,
  IconChevronDown,
  IconMapPin,
  IconReceipt2,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  CSSProperties,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  StorefrontDepartureWindow,
  StorefrontOrigin,
  StorefrontPriceBounds,
  StorefrontPriceRange,
} from './storefront.types';
import { STOREFRONT_WINDOWS, priceBands } from './storefront.util';

export interface StorefrontFilterValues {
  when: StorefrontDepartureWindow;
  origin?: number;
  price: StorefrontPriceBounds;
}

interface FilterProps {
  values: StorefrontFilterValues;
  origins: StorefrontOrigin[];
  priceRange: StorefrontPriceRange | null;
  onWhen: (when: StorefrontDepartureWindow) => void;
  onOrigin: (origin: number | undefined) => void;
  onPrice: (price: StorefrontPriceBounds) => void;
}

interface Choice {
  key: string;
  label: string;
}

const ANY = 'any';

/** Typed prices wait for a pause, so each keystroke is not a request. */
const PRICE_DEBOUNCE_MS = 400;

/**
 * The theme variables the storefront shell sets. A dialog renders in a portal
 * outside the shell, so the sheet copies them from where the bar sits.
 */
const THEME_VARS = Object.keys(storefrontThemeStyle('meadow'));

function themeVarsOf(element: HTMLElement | null): CSSProperties {
  if (!element) return {};
  const styles = getComputedStyle(element);
  return Object.fromEntries(
    THEME_VARS.map((name) => [name, styles.getPropertyValue(name)]),
  ) as CSSProperties;
}

/**
 * The choices and their labels, shared by the desktop popovers and the phone
 * sheet so the two always offer the same thing.
 */
function useFilterChoices({ values, origins, priceRange }: FilterProps) {
  const t = useTranslations('storefront.filters');
  const tb = useTranslations('tours.browse');
  const format = useFormatter();
  const locale = useLocale();

  const amount = (value: number) =>
    format.number(value, { notation: 'compact', maximumSignificantDigits: 3 });
  const priceLabel = ({ min, max }: StorefrontPriceBounds) =>
    min != null && max != null
      ? t('priceBetween', { min: amount(min), max: amount(max) })
      : max != null
        ? t('priceUpTo', { max: amount(max) })
        : min != null
          ? t('priceAtLeast', { min: amount(min) })
          : t('priceAny');

  const cityName = (city: StorefrontOrigin) =>
    locale === 'fa' ? (city.nameFa ?? city.nameEn) : city.nameEn;

  const bands = priceBands(priceRange);
  const { min, max } = values.price;
  const bandIndex = bands.findIndex((band) => band.min === min && band.max === max);

  return {
    when: {
      key: values.when,
      choices: STOREFRONT_WINDOWS.map((window) => ({
        key: window,
        label: tb(`departure.${window}`),
      })),
    },
    origin: {
      key: values.origin ? String(values.origin) : ANY,
      label: (() => {
        const city = origins.find((item) => item.cityId === values.origin);
        return city ? cityName(city) : t('originAny');
      })(),
      choices: [
        { key: ANY, label: t('originAny') },
        ...origins.map((city) => ({ key: String(city.cityId), label: cityName(city) })),
      ],
    },
    price: {
      bands,
      // A typed range that matches no band leaves every band unchecked.
      key: min == null && max == null ? ANY : bandIndex >= 0 ? String(bandIndex) : '',
      label: priceLabel(values.price),
      choices: [
        { key: ANY, label: t('priceAny') },
        ...bands.map((band, index) => ({ key: String(index), label: priceLabel(band) })),
      ],
    },
  };
}

type FilterChoices = ReturnType<typeof useFilterChoices>;

function originFromKey(key: string): number | undefined {
  return key === ANY ? undefined : Number(key);
}

/**
 * From `md`: a row of chips, each opening a short list. Picking a choice
 * applies it and closes the list; an active chip shows its value in the
 * theme's tint, so the row reads as a summary of the search.
 */
export function StorefrontFilterChips(props: FilterProps) {
  const t = useTranslations('storefront.filters');
  const choices = useFilterChoices(props);
  const { values, origins, onWhen, onOrigin, onPrice } = props;
  const priceActive = values.price.min != null || values.price.max != null;

  return (
    <div
      role="group"
      aria-label={t('aria')}
      className="hidden flex-wrap items-center gap-2 md:flex"
    >
      <FilterChip
        icon={<IconCalendarEvent size={18} aria-hidden />}
        label={t('when')}
        value={choices.when.choices.find((c) => c.key === values.when)?.label ?? ''}
        active={values.when !== 'any'}
      >
        {(close) => (
          <Choices
            label={t('when')}
            variant="list"
            choices={choices.when.choices}
            value={choices.when.key}
            onChange={(key) => {
              onWhen(key as StorefrontDepartureWindow);
              close();
            }}
          />
        )}
      </FilterChip>

      {origins.length > 1 && (
        <FilterChip
          icon={<IconMapPin size={18} aria-hidden />}
          label={t('origin')}
          value={choices.origin.label}
          active={values.origin !== undefined}
        >
          {(close) => (
            <Choices
              label={t('origin')}
              variant="list"
              choices={choices.origin.choices}
              value={choices.origin.key}
              onChange={(key) => {
                onOrigin(originFromKey(key));
                close();
              }}
            />
          )}
        </FilterChip>
      )}

      <FilterChip
        icon={<IconReceipt2 size={18} aria-hidden />}
        label={t('price')}
        value={choices.price.label}
        active={priceActive}
        wide
      >
        {(close) => (
          <div className="flex flex-col gap-3">
            <PriceFields
              {...props}
              choices={choices}
              variant="list"
              onBand={close}
            />
            <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
              <button
                type="button"
                disabled={!priceActive}
                onClick={() => onPrice({})}
                className="min-h-10 rounded-full px-3 text-sm font-bold text-slate-600 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t('clear')}
              </button>
              <button
                type="button"
                onClick={close}
                className="min-h-10 rounded-full bg-storefront-accent px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {t('done')}
              </button>
            </div>
          </div>
        )}
      </FilterChip>
    </div>
  );
}

function FilterChip({
  icon,
  label,
  value,
  active,
  wide,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  active: boolean;
  wide?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  return (
    <Popover className="relative">
      <PopoverButton
        aria-label={`${label}: ${value}`}
        className={cn(
          'group flex min-h-11 items-center gap-2 rounded-full border bg-white px-4 text-sm font-semibold text-brand-ink transition-colors duration-200 hover:bg-canvas focus:outline-none data-[focus]:ring-2 data-[focus]:ring-primary data-[open]:border-brand-ink',
          active && 'border-storefront-accent bg-storefront-tint font-bold text-storefront-accent hover:bg-storefront-tint',
          !active && 'border-line',
        )}
      >
        <span className={active ? '' : 'text-slate-500'}>{icon}</span>
        {/* An idle chip names its filter; a set one shows what it is set to. */}
        <span aria-hidden className="max-w-48 truncate">
          {active ? value : label}
        </span>
        <IconChevronDown
          size={16}
          stroke={2}
          aria-hidden
          className="transition-transform duration-200 group-data-[open]:rotate-180 motion-reduce:transition-none"
        />
      </PopoverButton>
      <PopoverPanel
        transition
        className={cn(
          'absolute start-0 top-full z-30 mt-2 origin-top rounded-2xl border border-line bg-white p-2 shadow-lift transition duration-150 ease-out focus:outline-none data-[closed]:-translate-y-1 data-[closed]:opacity-0 motion-reduce:transition-none',
          wide ? 'w-80 p-3' : 'w-64',
        )}
      >
        {({ close }) => <>{children(() => close())}</>}
      </PopoverPanel>
    </Popover>
  );
}

/**
 * A single choice, as a list in a popover or as wrapping pills in the phone
 * sheet. Built on a radio group, so arrow keys move between choices.
 */
function Choices({
  label,
  choices,
  value,
  onChange,
  variant,
}: {
  label: string;
  choices: Choice[];
  value: string;
  onChange: (key: string) => void;
  variant: 'list' | 'pills';
}) {
  return (
    <RadioGroup
      value={value}
      onChange={onChange}
      aria-label={label}
      className={variant === 'list' ? 'flex flex-col' : 'flex flex-wrap gap-2'}
    >
      {choices.map((choice) =>
        variant === 'list' ? (
          <Radio
            key={choice.key}
            value={choice.key}
            className="group flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-sm text-slate-700 transition-colors hover:bg-canvas focus:outline-none data-[focus]:bg-canvas data-[checked]:font-bold data-[checked]:text-storefront-accent"
          >
            {choice.label}
            <IconCheck
              size={18}
              stroke={2.25}
              aria-hidden
              className="invisible shrink-0 group-data-[checked]:visible"
            />
          </Radio>
        ) : (
          <Radio
            key={choice.key}
            value={choice.key}
            className="flex min-h-11 cursor-pointer items-center rounded-full border border-line bg-white px-4 text-sm text-slate-700 transition-colors focus:outline-none data-[checked]:border-storefront-accent data-[checked]:bg-storefront-accent data-[checked]:font-bold data-[checked]:text-white data-[focus]:ring-2 data-[focus]:ring-primary data-[focus]:ring-offset-2"
          >
            {choice.label}
          </Radio>
        ),
      )}
    </RadioGroup>
  );
}

/**
 * Price bands from the listing's real span, then an exact range typed as
 * grouped toman amounts. A band applies at once; typed amounts apply after a
 * pause, and two bounds typed the wrong way round are swapped.
 */
function PriceFields({
  values,
  priceRange,
  onPrice,
  choices,
  variant,
  onBand,
}: FilterProps & {
  choices: FilterChoices;
  variant: 'list' | 'pills';
  onBand?: () => void;
}) {
  const t = useTranslations('storefront.filters');
  const format = useFormatter();
  const minId = useId();
  const maxId = useId();
  const { min, max } = values.price;

  // What is typed, re-read whenever the applied range changes from outside
  // (a band, a reset) — adjusted during render, so it is never a frame late.
  const applied = `${min ?? ''}:${max ?? ''}`;
  const [draft, setDraft] = useState({ min: min ?? null, max: max ?? null, applied });
  if (draft.applied !== applied) {
    setDraft({ min: min ?? null, max: max ?? null, applied });
  }

  useEffect(() => {
    const low = draft.min ?? undefined;
    const high = draft.max ?? undefined;
    if (low === min && high === max) return;
    const timer = setTimeout(() => {
      onPrice(
        low != null && high != null && low > high
          ? { min: high, max: low }
          : { min: low, max: high },
      );
    }, PRICE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft.min, draft.max, min, max, onPrice]);

  const field = 'text-base tabular-nums md:text-sm';

  return (
    <div className="flex flex-col gap-3">
      {choices.price.bands.length > 0 && (
        <>
          <Choices
            label={t('price')}
            variant={variant}
            choices={choices.price.choices}
            value={choices.price.key}
            onChange={(key) => {
              onPrice(key === ANY ? {} : choices.price.bands[Number(key)]);
              onBand?.();
            }}
          />
          <p className="px-1 text-xs font-medium text-slate-500">{t('priceCustom')}</p>
        </>
      )}
      <div className="grid grid-cols-2 gap-2">
        <CurrencyInput
          packageId={minId}
          label={t('priceMin')}
          value={draft.min}
          onValueChange={(value) => setDraft((d) => ({ ...d, min: value }))}
          placeholder={priceRange ? format.number(priceRange.min, 'integer') : undefined}
          autoComplete="off"
          className={field}
          containerClassName="[&_label]:mb-1 [&_label]:text-xs [&_label]:text-slate-500"
        />
        <CurrencyInput
          packageId={maxId}
          label={t('priceMax')}
          value={draft.max}
          onValueChange={(value) => setDraft((d) => ({ ...d, max: value }))}
          placeholder={priceRange ? format.number(priceRange.max, 'integer') : undefined}
          autoComplete="off"
          className={field}
          containerClassName="[&_label]:mb-1 [&_label]:text-xs [&_label]:text-slate-500"
        />
      </div>
      {priceRange && priceRange.max > priceRange.min && (
        <p className="px-1 text-xs text-slate-500">
          {t('priceHint', {
            min: format.number(priceRange.min, 'integer'),
            max: format.number(priceRange.max, 'integer'),
          })}
        </p>
      )}
    </div>
  );
}

/**
 * Below `md`: one Filters button opening a bottom sheet with every filter as
 * tappable pills. Choices apply as they are made, so the footer can say how
 * many tours the current filters leave before the sheet is closed.
 */
export function StorefrontFilterSheet({
  activeCount,
  total,
  onReset,
  ...props
}: FilterProps & {
  activeCount: number;
  /** Tours matching the current filters; undefined while they load. */
  total?: number;
  onReset: () => void;
}) {
  const t = useTranslations('storefront.filters');
  const format = useFormatter();
  const choices = useFilterChoices(props);
  const { origins, onWhen, onOrigin } = props;
  const [open, setOpen] = useState(false);
  const [themeVars, setThemeVars] = useState<CSSProperties>({});
  const anchor = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => {
          setThemeVars(themeVarsOf(anchor.current));
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-brand-ink ring-1 ring-line transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
      >
        <IconAdjustmentsHorizontal size={18} aria-hidden />
        {t('toggle')}
        {activeCount > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-storefront-accent text-xs text-white">
            {format.number(activeCount, 'integer')}
          </span>
        )}
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} className="rounded-t-3xl">
        <div
          style={themeVars}
          className="flex max-h-[calc(100dvh-2rem)] flex-col"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <DialogTitle className="text-lg font-black text-brand-ink">
              {t('toggle')}
            </DialogTitle>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('close')}
              className="-me-2 flex size-11 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <IconX size={22} aria-hidden />
            </button>
          </div>

          <div className="flex flex-col gap-6 overflow-y-auto overscroll-contain px-5 py-5">
            <SheetSection title={t('when')}>
              <Choices
                label={t('when')}
                variant="pills"
                choices={choices.when.choices}
                value={choices.when.key}
                onChange={(key) => onWhen(key as StorefrontDepartureWindow)}
              />
            </SheetSection>
            {origins.length > 1 && (
              <SheetSection title={t('origin')}>
                <Choices
                  label={t('origin')}
                  variant="pills"
                  choices={choices.origin.choices}
                  value={choices.origin.key}
                  onChange={(key) => onOrigin(originFromKey(key))}
                />
              </SheetSection>
            )}
            <SheetSection title={t('price')}>
              <PriceFields {...props} choices={choices} variant="pills" />
            </SheetSection>
          </div>

          <div className="flex items-center gap-3 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onReset}
              disabled={activeCount === 0}
              className="min-h-12 rounded-full px-3 text-sm font-bold text-slate-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:no-underline"
            >
              {t('clear')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-12 flex-1 rounded-full bg-storefront-accent px-5 text-base font-bold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span aria-live="polite">
                {total === undefined ? t('toggle') : t('showResults', { count: total })}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-bold text-brand-ink">{title}</h3>
      {children}
    </section>
  );
}
