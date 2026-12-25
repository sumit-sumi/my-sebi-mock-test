/**
 * Shared Question & Explanation Renderer
 * - Automatically converts pipe-separated table rows (Col 1 | Col 2)
 *   into crisp dark-navy-header HTML tables matching SEBI PDFs.
 * - Handles Markdown separator lines (| --- | --- |) gracefully.
 * - Adds comfortable vertical spacing between regular text lines.
 */
window.QuestionText = function QuestionText({ text, className = '' }) {
  if (!text) return null;

  const rawLines = String(text).replace(/\r\n/g, '\n').split('\n');

  function isSeparatorLine(line) {
    return /^\|?\s*[-:]{2,}\s*(?:\|\s*[-:]{2,}\s*)+\|?$/.test(line.trim());
  }

  function isTableRow(line) {
    const t = line.trim();
    if (!t || !t.includes('|')) return false;
    const cells = t
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
    return cells.length >= 2 && cells.some((c) => c.length > 0);
  }

  function splitCells(line) {
    return line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
  }

  // Group contiguous lines into text blocks and table blocks
  const blocks = [];
  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i];

    if (isTableRow(line) && !isSeparatorLine(line)) {
      const tableRows = [];
      let expectedCols = splitCells(line).length;
      while (i < rawLines.length) {
        const cur = rawLines[i].trim();
        if (!cur) break;
        if (isSeparatorLine(cur)) {
          i++;
          continue;
        }
        if (isTableRow(cur)) {
          const cells = splitCells(cur);
          if (cells.length > expectedCols) expectedCols = cells.length;
          tableRows.push(cells);
          i++;
          continue;
        }
        // Continuation line for wrapped text inside the previous row
        if (
          tableRows.length >= 2 &&
          !/^(?:Q?\d+[\.\)]|\([A-Ea-e]\)|[A-Ea-e][\.\)])\s/.test(cur) &&
          cur.length < 80
        ) {
          const lastRow = tableRows[tableRows.length - 1];
          const targetCol = lastRow.length >= 2 && lastRow[lastRow.length - 1] ? lastRow.length - 1 : 0;
          lastRow[targetCol] = (lastRow[targetCol] ? lastRow[targetCol] + ' ' : '') + cur;
          i++;
          continue;
        }
        break;
      }

      if (tableRows.length >= 2) {
        // Normalize column count
        const normalized = tableRows.map((row) => {
          const copy = [...row];
          while (copy.length < expectedCols) copy.push('');
          return copy;
        });
        blocks.push({ type: 'table', header: normalized[0], rows: normalized.slice(1) });
      } else {
        blocks.push({ type: 'line', text: line });
      }
      continue;
    }

    if (line.trim()) {
      blocks.push({ type: 'line', text: line });
    } else {
      blocks.push({ type: 'spacer' });
    }
    i++;
  }

  return (
    <div className={`question-text ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'spacer') {
          return <div key={idx} className="h-2.5" />;
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="question-table-wrap">
              <table className="question-table">
                <thead>
                  <tr>
                    {block.header.map((h, hi) => (
                      <th key={hi}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => (
                        <td key={ci}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <div key={idx} className="question-line">
            {block.text}
          </div>
        );
      })}
    </div>
  );
};
