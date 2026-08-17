"use client";

import { cn } from '@/libs/style/style.util.helpers';
import React, { forwardRef, useId } from 'react';

export type ToggleSwitchProps = {
    id?: string;
    name?: string;
    label?: string;
    labelClass?: string;
    className?: string;
    checked?: boolean; // controlled prop
    value?: boolean; // backwards compatibility
    onChange?: (checked: boolean) => void;
    disabled?: boolean;
    size?: 'sm' | 'md';
    /**
     * Where the label sits. Defaults to `start` — the label leads and the switch
     * trails, so the control lands on the edge of a settings row in either direction.
     * `start`/`end` follow the document direction; `left`/`right` pin to a physical side.
     */
    labelPosition?: 'start' | 'end' | 'left' | 'right';
    'aria-label'?: string;
    onColor?: string;
    offColor?: string;
    /** Park the knob on the leading edge when checked, mirroring the travel. */
    knobAtStartWhenChecked?: boolean;
};

// The label is always first in the DOM; the flex direction decides where it lands,
// so `start`/`end` mirror with the document while `left`/`right` stay physical.
const labelRowMap = {
    start: 'flex-row',
    end: 'flex-row-reverse',
    left: 'ltr:flex-row rtl:flex-row-reverse',
    right: 'ltr:flex-row-reverse rtl:flex-row',
} as const;

// Base translation is the LTR travel; the `rtl:` override sends the knob the other way,
// since in RTL the flex line starts at the right edge of the track.
const sizeMap = {
    sm: {
        container: 'h-5 w-9',
        dotSize: 'h-3 w-3',
        dotTranslateOn: 'translate-x-5 rtl:-translate-x-5',
        dotTranslateOff: 'translate-x-1 rtl:-translate-x-1',
    },
    md: {
        container: 'h-6 w-11',
        dotSize: 'h-4 w-4',
        dotTranslateOn: 'translate-x-6 rtl:-translate-x-6',
        dotTranslateOff: 'translate-x-1 rtl:-translate-x-1',
    },
} as const;

export const ToggleSwitch = forwardRef<HTMLButtonElement, ToggleSwitchProps>(
    (
        {
            id,
            name,
            label,
            labelClass,
            className,
            checked,
            value,
            onChange,
            disabled = false,
            onColor = 'bg-slate-600',
            offColor = 'bg-slate-300',
            size = 'md',
            labelPosition = 'start',
            'aria-label': ariaLabel,
            knobAtStartWhenChecked = false,
        },
        ref,
    ) => {
        const isChecked = checked ?? value ?? false;

        const reactId = useId();
        const switchId = id ?? `${reactId}-switch`;
        const labelId = `${reactId}-label`;

        const handleToggle = () => {
            if (disabled) return;
            const newState = !isChecked;
            if (onChange) onChange(newState);
        };

        const sizeConfig = sizeMap[size];

        // Optionally invert knob positions so that checked => leading edge instead of trailing
        const dotTranslateOn = knobAtStartWhenChecked ? sizeConfig.dotTranslateOff : sizeConfig.dotTranslateOn;
        const dotTranslateOff = knobAtStartWhenChecked ? sizeConfig.dotTranslateOn : sizeConfig.dotTranslateOff;

        return (
            <div className={cn('flex items-center gap-2', labelRowMap[labelPosition], className)}>
                {label && (
                    <span
                        id={labelId}
                        className={cn('font-medium text-slate-700 select-none', disabled && 'text-slate-400', labelClass)}
                    >
                        {label}
                    </span>
                )}

                <button
                    ref={ref}
                    id={switchId}
                    type="button"
                    name={name}
                    role="switch"
                    aria-checked={isChecked}
                    aria-label={ariaLabel}
                    aria-labelledby={!ariaLabel && label ? labelId : undefined}
                    onClick={handleToggle}
                    disabled={disabled}
                    className={cn(
                        isChecked ? onColor : offColor,
                        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
                        'relative inline-flex items-center rounded-full transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                        sizeConfig.container,
                    )}
                >
                    <span
                        className={cn(
                            isChecked ? dotTranslateOn : dotTranslateOff,
                            'inline-block transform rounded-full bg-white transition-transform',
                            sizeConfig.dotSize,
                        )}
                    />
                </button>
            </div>
        );
    },
);

ToggleSwitch.displayName = 'ToggleSwitch';
