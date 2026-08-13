import { cn } from "@/libs/style/style.util.helpers";
import { IconAlertTriangle } from "@tabler/icons-react";
import { HTMLAttributes } from "react";
import { Button } from "../../atoms/ui.button";
import { Card, CardContent } from "../../atoms/ui.card";

interface ErrorProps extends HTMLAttributes<HTMLDivElement> {
    children?: React.ReactNode;
    title?: string;
    message?: string;
    variant?: "card" | "inline";
    showBackButton?: boolean;
    onRetry?: () => void;
    retryText?: string;
}

export function Error({
    children,
    title = "اوه نه!",
    message = "مشکلی پیش آمد. لطفا دوباره تلاش کنید.",
    className,
    variant = "card",
    showBackButton = false,
    onRetry,
    retryText = "تلاش مجدد",
    ...props
}: ErrorProps) {
    // const router = useRouter();

    const content = (
        <div className="flex flex-col items-center justify-center space-y-4 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <IconAlertTriangle size={22} />
            </span>

            <div className="space-y-2">
                <h3 className="text-lg font-bold text-brand-ink">
                    {title}
                </h3>
                <p className="text-[13px] leading-relaxed text-slate-500">{message}</p>
            </div>

            <div className="flex gap-2">
                {showBackButton && (
                    <Button variant="outline" onClick={() => { }}>
                        بازگشت
                    </Button>
                )}

                {onRetry && (
                    <Button size="sm" onClick={onRetry}>
                        {retryText}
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
            <CardContent className="flex min-h-[200px] items-center justify-center p-6">
                {content}
            </CardContent>
        </Card>
    );
}
