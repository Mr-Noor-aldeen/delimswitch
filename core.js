/* Changing the delimiter: tabs and pipes and semicolons into commas, and back. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DELIMSWITCH = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CANDIDATES = [
    { id: 'comma', char: ',', label: 'comma' },
    { id: 'semicolon', char: ';', label: 'semicolon' },
    { id: 'tab', char: '\t', label: 'tab' },
    { id: 'pipe', char: '|', label: 'pipe' }
  ];

  function charFor(id) {
    for (var i = 0; i < CANDIDATES.length; i++) {
      if (CANDIDATES[i].id === id || CANDIDATES[i].char === id) return CANDIDATES[i].char;
    }
    return id === 'auto' ? null : String(id);
  }

  function labelFor(char) {
    for (var i = 0; i < CANDIDATES.length; i++) {
      if (CANDIDATES[i].char === char) return CANDIDATES[i].label;
    }
    return JSON.stringify(char);
  }

  // Counts the candidate characters outside quotes on the first few lines, and picks the one that appears on every line.
  function detectDelimiter(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var lines = source.split(/\r?\n/).filter(function (line) { return line.trim() !== ''; }).slice(0, 5);
    if (!lines.length) return ',';
    var best = ',';
    var bestScore = -1;
    CANDIDATES.forEach(function (candidate) {
      var counts = lines.map(function (line) { return countOutsideQuotes(line, candidate.char); });
      var present = counts.filter(function (count) { return count > 0; }).length;
      var total = counts.reduce(function (sum, count) { return sum + count; }, 0);
      // A delimiter that appears on every line beats one that appears often on one line.
      var score = present * 1000 + total;
      if (score > bestScore) { bestScore = score; best = candidate.char; }
    });
    return best;
  }

  function countOutsideQuotes(line, char) {
    var count = 0;
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { i++; continue; }
        inQuotes = !inQuotes;
        continue;
      }
      if (!inQuotes && ch === char) count++;
    }
    return count;
  }

  function parse(text, delimiter) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== '');
    });
  }

  function write(rows, delimiter) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var value = cell == null ? '' : String(cell);
        var needs = value.indexOf('"') > -1 || value.indexOf('\n') > -1 || value.indexOf('\r') > -1 || value.indexOf(delimiter) > -1;
        return needs ? '"' + value.replace(/"/g, '""') + '"' : value;
      }).join(delimiter);
    }).join('\n');
  }

  function convert(text, options) {
    options = options || {};
    var from = options.from && options.from !== 'auto' ? charFor(options.from) : detectDelimiter(text);
    var to = charFor(options.to === undefined ? ',' : options.to);
    var rows = parse(text, from);
    if (!rows.length) {
      return { csv: '', rows: [], columns: 0, from: from, to: to, error: 'Nothing to read yet.' };
    }
    var width = rows.reduce(function (max, row) { return Math.max(max, row.length); }, 0);
    var ragged = rows.filter(function (row) { return row.length !== width; }).length;
    return {
      csv: write(rows, to),
      rows: rows,
      columns: width,
      from: from,
      to: to,
      ragged: ragged,
      error: null
    };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    CANDIDATES: CANDIDATES,
    charFor: charFor,
    labelFor: labelFor,
    detectDelimiter: detectDelimiter,
    parse: parse,
    write: write,
    convert: convert,
    decodeBytes: decodeBytes
  };
});
