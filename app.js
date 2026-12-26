(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  // A tab separated paste, the shape a spreadsheet gives you when you copy cells.
  var SAMPLE = [
    'name\tcity\ttotal',
    'Ana Ruiz\tLisbon\t1240.50',
    'Ben Carter\tBerlin\t980.00',
    'Cara Diaz\t"Milan, Italy"\t500.25'
  ].join('\n');

  var state = { output: null, fileName: 'data' };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function render() {
    var text = $('input').value;
    if (!text.trim()) {
      $('summary').textContent = 'Paste the file and the result appears here.';
      $('preview').innerHTML = '';
      state.output = null;
      $('download').disabled = true;
      return;
    }

    var out = DELIMSWITCH.convert(text, { from: $('from').value, to: $('to').value });
    if (out.error) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(out.error) + '</span>';
      $('preview').innerHTML = '';
      state.output = null;
      $('download').disabled = true;
      return;
    }

    var summary = '<span class="count">' + out.rows.length + '</span> row' + (out.rows.length === 1 ? '' : 's') +
      ', <span class="count">' + out.columns + '</span> column' + (out.columns === 1 ? '' : 's') + '. ' +
      'Read as ' + escapeHtml(DELIMSWITCH.labelFor(out.from)) + ' separated, written as ' +
      escapeHtml(DELIMSWITCH.labelFor(out.to)) + ' separated.';
    if (out.ragged) {
      summary += ' <span class="warn">' + out.ragged + ' row' + (out.ragged === 1 ? '' : 's') +
        ' did not have every column: the wrong delimiter is the usual cause.</span>';
    }
    $('summary').innerHTML = summary;

    var rows = out.rows;
    var html = '';
    var limit = Math.min(rows.length, 10);
    for (var r = 0; r < limit; r++) {
      html += '<tr>' + rows[r].map(function (cell) {
        return '<td class="mono">' + escapeHtml(cell) + '</td>';
      }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit ? 'Showing the first ' + limit + ' rows. The download has all of them.' : '';

    state.output = out.csv;
    $('download').disabled = false;
  }

  $('sample').addEventListener('click', function () {
    $('input').value = SAMPLE;
    $('from').value = 'auto';
    $('to').value = ',';
    render();
  });

  $('clear').addEventListener('click', function () {
    $('input').value = '';
    render();
  });

  $('input').addEventListener('input', render);
  $('from').addEventListener('change', render);
  $('to').addEventListener('change', render);

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = DELIMSWITCH.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) {
      showEncoding(encoding);
      $('input').value = text;
      state.fileName = file.name.replace(/\.(csv|tsv|txt|psv)$/i, '');
      render();
    });
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob(['\uFEFF' + state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    var to = DELIMSWITCH.charFor($('to').value);
    var extension = to === '\t' ? '.tsv' : to === '|' ? '.psv' : '.csv';
    a.download = state.fileName + extension;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('copy').addEventListener('click', function () {
    if (!state.output) return;
    var button = this;
    navigator.clipboard.writeText(state.output).then(function () {
      button.textContent = 'Copied';
      setTimeout(function () { button.textContent = 'Copy the result'; }, 1500);
    }).catch(function () {
      button.textContent = 'Select it and copy';
    });
  });
})();
