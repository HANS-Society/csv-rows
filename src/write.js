// CR-2: writeCsv, sections 1 and 3 of SPEC.md.
//
// The rows are read once, into a copy, and every field is checked on the way (W2). The copy is searched for a row
// with no fields (W3), then the options are read (W4, W5), and only then is the text written, from the copy (W6 to
// W8). So what is written is what was checked, whatever the arguments do when they are read.

const BYTE_ORDER_MARK = 0xfeff;
const COMMA = 0x2c;
const QUOTE = 0x22;
const CR = 0x0d;
const LF = 0x0a;
const TAB = 0x09;
const EQUALS = 0x3d;
const PLUS = 0x2b;
const MINUS = 0x2d;
const AT = 0x40;

// W4 refuses a Map and a Date. Each stays one when its prototype is replaced, so the prototype alone cannot tell:
// these two methods read what makes a value a Map or a Date, and throw for every other value. They are taken once,
// here, and neither reads the clock.
const mapHas = Map.prototype.has;
const dateTime = Date.prototype.getTime;

/** Whether a method that takes one kind of object only takes this value. */
function takes(method, value) {
  try {
    Reflect.apply(method, value, []);
    return true;
  } catch {
    return false;
  }
}

/** W4 and W5: the guard that the options ask for, true or false. */
function guardOf(options) {
  if (options === undefined) return false;
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be a plain object');
  }
  if (takes(mapHas, options) || takes(dateTime, options)) throw new TypeError('options must be a plain object');
  const prototype = Object.getPrototypeOf(options);
  if (prototype !== Object.prototype && prototype !== null) throw new TypeError('options must be a plain object');

  // Only the own enumerable string keys count, so a guard that is not one of them is never read.
  const keys = Object.keys(options);
  for (let index = 0; index < keys.length; index += 1) {
    if (keys[index] !== 'guard') throw new TypeError('guard is the only option');
  }
  if (keys.length === 0) return false;
  const guard = options.guard;
  if (guard === undefined) return false;
  if (guard !== true && guard !== false) throw new TypeError('guard must be true or false');
  return guard;
}

/** W7 and W8: one field as it stands in the text. */
function written(field, guard) {
  const length = field.length;
  if (length === 0) return field;
  const first = field.charCodeAt(0);
  // W8: only the first character counts.
  const guarded = guard
    && (first === EQUALS || first === PLUS || first === MINUS || first === AT || first === TAB || first === CR);
  // W7: a byte order mark counts at the start only. A guarded field starts with the single quote, and that changes
  // nothing here, since no character of W8 is a byte order mark.
  let quoted = first === BYTE_ORDER_MARK;
  for (let index = 0; index < length && !quoted; index += 1) {
    const code = field.charCodeAt(index);
    quoted = code === COMMA || code === QUOTE || code === CR || code === LF;
  }
  if (!quoted) return guarded ? `'${field}` : field;

  // Between two quotes, with each quote of the field written twice.
  let text = guarded ? '"\'' : '"';
  let from = 0;
  for (;;) {
    const quote = field.indexOf('"', from);
    if (quote === -1) break;
    text += `${field.slice(from, quote + 1)}"`;
    from = quote + 1;
  }
  return `${text}${field.slice(from)}"`;
}

/** Rows as CSV text: writeCsv([['a', 'b'], ['c']]) is 'a,b\r\nc\r\n'. */
export function writeCsv(rows, options) {
  if (!Array.isArray(rows)) throw new TypeError('rows must be an array');

  // W2, for every row and every field before any other rule: each one is read once and kept.
  const count = rows.length;
  const table = [];
  for (let index = 0; index < count; index += 1) {
    const row = rows[index];
    if (!Array.isArray(row)) throw new TypeError('each row must be an array');
    const width = row.length;
    const fields = [];
    for (let place = 0; place < width; place += 1) {
      const field = row[place];
      if (typeof field !== 'string') throw new TypeError('each field must be a string');
      fields.push(field);
    }
    table.push(fields);
  }

  // W3: CSV cannot hold a row with no fields.
  for (let index = 0; index < table.length; index += 1) {
    if (table[index].length === 0) throw new RangeError('a row must have at least one field');
  }

  const guard = guardOf(options);

  // W6: the fields of a record joined with commas, and CR LF after every record, the last one too.
  let text = '';
  for (let index = 0; index < table.length; index += 1) {
    const fields = table[index];
    text += written(fields[0], guard);
    for (let place = 1; place < fields.length; place += 1) text += `,${written(fields[place], guard)}`;
    text += '\r\n';
  }
  return text;
}
