import { ButtonHTMLAttributes } from "react";
import { cn } from "@/libs/style/style.util.helpers";

interface RadioChooseProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
    options: { value: string; label: string }[];
    value: string;
    containerClassName?: string;
    onChange: (value: string) => void;
    error?: string;
}

export function RadioChoose({
    options,
    value,
    onChange,
    className,
    containerClassName,
    error,
    ...props
}: RadioChooseProps) {
    return (
        <div className="w-full">
            <div className={cn("flex items-center gap-2", containerClassName)}>
                {options.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        className={cn(
                            "p-3 rounded-lg border text-sm font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 flex items-center gap-2",
                            value === option.value
                                ? "border-primary bg-primary-50 text-primary-700"
                                : error
                                    ? "border-red-300 bg-red-50 text-slate-700 hover:bg-red-50"
                                    : "border-line text-slate-700 hover:bg-canvas"
                            , className
                        )}
                        {...props}
                    >
                        <svg className="size-4" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                            <circle cx="6" cy="6" r="5" className={value === option.value ? "stroke-primary" : "stroke-slate-300"} strokeWidth="1" fill="none" />
                            {value === option.value && <circle cx="6" cy="6" r="3" className="fill-primary" />}
                        </svg>
                        {option.label}
                    </button>
                ))}
            </div>
            {error && <p className="text-red-600 text-xs mt-1" role="alert">{error}</p>}
        </div>
    );
}
