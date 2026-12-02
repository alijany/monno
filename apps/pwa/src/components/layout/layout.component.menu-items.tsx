import { Link } from "@/i18n/i18n.navigation";
import { cn } from "@/libs/style/style.util.helpers";
import { useTranslations } from "next-intl";

interface MenuItemsProps {
  className?: string;
  itemClassName?: string;
  onClose?: () => void;
}

/**
 * Public navigation — the traveler task, its explanation, and the separate
 * agency and partner pitches (docs/engine/e7-public-site.md §1).
 *
 * `label` is a message key rather than text: the route table is structure, the
 * wording is content, and they now live in different files.
 */
const items = [
  { href: '/', label: 'searchTours' },
  { href: '/about', label: 'about' },
  { href: '/for-agencies', label: 'forAgencies' },
  { href: '/for-partners', label: 'forPartners' },
] as const;

const navItem =
  'block rounded-lg px-3 py-2 text-[13px] font-medium text-slate-600 transition-colors duration-200 hover:bg-white hover:text-brand-ink';

export function MenuItems({ className, itemClassName, onClose }: MenuItemsProps) {
  const t = useTranslations('nav');

  return (
    <nav className={cn(className, 'text-sm')}>
      {items.map((item) => (
        <Link
          key={item.href}
          onClick={onClose}
          href={item.href}
          className={itemClassName ?? navItem}
        >
          {t(item.label)}
        </Link>
      ))}
    </nav>
  );
}
