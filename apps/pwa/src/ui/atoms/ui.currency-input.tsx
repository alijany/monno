"use client";

import { useFormatter } from 'next-intl';
import React, { useState } from "react";
import { Input } from "./ui.input";

type CurrencyInputProps = Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value'> & {
  /** The amount itself, in whole units of the currency. */
  value?: number | null;
  onValueChange?: (value: number | null) => void; // expose numeric value
};

/**
 * Persian and Arabic-Indic digits map onto the same values as ASCII ones.
 *
 * This matters more than it looks: an Iranian agency types prices on a Persian
 * keyboard, and a parser that only knows `0-9` silently swallows every keypress
 * — the field just stays empty while they type.
 */
const DIGITS: Record<string, string> = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [
    [String.fromCharCode(0x06f0 + i), String(i)], // ۰-۹
    [String.fromCharCode(0x0660 + i), String(i)], // ٠-٩
  ]).flat(),
);

function digitsOf(value: string): string {
  return value
    .split('')
    .map((char) => DIGITS[char] ?? char)
    .filter((char) => char >= '0' && char <= '9')
    .join('');
}

/**
 * A money field that reads back what was typed.
 *
 * Eight-digit Toman amounts are the norm here, and an unbroken run of digits is
 * exactly what a human cannot proofread: `21000000` and `210000000` look alike,
 * and the difference is a 10× price shown to travellers. Grouping the amount as
 * it is typed — in the reader's own digits, so it matches how the same number
 * is rendered everywhere else — is what makes the mistake visible.
 */
export const CurrencyInput: React.FC<CurrencyInputProps> = ({ value = null, onValueChange, ...props }) => {
  const format = useFormatter();

  const formatNumber = (amount: number | null) =>
    amount == null || Number.isNaN(amount) ? '' : format.number(amount, 'integer');

  // The text shown, plus the value it was derived from. Adjusting during render
  // rather than in an effect is what keeps a parent reset (opening the form on
  // a different tour) from being one frame behind what the field shows.
  const [state, setState] = useState({ display: formatNumber(value), from: value });
  if (value !== state.from) {
    setState({ display: formatNumber(value), from: value });
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = digitsOf(e.target.value);
    const parsed = digits ? Number(digits) : null;
    const next = parsed != null && Number.isFinite(parsed) ? parsed : null;

    setState({ display: formatNumber(next), from: next });
    onValueChange?.(next);
  };

  return (
    <Input
      {...(props as Record<string, unknown>)}
      // `text`, not `number`: a grouped amount is not a valid number-input
      // value, and the spinner is meaningless on a price anyway. The numeric
      // keypad still comes up on a phone.
      type="text"
      inputMode="numeric"
      value={state.display}
      onChange={handleChange}
    />
  );
};

export default CurrencyInput;
