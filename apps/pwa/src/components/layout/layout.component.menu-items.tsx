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
 * B2B pitch (docs/engine/e7-public-site.md §1).
 *
 * `label` is a message key rather than text: the route table is structure, the
 * wording is content, and they now live in different files.
 */
const items = [
  { href: '/', label: 'searchTours' },
  { href: '/about', label: 'about' },
  { href: '/for-agencies', label: 'forAgencies' },
] as const;

const underline =
  "relative w-fit block after:block after:content-[''] after:absolute after:h-[3px] after:bg-primary after:-translate-x-1/2 after:translate-y-1 after:left-1/2 after:w-5 after:scale-x-0 after:hover:scale-x-100 after:transition after:duration-300 after:origin-center";

export function MenuItems({ className, itemClassName, onClose }: MenuItemsProps) {
  const t = useTranslations('nav');

  return (
    <nav className={cn(className, 'text-sm')}>
      {items.map((item) => (
        <Link
          key={item.href}
          onClick={onClose}
          href={item.href}
          className={itemClassName ?? underline}
        >
          {t(item.label)}
        </Link>
      ))}
    </nav>
  );
}
