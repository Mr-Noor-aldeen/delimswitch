/* Run with: node test.js */
const assert = require('assert');
const D = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

test('detects a tab separated paste from a spreadsheet', () => {
  assert.strictEqual(D.detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
});

test('detects a pipe separated file', () => {
  assert.strictEqual(D.detectDelimiter('a|b|c\n1|2|3'), '|');
});

test('detects a semicolon file', () => {
  assert.strictEqual(D.detectDelimiter('a;b;c\n1;2;3'), ';');
});

test('detects commas when they are the delimiter', () => {
  assert.strictEqual(D.detectDelimiter('a,b,c\n1,2,3'), ',');
});

test('a comma inside a quoted value does not win over the real delimiter', () => {
  assert.strictEqual(D.detectDelimiter('a\tb\n"x, y"\t2'), '\t');
});

test('converts tabs to commas', () => {
  const out = D.convert('a\tb\n1\t2', { to: ',' });
  assert.strictEqual(out.csv, 'a,b\n1,2');
  assert.strictEqual(out.from, '\t');
});

test('converts commas to semicolons', () => {
  const out = D.convert('a,b\n1,2', { to: ';' });
  assert.strictEqual(out.csv, 'a;b\n1;2');
});

test('the input delimiter can be forced', () => {
  const out = D.convert('a|b\n1|2', { from: 'pipe', to: ',' });
  assert.strictEqual(out.csv, 'a,b\n1,2');
});

test('a value that contains the new delimiter gets quoted', () => {
  const out = D.convert('a\tb\n"x,y"\t2', { to: ',' });
  assert.strictEqual(out.csv.split('\n')[1], '"x,y",2');
});

test('a quote inside a value is doubled', () => {
  const out = D.convert('a,b\n"said ""hi""",2', { to: '\t' });
  assert.strictEqual(out.csv.split('\n')[1], '"said ""hi"""\t2');
});

test('counts the columns', () => {
  const out = D.convert('a\tb\tc\n1\t2\t3', { to: ',' });
  assert.strictEqual(out.columns, 3);
});

test('counts the rows that do not have every column', () => {
  const out = D.convert('a\tb\tc\n1\t2\n4\t5\t6', { to: ',' });
  assert.strictEqual(out.ragged, 1);
});

test('a clean file has no ragged rows', () => {
  const out = D.convert('a,b\n1,2', { to: '\t' });
  assert.strictEqual(out.ragged, 0);
});

test('empty input is reported', () => {
  const out = D.convert('   ', { to: ',' });
  assert.ok(out.error);
});

test('a byte order mark is dropped', () => {
  const out = D.convert('\uFEFFa,b\n1,2', { to: '\t' });
  assert.strictEqual(out.rows[0][0], 'a');
});

test('a quoted newline stays inside the cell', () => {
  const out = D.convert('a,b\n"line one\nline two",2', { to: '\t' });
  assert.strictEqual(out.rows[1][0], 'line one\nline two');
});

test('delimiter names map to characters', () => {
  assert.strictEqual(D.charFor('tab'), '\t');
  assert.strictEqual(D.charFor('pipe'), '|');
  assert.strictEqual(D.charFor(';'), ';');
});

test('delimiters have readable labels for the page', () => {
  assert.strictEqual(D.labelFor('\t'), 'tab');
  assert.strictEqual(D.labelFor(','), 'comma');
});

test('blank lines are dropped rather than becoming empty rows', () => {
  const out = D.convert('a,b\n\n1,2\n', { to: '\t' });
  assert.strictEqual(out.rows.length, 2);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = D.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = D.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
