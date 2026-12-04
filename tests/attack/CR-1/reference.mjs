// CR-A1: what the tests of this folder share. A reader of CSV text written from sections 1 and 2 of SPEC.md on its
// own: one character at a time, one state at a time. It shares no step with src/parse.js, which reads a field at a
// time with indexOf and slice.

export const BOM = String.fromCharCode(0xfeff);
export const CR = String.fromCharCode(0x0d);
export const LF = String.fromCharCode(0x0a);

/**
 * The rows of `text` by C3 to C6, or the string 'SyntaxError' when C7 calls the text malformed. `state` says where
 * the reader stands:
 *   line    at the start of a line, with nothing of it read yet
 *   field   at the start of a field that follows a comma
 *   plain   inside a plain field
 *   quoted  inside a quoted field
 *   quote   right after a quote inside a quoted field: it closed the field, or it is the first of a doubled one
 *   cr      right after a CR that stands outside a quoted field
 */
export function expected(text) {
  const rows = [];
  let row = [];
  let field = '';
  let state = 'line';
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    rows.push(row);
    row = [];
  };
  for (let i = text.startsWith(BOM) ? 1 : 0; i < text.length; i += 1) {
    const c = text[i];
    if (state === 'quoted') {
      if (c === '"') state = 'quote';
      else field += c;
    } else if (state === 'cr') {
      if (c !== LF) return 'SyntaxError';
      endRow();
      state = 'line';
    } else if (c === '"') {
      if (state === 'plain') return 'SyntaxError';
      if (state === 'quote') field += c;
      state = 'quoted';
    } else if (c === ',') {
      endField();
      state = 'field';
    } else if (c === LF) {
      endField();
      endRow();
      state = 'line';
    } else if (c === CR) {
      endField();
      state = 'cr';
    } else if (state === 'quote') {
      return 'SyntaxError';
    } else {
      field += c;
      state = 'plain';
    }
  }
  if (state === 'quoted' || state === 'cr') return 'SyntaxError';
  if (state !== 'line') {
    endField();
    endRow();
  }
  return rows;
}

/** What `read` makes of `text`: its answer, or the name of the kind of error it throws. */
export function outcome(read, text) {
  try {
    return read(text);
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
