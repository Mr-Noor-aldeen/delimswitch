# Change the delimiter

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Copy cells out of a spreadsheet and you get tabs. Export from a European system and you get semicolons. Dump from a database and you get pipes. Then something downstream wants commas, and the quoting has to survive the trip.

https://mr-noor-aldeen.github.io/delimswitch/

## What it does

- Detects the input delimiter: it counts commas, semicolons, tabs and pipes outside quotes on the first few lines and prefers the one that appears on every line.
- Or you set it by hand, when detection guesses wrong.
- Writes the output as comma, semicolon, tab or pipe.
- Quotes a value that contains the output delimiter, a quote or a newline, and doubles the quotes inside it.
- Reports how many rows did not have every column, which is the usual sign that the wrong delimiter was read.
- Drops a byte order mark, and blank lines rather than turning them into empty rows.

## What it does not do

It does not repair a file whose quoting is already broken, and it does not guess a delimiter from a single line of data with no consistent width. Both are visible in the preview before you download.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-one checks: detection for tabs, pipes, semicolons and commas, a comma inside a quoted value not winning, conversion in both directions, forcing the input delimiter, quoting the new delimiter, doubling quotes, the column count, the ragged-row count, a clean file, empty input, a byte order mark, a quoted newline, the name-to-character map, the labels, and blank lines dropped.
