import { cn } from "@/libs/style/style.util.helpers";
import { Menu, MenuButton, MenuItem, MenuItems, Transition } from "@headlessui/react";
import { IconArrowDown } from "@tabler/icons-react";
import { Fragment, ReactNode } from "react";

export interface DropdownItem<T> {
    label: string;
    value: T | null;
    disabled?: boolean;
}

interface DropdownProps<T> {
    items: DropdownItem<T>[];
    value?: T | null;
    getKey?: (item: T | null, index: number) => string | number;
    onChange: (value: T | null) => void | Promise<void>;
    placeholder?: string;
    variant?: "primary" | "secondary" | "outline";
    size?: "sm" | "md" | "lg";
    disabled?: boolean;
    className?: string;
    buttonClassName?: string;
    itemsClassName?: string;
    error?: string;
    /** Accessible name for the trigger, when its visible content is not enough. */
    buttonLabel?: string;
    renderButton?: (buttonLabel: string, isDisabled: boolean) => ReactNode;
}

export function Dropdown<T>({
    items,
    value,
    onChange,
    getKey,
    placeholder = "Select an option",
    variant = "primary",
    size = "md",
    disabled = false,
    className,
    buttonClassName,
    itemsClassName,
    error,
    buttonLabel,
    renderButton,
}: DropdownProps<T>) {
    // Find the currently selected item's label
    const selectedItem = items.find((item) => item.value === value);
    const selectedLabel = selectedItem ? selectedItem.label : placeholder;

    return (
        <div className="w-full">
            <Menu as="div" className={cn("relative inline-block text-left w-full", className)}>
                <div>
                    {renderButton ? (
                        <MenuButton
                            className={cn(
                                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                                buttonClassName
                            )}
                            disabled={disabled}
                            aria-label={buttonLabel}
                        >
                            {renderButton(selectedLabel, disabled)}
                        </MenuButton>
                    ) : (
                        <MenuButton
                            className={cn(
                                "inline-flex w-full text-slate-700 items-center justify-between rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                                {
                                    "bg-primary text-primary-ink hover:bg-primary-400": variant === "primary",
                                    "bg-slate-100 text-slate-800 hover:bg-slate-200": variant === "secondary",
                                    "border border-line bg-transparent hover:bg-canvas": variant === "outline",
                                    "border border-red-300 bg-red-50": error,
                                    "px-3 py-1.5 lg:px-3.5 lg:py-1.5": size === "sm",
                                    "px-4 py-2 lg:px-6 lg:py-2": size === "md",
                                    "px-5 py-2.5 lg:px-8 lg:py-3": size === "lg",
                                    "opacity-50 cursor-not-allowed": disabled,
                                },
                                buttonClassName
                            )}
                            disabled={disabled}
                        >
                            {selectedLabel}
                            <IconArrowDown className="ms-2 -me-1 h-5 w-5" aria-hidden="true" />
                        </MenuButton>
                    )}
                </div>
                <Transition
                    as={Fragment}
                    enter="transition ease-out duration-100"
                    enterFrom="transform opacity-0 scale-95"
                    enterTo="transform opacity-100 scale-100"
                    leave="transition ease-in duration-75"
                    leaveFrom="transform opacity-100 scale-100"
                    leaveTo="transform opacity-0 scale-95"
                >
                    <MenuItems
                        className={cn(
                            "absolute end-0 z-10 mt-2 w-full origin-top rounded-xl border border-line bg-white shadow-lift focus:outline-none",
                            itemsClassName
                        )}
                    >
                        <div className="py-1">
                            {items.map((item, index) => (
                                <MenuItem key={getKey?.(item.value, index) ?? item.label} >
                                    {({ focus }) => (
                                        <button
                                            type="button"
                                            className={cn(
                                                focus ? "bg-canvas text-slate-900" : "text-slate-700",
                                                item.disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
                                                "block w-full px-4 py-2 text-start text-sm"
                                            )}
                                            onClick={() => onChange(item.value)}
                                            disabled={item.disabled}
                                        >
                                            {item.label}
                                        </button>
                                    )}
                                </MenuItem>
                            ))}
                        </div>
                    </MenuItems>
                </Transition>
            </Menu>
            {error && <p className="text-red-600 text-xs mt-1" role="alert">{error}</p>}
        </div>
    );
}
