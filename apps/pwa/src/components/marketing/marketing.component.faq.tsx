'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronDown } from '@tabler/icons-react';
import { useState } from 'react';

export interface FaqItem {
  q: string;
  a: string;
}

/**
 * Shared FAQ accordion. Each page passes its own audience's questions — the
 * copy differs, the behaviour should not.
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
    <section id="faq" className={cn('bg-white py-12 sm:py-16', className)}>
      <div className="container mx-auto max-w-4xl px-4 sm:px-6 md:px-8">
        <div className="text-center">
          <h2 className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]">
            {heading}
          </h2>
          {subheading && (
            <p className="mt-2 text-[13px] text-slate-500">{subheading}</p>
          )}
        </div>

        <div className="mt-8 space-y-2">
          {items.map((item, index) => {
            const isOpen = open === index;
            return (
              <div
                key={item.q}
                className={cn(
                  'rounded-xl border transition-colors duration-200',
                  isOpen
                    ? 'border-primary-200 bg-primary-50/70'
                    : 'border-line bg-white hover:border-slate-300',
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${index}`}
                  className="flex w-full items-start justify-between gap-4 rounded-xl p-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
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
                      'grid transition-all duration-200',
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
