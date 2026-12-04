// CR-A2: what the tests of this folder share. A writer of CSV text written from W6 to W8 of SPEC.md on its own: W8
// first, as a change to the field, then W7 on what W8 left, one character at a time. It shares no step with
// src/write.js, which decides both from the first character and copies the field in slices.

export const BOM = String.fromCharCode(0xfeff);
export const CR = String.fromCharCode(0x0d);
export const LF = String.fromCharCode(0x0a);
export const TAB = String.fromCharCode(0x09);

/** W8: the six characters that a spreadsheet takes for the start of a formula. */
export const RUN = ['=', '+', '-', '@', TAB, CR];

/** W8: the field as the guard changes it: a single quote in front when its first character is one of the six. */
export function guarded(field) {
  return field !== '' && RUN.includes(field[0]) ? `'${field}` : field;
}

/** W7 (after W8 when `guard` is true): one field as it stands in the text. */
export function fieldText(field, guard) {
  const body = guard ? guarded(field) : field;
  let quote = body !== '' && body[0] === BOM;
  let inner = '';
  for (const unit of body.split('')) {
    if (unit === ',' || unit === '"' || unit === CR || unit === LF) quote = true;
    inner += unit === '"' ? '""' : unit;
  }
  return quote ? `"${inner}"` : body;
}

/** W6: the text of rows that W1 to W5 accept. */
export function expectedText(rows, guard = false) {
  let text = '';
  for (const row of rows) text += `${row.map((field) => fieldText(field, guard)).join(',')}${CR}${LF}`;
  return text;
}

/** What `call` gives: its answer, or the name of the kind of error it throws. */
export function outcome(call) {
  try {
    return call();
  } catch (error) {
    return error instanceof Error ? error.constructor.name : 'not an Error';
  }
}

/** Every text of 0 to `longest` characters over `alphabet`, each given to `visit` once. */
export function everyText(alphabet, longest, visit, text = '') {
  visit(text);
  if (text.length < longest) for (const c of alphabet) everyText(alphabet, longest, visit, text + c);
}

/** A fixed run of pseudo-random numbers: `next(n)` is a whole number from 0 to n - 1, the same on every machine. */
export function run(seed) {
  let state = seed >>> 0;
  return (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  };
}
