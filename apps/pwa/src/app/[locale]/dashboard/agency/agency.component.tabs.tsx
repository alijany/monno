'use client';

import { useProductCapabilities } from '@/components/product-capabilities/product-capabilities.api';

import { Link, usePathname } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconBrandInstagram,
  IconBuildingStore,
  IconUsers,
  IconWorldWww,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The agency's setup surfaces as one destination (E4-11), plus its team.
 *
 * Identity, the Instagram connection and the website channel used to be three
 * sidebar entries, sitting at the same level as the screens an agency works in
 * every day — and with the website one separated from its two siblings by
 * «تورهای من» and «تقویم انتشار». They answer one question between them: who is
 * my agency, and what is it connected to.
 *
 * **Nested routes, not tab state.** The Instagram OAuth callback comes back to a
 * URL and has to be able to land on its own tab, and the home checklist links
 * straight to a step. Each tab also keeps its own form and its own endpoint, so
 * §2.4's rule survives untouched: the danger was ever *one* form whose save
 * carried both an identity edit and a change of crawl consent, and three routes
 * with three submits cannot do that.
 */
const TABS = [
  {
    href: '/dashboard/agency',
    labelKey: 'profile',
    icon: IconBuildingStore,
  },
  {
    href: '/dashboard/agency/instagram',
    labelKey: 'instagram',
    icon: IconBrandInstagram,
  },
  {
    href: '/dashboard/agency/website',
    labelKey: 'website',
    icon: IconWorldWww,
  },
  {
    href: '/dashboard/agency/members',
    labelKey: 'members',
    icon: IconUsers,
  },
] as const;

/** Width of the fade at a scrollable edge, in px. */
const FADE = 28;

export function AgencyTabs() {
  const pathname = usePathname();
  const { instagramAvailable } = useProductCapabilities();
  const t = useTranslations('dashboard.agencyTabs');
  const scrollerRef = useRef<HTMLElement>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });

  /**
   * Which physical edge still has tabs behind it.
   *
   * Read from the first and last tab's own rects rather than from `scrollLeft`:
   * the strip is RTL under `fa`, where Chrome reports `scrollLeft` as 0 at the
   * *right* edge and counts down negatively — the exact case where sign math
   * silently inverts the fades. Rects have no direction.
   */
  const syncOverflow = useCallback(() => {
    const el = scrollerRef.current;
    const tabs = el?.children;

    if (!el || !tabs?.length) return;

    const box = el.getBoundingClientRect();
    const edges = [tabs[0], tabs[tabs.length - 1]].map((tab) =>
      tab.getBoundingClientRect(),
    );

    setOverflow({
      left: Math.min(...edges.map((r) => r.left)) < box.left - 1,
      right: Math.max(...edges.map((r) => r.right)) > box.right + 1,
    });
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;

    if (!el) return;

    syncOverflow();
    el.addEventListener('scroll', syncOverflow, { passive: true });

    // The tabs also change width without the strip resizing — a late webfont,
    // or a locale switch — so observe the tabs themselves, not just the box.
    const observer = new ResizeObserver(syncOverflow);
    [el, ...el.children].forEach((node) => observer.observe(node));

    return () => {
      el.removeEventListener('scroll', syncOverflow);
      observer.disconnect();
    };
  }, [syncOverflow, instagramAvailable]);

  /**
   * A tab you cannot see cannot tell you where you are. Landing on `/members`
   * from the home checklist, or from Instagram's OAuth redirect, otherwise
   * leaves the strip parked at the start with the active tab off-screen.
   */
  useEffect(() => {
    const el = scrollerRef.current;
    const active = el?.querySelector('[aria-current="page"]');

    if (!el || !active) return;

    const box = el.getBoundingClientRect();
    const rect = active.getBoundingClientRect();

    // Only when it is actually clipped, or sitting under a fade. Instant, not
    // smooth: this corrects the resting position, it is not an animation.
    if (rect.left < box.left + FADE || rect.right > box.right - FADE) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }, [pathname]);

  // Fades the tabs themselves instead of painting a gradient over them, so the
  // affordance survives whatever surface the strip is placed on.
  const mask = `linear-gradient(to right, transparent, #000 ${
    overflow.left ? `${FADE}px` : '0px'
  }, #000 calc(100% - ${overflow.right ? `${FADE}px` : '0px'}), transparent)`;

  return (
    <div className="border-b border-slate-200">
      {/* Scrolls rather than wraps: four tabs no longer fit at 390px, and a
          wrapped tab strip reads as two rows of unrelated links. */}
      <nav
        ref={scrollerRef}
        aria-label={t('aria')}
        className="no-scrollbar -mb-px flex gap-1 overflow-x-auto overscroll-x-contain"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
      >
        {TABS.filter(tab => instagramAvailable || tab.labelKey !== 'instagram').map(({ href, labelKey, icon: Icon }) => {
          // Exact match: `/dashboard/agency` is a prefix of the other two, so
          // `startsWith` would light up all three on every child route.
          const isActive = pathname === href;

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                isActive
                  ? 'border-primary text-primary-700'
                  : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-700',
              )}
            >
              {/* Arbitrary value, not `size-4.5`: 4.5 is not on Tailwind's
                  spacing scale, so that class emitted nothing and every icon
                  fell back to Tabler's 24px default. */}
              <Icon className="size-[1.125rem] shrink-0" />
              {t(labelKey)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
