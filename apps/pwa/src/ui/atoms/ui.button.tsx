import { ButtonHTMLAttributes } from "react";
import { cn } from "@/libs/style/style.util.helpers";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "white";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        {
          "bg-primary text-primary-ink hover:bg-primary-400": variant === "primary",
          "bg-slate-200 text-slate-900 hover:bg-slate-300": variant === "secondary",
          "border border-line bg-transparent text-slate-700 hover:border-slate-300 hover:bg-white": variant === "outline",
          "bg-white/20 text-slate-900 hover:bg-white/30": variant === "ghost",
          "bg-white border border-white text-slate-700 hover:bg-white/80": variant === "white",
          "px-3 py-1.5 lg:px-3.5 lg:py-1.5": size === "sm",
          "px-4 py-2 lg:px-6 lg:py-2": size === "md",
          "px-5 py-2.5 lg:px-8 lg:py-3": size === "lg",
          "opacity-50 cursor-not-allowed": props.disabled,
        },
        className
      )}
      {...props}
    />
  );
}
