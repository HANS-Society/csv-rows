// CR-1: parseCsv, sections 1 and 2 of SPEC.md.
//
// The text is read once, from its first character to its last. One field is read at a time: a quoted one up to its
// closing quote, a plain one up to the next comma or line end. What stands right after the field then says how to go
// on: a comma starts the next field of the row, a line end closes the row, the end of the text closes the last row.

const LONGEST = 1_000_000;

const BYTE_ORDER_MARK = 0xfeff;
const COMMA = 0x2c;
const QUOTE = 0x22;
const CR = 0x0d;
const LF = 0x0a;

/** The rows of a CSV text: parseCsv('a,b\r\nc') is [['a', 'b'], ['c']]. */
export function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('text must be a string');
  const length = text.length;
  if (length > LONGEST) throw new RangeError('text must be at most 1,000,000 characters long');

  const rows = [];
  // C3: one byte order mark, and only as the first character.
  let at = length > 0 && text.charCodeAt(0) === BYTE_ORDER_MARK ? 1 : 0;
  // C4: the empty text has no lines.
  if (at === length) return rows;

  // The row being read: null until its first field is read.
  let row = null;
  for (;;) {
    // One field starts at `at`. Past the last character it is the empty field that follows a comma there.
    let field;
    if (at < length && text.charCodeAt(at) === QUOTE) {
      // C6, quoted: up to the next quote that is not doubled; each doubled one stands for one quote.
      field = '';
      let from = at + 1;
      for (;;) {
        const quote = text.indexOf('"', from);
        if (quote === -1) throw new SyntaxError(`the quoted field that starts at index ${at} is never closed`);
        if (quote + 1 < length && text.charCodeAt(quote + 1) === QUOTE) {
          field += text.slice(from, quote + 1);
          from = quote + 2;
        } else {
          field += text.slice(from, quote);
          at = quote + 1;
          break;
        }
      }
    } else {
      // C6, plain: up to the next comma, CR or LF, or the end of the text. It holds no quote.
      const from = at;
      while (at < length) {
        const code = text.charCodeAt(at);
        if (code === COMMA || code === LF || code === CR) break;
        if (code === QUOTE) throw new SyntaxError(`a quote inside a plain field, at index ${at}`);
        at += 1;
      }
      field = text.slice(from, at);
    }
    if (row === null) row = [field];
    else row.push(field);

    // Right after a field: the end of the text, a comma, or a line end. Nothing else may follow a closing quote.
    if (at === length) {
      rows.push(row);
      return rows;
    }
    const code = text.charCodeAt(at);
    if (code === COMMA) {
      at += 1;
      continue;
    }
    if (code === LF) {
      at += 1;
    } else if (code === CR) {
      if (at + 1 === length || text.charCodeAt(at + 1) !== LF) {
        throw new SyntaxError(`a CR that is not followed by LF, at index ${at}`);
      }
      at += 2;
    } else {
      throw new SyntaxError(`after the closing quote of a field comes neither a comma nor a line end, at index ${at}`);
    }
    rows.push(row);
    // C4: when the text ends with a line end, nothing after it counts as a line.
    if (at === length) return rows;
    row = null;
  }
}
