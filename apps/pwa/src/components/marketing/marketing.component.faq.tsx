'use client';

import { FaqItem } from '@/config/brand.config';
import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronDown } from '@tabler/icons-react';
import { useState } from 'react';

/**
 * Accordion FAQ shared by the two landing pages (`/` and `/for-agencies`).
 * Each page passes its own audience's questions — the copy differs, the
 * behaviour shouldn't.
 */
export function FaqSection({
  heading,
  subheading,
  items,
  className,
}: {
  heading: string;
  subheading?: string;
  items: readonly FaqItem[];
  className?: string;
}) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className={cn('bg-white py-14 sm:py-20', className)}>
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 md:px-8">
        <div className="text-center">
          <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
            {heading}
          </h2>
          {subheading && (
            <p className="mt-2 text-[13px] text-slate-500">{subheading}</p>
          )}
        </div>

        <div className="mt-10 space-y-2">
          {items.map((item, index) => {
            const isOpen = open === index;
            return (
              <div
                key={item.q}
                className={cn(
                  'rounded-2xl border transition',
                  isOpen
                    ? 'border-slate-300 bg-slate-50/60'
                    : 'border-slate-200 hover:border-slate-300',
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${index}`}
                  className="flex w-full items-start justify-between gap-4 p-4 text-start"
                >
                  <span
                    className={cn(
                      'flex-1 text-[13px] font-medium leading-relaxed',
                      isOpen ? 'text-slate-900' : 'text-slate-700',
                    )}
                  >
                    {item.q}
                  </span>
                  <IconChevronDown
                    size={16}
                    className={cn(
                      'mt-0.5 shrink-0 text-slate-400 transition-transform',
                      isOpen && 'rotate-180',
                    )}
                  />
                </button>
                <div
                  id={`faq-panel-${index}`}
                  className={cn(
                    'grid transition-all duration-300',
                    isOpen
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0',
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="px-4 pb-4 text-[12px] leading-relaxed text-slate-600">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
