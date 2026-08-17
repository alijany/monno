import { cn } from "@/libs/style/style.util.helpers";
import { useTranslations } from "next-intl";
import { HTMLAttributes } from "react";
import { Button } from "../../atoms/ui.button";
import { Card, CardContent } from "../../atoms/ui.card";
import { IconMoodSad } from "@tabler/icons-react";

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  message?: string;
  variant?: "card" | "inline";
  showBackButton?: boolean;
  icon?: React.ReactNode;
  onAction?: () => void;
  actionText?: string;
}

export function EmptyState({
  children,
  message,
  className,
  variant = "card",
  showBackButton = false,
  icon,
  onAction,
  actionText,
  ...props
}: EmptyStateProps) {
  const t = useTranslations('common.dataView');

  const defaultIcon = (
    <span className="flex size-11 items-center justify-center rounded-xl bg-slate-50 text-slate-400 ring-1 ring-slate-200">
      <IconMoodSad size={22} />
    </span>
  );

  const content = (
    <div className="flex flex-col items-center justify-center text-center">
      {icon || defaultIcon}
      <p className="mb-4 mt-3 text-[13px] leading-relaxed text-slate-500">{message ?? t('empty')}</p>

      <div className="flex gap-2">
        {showBackButton && (
          <Button variant="outline" onClick={() => { }}>
            {t('back')}
          </Button>
        )}

        {onAction && actionText && (
          <Button onClick={onAction}>
            {actionText}
          </Button>
        )}
      </div>

      {children}
    </div>
  );

  if (variant === "inline") {
    return (
      <div
        className={cn("flex items-center justify-center py-8", className)}
        {...props}
      >
        {content}
      </div>
    );
  }

  return (
    <Card className={cn("border border-line bg-white", className)} {...props}>
      <CardContent className="flex min-h-[200px] flex-col items-center justify-center p-6">
        {content}
      </CardContent>
    </Card>
  );
}
