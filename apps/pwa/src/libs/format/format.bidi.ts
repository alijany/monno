/**
 * Wraps staff-typed text (a name that may be a phone number, a Latin source
 * label) in a Unicode isolate, so it keeps its own direction inside a sentence
 * of the other script instead of reordering its neighbours. Text with no
 * letters at all — a phone number standing in for a name — has no direction
 * of its own to find, so it is isolated left-to-right explicitly.
 */
const FIRST_STRONG_ISOLATE = '\u2068';
const LEFT_TO_RIGHT_ISOLATE = '\u2066';
const POP_ISOLATE = '\u2069';

export const isolate = (text: string) =>
  `${/\p{L}/u.test(text) ? FIRST_STRONG_ISOLATE : LEFT_TO_RIGHT_ISOLATE}${text}${POP_ISOLATE}`;
