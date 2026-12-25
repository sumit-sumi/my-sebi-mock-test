/**
 * PDF Text Extraction, OCR Fallback & Multi-Section MCQ Parser
 * Supports:
 * - Part 1: Questions (A-E options, Assertion-Reason, Statement-based, Numerical)
 * - Part 2: Answer Key
 * - Part 3: Detailed Explanations
 * - Inline Answer / Explanation format
 * - Optional AI-assisted parsing & difficult SEBI-style question generation
 */

(function () {
  /**
   * Build text segments (clusters) inside a visual row split by large horizontal gaps.
   */
  function rowPartsToColumns(parts, colGapThreshold = 18) {
    const sorted = [...parts].sort((a, b) => a.x - b.x);
    const cols = [];
    for (const p of sorted) {
      if (!p.str || !p.str.trim()) continue;
      const prev = cols[cols.length - 1];
      if (prev && p.x - prev.endX <= colGapThreshold) {
        const needsSpace =
          p.x - prev.endX > 3 && !prev.text.endsWith(' ') && !p.str.startsWith(' ');
        prev.text += (needsSpace ? ' ' : '') + p.str;
        prev.endX = Math.max(prev.endX, p.x + (p.width || 0));
      } else {
        cols.push({
          x: p.x,
          endX: p.x + (p.width || 0),
          text: p.str,
        });
      }
    }
    return cols.map((c) => ({
      ...c,
      text: c.text.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim(),
    }));
  }

  /**
   * Join visual text items into a single string (normal line mode).
   */
  function joinColumnText(parts) {
    const sorted = [...parts].sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd = null;
    for (const p of sorted) {
      if (!p.str) continue;
      if (prevEnd !== null) {
        const gap = p.x - prevEnd;
        if (gap > 3.5 && !line.endsWith(' ') && !p.str.startsWith(' ')) {
          line += ' ';
        }
      }
      line += p.str;
      prevEnd = p.x + (p.width || 0);
    }
    return line.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }

  /**
   * Detect if a visual row looks like the header of a multi-column PDF table
   * (e.g. "List I (Expenditure Item)    List II (Overhead Classification)").
   */
  function looksLikeTableHeader(cols) {
    if (!cols || cols.length < 2) return false;
    const joined = cols.map((c) => c.text).join(' | ');
    if (cols.length >= 2) {
      // Never mistake multiple MCQ options on one line "(A) ...  (B) ..." for a table header
      if (/^\(?[A-Ea-e][\.\)]\s+/.test(cols[0].text) && /^\(?[B-Eb-e][\.\)]\s+/.test(cols[1].text)) {
        return false;
      }
      // Never mistake Answer Key rows like "1. B   2. D" for a table header
      if (/^\d{1,3}[\.\)]\s*[A-E]$/i.test(cols[0].text) && /^\d{1,3}[\.\)]\s*[A-E]$/i.test(cols[1].text)) {
        return false;
      }
      // Explicit common table headers
      if (
        /\b(list\s*(?:i|1|ii|2)|column\s*(?:i|1|ii|2|a|b)|particulars|item|expenditure|classification|overhead|description|method|basis|ratio|formula|category|feature|statement\s*(?:i|1)|sr\.?\s*no|s\.?\s*no|account|head)\b/i.test(
          joined
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check whether a visual row signals the END of a table block.
   */
  function isTableTerminatorRow(plainText, cols, headerColStarts, prevY, curY) {
    const t = plainText.trim();
    if (!t) return false;
    // Explicit question prompt right below the table
    if (/^(?:choose|select|pick|identify|find|mark|determine)\s+the\s+correct\b/i.test(t)) return true;
    if (/^(?:codes?|options?|correct\s+match|correct\s+combination|correct\s+answer)\s*[:\-–—]?/i.test(t)) return true;
    // Uppercase MCQ options (A) ... or A. ...
    if (/^(?:\([A-E]\)|[A-E][\.\)\]])\s+/.test(t)) return true;
    // Section headers
    if (/^(?:part\s*(?:2|3|ii|iii|b|c)|answer\s*key|detailed\s*explanations?|explanations?|solutions?)\b/i.test(t)) {
      return true;
    }
    // Single wide paragraph line that crosses the column boundary with a noticeable gap below table
    if (cols.length === 1 && headerColStarts.length >= 2) {
      const splitX = headerColStarts[1] - 8;
      if (cols[0].x < splitX && cols[0].endX > splitX + 40 && Math.abs(prevY - curY) > 18) {
        return true;
      }
    }
    // Large vertical gap before a new top-level question number
    if (Math.abs(prevY - curY) > 28 && /^(?:Q(?:uestion)?\.?\s*)?\d{1,3}\s*[\.\)]\s+/.test(t)) {
      return true;
    }
    return false;
  }

  /**
   * Geometry-aware PDF table body parser:
   * Handles vertically-centered right-column cells (e.g., List II "(a)..." sitting
   * between line 1 and line 2 of a wrapped List I row!).
   */
  function parseTableBody(headerCols, bodyVisualRows) {
    const numCols = headerCols.length;
    const colStarts = headerCols.map((c) => c.x);

    // Split boundaries just left of each column header's start x (safe for wide left cells!)
    const boundaries = [];
    for (let c = 1; c < numCols; c++) {
      boundaries.push(colStarts[c] - 8);
    }

    function assignColIndex(x) {
      for (let b = 0; b < boundaries.length; b++) {
        if (x < boundaries[b]) return b;
      }
      return numCols - 1;
    }

    // Group visual items per column with their exact Y coordinate
    const colLines = Array.from({ length: numCols }, () => []);
    for (const vRow of bodyVisualRows) {
      const perColParts = Array.from({ length: numCols }, () => []);
      for (const p of vRow.parts) {
        if (!p.str || !p.str.trim()) continue;
        const ci = assignColIndex(p.x);
        perColParts[ci].push(p);
      }
      for (let ci = 0; ci < numCols; ci++) {
        if (perColParts[ci].length > 0) {
          const text = joinColumnText(perColParts[ci]);
          if (text) {
            colLines[ci].push({ y: vRow.y, text });
          }
        }
      }
    }

    // Build primary row anchors from column 0 (handles wrapped 2-line cells cleanly!)
    const rowStartRe = /^(?:\d{1,2}[\.\)]|\([ivxIVX]+\)|[ivxIVX]+[\.\)]|\([a-zA-Z]\)|[a-zA-Z][\.\)])\s+/;
    const leftLines = colLines[0];
    if (leftLines.length === 0) return [];

    const hasExplicitAnchors = leftLines.filter((l) => rowStartRe.test(l.text)).length >= 2;
    const rowBands = [];

    if (hasExplicitAnchors) {
      for (const l of leftLines) {
        if (rowStartRe.test(l.text) || rowBands.length === 0) {
          rowBands.push({
            yTop: l.y,
            yBottom: l.y,
            cells: Array.from({ length: numCols }, (_, ci) => (ci === 0 ? [l.text] : [])),
          });
        } else {
          const last = rowBands[rowBands.length - 1];
          last.yBottom = Math.min(last.yBottom, l.y);
          last.cells[0].push(l.text);
        }
      }
    } else {
      // Fallback: group consecutive left-column lines separated by large Y gap
      const gaps = [];
      for (let i = 1; i < leftLines.length; i++) {
        gaps.push(Math.abs(leftLines[i - 1].y - leftLines[i].y));
      }
      const medianGap = gaps.length ? [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 14;
      const newRowThreshold = Math.max(medianGap * 1.35, 16);

      for (const l of leftLines) {
        const last = rowBands[rowBands.length - 1];
        if (!last || Math.abs(last.yBottom - l.y) > newRowThreshold) {
          rowBands.push({
            yTop: l.y,
            yBottom: l.y,
            cells: Array.from({ length: numCols }, (_, ci) => (ci === 0 ? [l.text] : [])),
          });
        } else {
          last.yBottom = Math.min(last.yBottom, l.y);
          last.cells[0].push(l.text);
        }
      }
    }

    // Assign every other column's lines to their matching row band!
    for (let ci = 1; ci < numCols; ci++) {
      const otherLines = colLines[ci];
      if (otherLines.length === 0) continue;

      // Perfect 1-to-1 pairing when counts match (e.g., 4 List I rows & 4 List II "(a)-(d)" items)
      if (otherLines.length === rowBands.length) {
        for (let r = 0; r < rowBands.length; r++) {
          rowBands[r].cells[ci].push(otherLines[r].text);
        }
        continue;
      }

      // Otherwise assign each item to the row band whose vertical center is closest
      for (const item of otherLines) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let r = 0; r < rowBands.length; r++) {
          const band = rowBands[r];
          const inside = item.y <= band.yTop + 4 && item.y >= band.yBottom - 4;
          const center = (band.yTop + band.yBottom) / 2;
          const dist = inside ? 0 : Math.abs(item.y - center);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = r;
          }
        }
        rowBands[bestIdx].cells[ci].push(item.text);
      }
    }

    // Format output rows as pipe-delimited strings
    const out = [headerCols.map((c) => c.text).join(' | ')];
    for (const band of rowBands) {
      out.push(band.cells.map((parts) => parts.join(' ').trim()).join(' | '));
    }
    return out;
  }

  /**
   * Reconstruct lines (and multi-column tables with vertically-centered cells!)
   * from PDF.js textContent items using X/Y coordinates.
   */
  function itemsToLines(items) {
    const visualRows = [];
    const tolerance = 3.5;

    for (const item of items) {
      if (!item.str) continue;
      if (!item.str.trim() && item.str.length === 0) continue;
      const y = item.transform ? item.transform[5] : 0;
      const x = item.transform ? item.transform[4] : 0;

      let row = visualRows.find((r) => Math.abs(r.y - y) <= tolerance);
      if (!row) {
        row = { y, parts: [] };
        visualRows.push(row);
      }
      row.parts.push({ x, str: item.str, width: item.width || 0 });
    }

    visualRows.sort((a, b) => b.y - a.y);

    const outputLines = [];
    let i = 0;

    while (i < visualRows.length) {
      const vRow = visualRows[i];
      const cols = rowPartsToColumns(vRow.parts, 18);

      // Check if this visual row starts a table (e.g. List I | List II)
      if (looksLikeTableHeader(cols)) {
        const headerColStarts = cols.map((c) => c.x);
        const bodyRows = [];
        let prevY = vRow.y;
        let j = i + 1;

        while (j < visualRows.length) {
          const nextRow = visualRows[j];
          const nextCols = rowPartsToColumns(nextRow.parts, 18);
          const nextPlain = joinColumnText(nextRow.parts);
          if (isTableTerminatorRow(nextPlain, nextCols, headerColStarts, prevY, nextRow.y)) {
            break;
          }
          bodyRows.push(nextRow);
          prevY = nextRow.y;
          j++;
        }

        // Only commit as a table if we captured at least 1 row
        if (bodyRows.length >= 1) {
          const tableLines = parseTableBody(cols, bodyRows);
          if (tableLines.length >= 2) {
            outputLines.push(...tableLines);
            i = j;
            continue;
          }
        }
      }

      // Normal non-table line
      const plain = cols.length >= 2 ? cols.map((c) => c.text).join(' ') : joinColumnText(vRow.parts);
      if (plain) outputLines.push(plain);
      i++;
    }

    return outputLines;
  }

  /**
   * Extract text from a PDF File using PDF.js.
   * Returns { text, pages, pageCount, isLikelyScanned }
   */
  async function extractTextWithPdfJs(file, onProgress) {
    if (!window.pdfjsLib) {
      throw new Error('PDF.js failed to load. Please check your internet connection.');
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pageCount = pdf.numPages;
    const pages = [];
    let totalChars = 0;

    for (let i = 1; i <= pageCount; i++) {
      if (onProgress) onProgress({ stage: 'pdf', current: i, total: pageCount, message: `Reading page ${i} of ${pageCount}...` });
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const lines = itemsToLines(content.items || []);
      const pageText = lines.join('\n');
      totalChars += pageText.trim().length;
      pages.push(pageText);
    }

    const avgChars = pageCount > 0 ? totalChars / pageCount : 0;
    return {
      text: pages.join('\n\n'),
      pages,
      pageCount,
      isLikelyScanned: avgChars < 60,
    };
  }

  /**
   * Extract text from a scanned PDF using Tesseract.js OCR
   */
  async function extractTextWithOCR(file, onProgress) {
    if (!window.pdfjsLib) throw new Error('PDF.js failed to load.');
    if (!window.Tesseract) throw new Error('Tesseract.js OCR library failed to load.');

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pageCount = pdf.numPages;
    const pages = [];

    const worker = await window.Tesseract.createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress({
            stage: 'ocr',
            current: Math.round((m.progress || 0) * 100),
            total: 100,
            message: `OCR recognizing text... ${Math.round((m.progress || 0) * 100)}%`,
          });
        }
      },
    });

    try {
      for (let i = 1; i <= pageCount; i++) {
        if (onProgress) {
          onProgress({ stage: 'ocr', current: i, total: pageCount, message: `Running OCR on page ${i} of ${pageCount}...` });
        }
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;

        const { data } = await worker.recognize(canvas);
        pages.push((data && data.text ? data.text : '').trim());
      }
    } finally {
      await worker.terminate();
    }

    return {
      text: pages.join('\n\n'),
      pages,
      pageCount,
      isLikelyScanned: false,
      usedOcr: true,
    };
  }

  /**
   * Strip repeating running headers/footers like "Title ... Page 3" or "Page 3 of 18"
   * so questions that break across pages stay cleanly joined.
   */
  function stripRunningHeadersAndFooters(rawText) {
    const lines = rawText.replace(/\r\n/g, '\n').split('\n');
    const cleaned = [];
    for (const line of lines) {
      const t = line.trim();
      // Remove running page header/footer lines ending in "Page N" or "Page N of M"
      if (/\bPage\s+\d+(?:\s+of\s+\d+)?\s*$/i.test(t) && t.length <= 120) continue;
      // Remove bare separator markers from some PDF tools
      if (/^={2,}\s*(?:Start|End)\s+of\s+/i.test(t)) continue;
      cleaned.push(line);
    }
    return cleaned.join('\n');
  }

  /**
   * Detect section boundaries (Questions / Answer Key / Explanations).
   * SAFE against document titles containing words like "Detailed Explanations"
   * on Page 1 before questions have started!
   */
  function splitIntoSections(rawText) {
    const textNoHeaders = stripRunningHeadersAndFooters(rawText);
    const lines = textNoHeaders.split('\n');

    const answerKeyHeaderRe =
      /^(?:part\s*(?:2|3|ii|iii|b|c)\s*[:.\-–—]?\s*)?(?:quick\s+)?(?:answer\s*key|answers\s*key|correct\s*answers?|answers?\s*sheet|key\s*answers?|summary\s*of\s*answers?)\b/i;
    const combinedHeaderRe =
      /^(?:part\s*(?:2|ii|b)\s*[:.\-–—]?\s*)?(?:answer\s*key|answers?)\s*(?:&|and|with)\s*(?:detailed\s*)?(?:explanations?|solutions?)\b/i;
    const explanationHeaderRe =
      /^(?:part\s*(?:2|3|ii|iii|b|c)\s*[:.\-–—]?\s*)?(?:detailed\s*)?(?:explanations?|solutions?|rationales?|hints?\s*(?:&|and)\s*solutions?)\b/i;
    const part1HeaderRe =
      /^(?:part\s*(?:1|i|a)\s*[:.\-–—]?\s*)(?:questions?|mcqs?|multiple\s*choice)/i;

    let sawQuestionsStart = false;
    let sawFirstOption = false;
    let part2CombinedIdx = -1;
    let answerKeyIdx = -1;
    let explanationIdx = -1;

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;

      if (part1HeaderRe.test(trimmed)) {
        sawQuestionsStart = true;
        continue;
      }

      // Track once real MCQ questions & options have appeared
      if (!sawQuestionsStart && /^(?:Q(?:uestion)?\.?\s*)?1\s*[\.\)]\s+\S/.test(trimmed)) {
        sawQuestionsStart = true;
      }
      if (sawQuestionsStart && !sawFirstOption && /^(?:\([A-D]\)|[A-D][\.\)])\s+\S/.test(trimmed)) {
        sawFirstOption = true;
      }

      // NEVER treat title lines at the top of Page 1 as section breaks!
      if (!sawFirstOption || trimmed.length > 90) continue;

      // Combined "Part II: Answer Key and Explanations"
      if (part2CombinedIdx === -1 && combinedHeaderRe.test(trimmed)) {
        part2CombinedIdx = i;
        continue;
      }

      // Standalone Answer Key header (or "Quick Answer Key" inside Part II)
      if (
        answerKeyIdx === -1 &&
        answerKeyHeaderRe.test(trimmed) &&
        !/^ans(?:wer)?\s*[:.\-]\s*[a-e]\b/i.test(trimmed) &&
        !/^correct\s+answer\s*:/i.test(trimmed)
      ) {
        answerKeyIdx = i;
        continue;
      }

      // Standalone Explanations / Detailed Explanations header
      if (
        explanationIdx === -1 &&
        explanationHeaderRe.test(trimmed) &&
        !/^explanation\s*:/i.test(trimmed) &&
        !/^solution\s*:/i.test(trimmed)
      ) {
        explanationIdx = i;
        continue;
      }
    }

    let questionsText = textNoHeaders;
    let answerKeyText = '';
    let explanationsText = '';

    // Determine exact start of post-question section
    const qEndCandidates = [part2CombinedIdx, answerKeyIdx, explanationIdx].filter((n) => n !== -1);
    if (qEndCandidates.length > 0) {
      const qEnd = Math.min(...qEndCandidates);
      questionsText = lines.slice(0, qEnd).join('\n');

      const postMarkers = [];
      if (answerKeyIdx !== -1) postMarkers.push({ type: 'answers', idx: answerKeyIdx });
      if (explanationIdx !== -1) postMarkers.push({ type: 'explanations', idx: explanationIdx });
      postMarkers.sort((a, b) => a.idx - b.idx);

      if (postMarkers.length > 0) {
        for (let m = 0; m < postMarkers.length; m++) {
          const start = postMarkers[m].idx + 1;
          const end = m + 1 < postMarkers.length ? postMarkers[m + 1].idx : lines.length;
          const chunk = lines.slice(start, end).join('\n');
          if (postMarkers[m].type === 'answers') answerKeyText = chunk;
          if (postMarkers[m].type === 'explanations') explanationsText = chunk;
        }
      } else if (part2CombinedIdx !== -1) {
        // Only a combined header was found; put it in both so key + explanations are extracted
        const chunk = lines.slice(part2CombinedIdx + 1).join('\n');
        answerKeyText = chunk;
        explanationsText = chunk;
      }
    }

    return {
      questionsText,
      answerKeyText,
      explanationsText,
      detectedSections: {
        hasAnswerKeySection: answerKeyIdx !== -1 || part2CombinedIdx !== -1,
        hasExplanationSection: explanationIdx !== -1 || part2CombinedIdx !== -1,
      },
    };
  }

  /**
   * Parse Answer Key section into a map: { [questionNumber]: 'A' | 'B' | 'C' | 'D' | 'E' }
   */
  function parseAnswerKey(text) {
    const map = {};
    if (!text || !text.trim()) return map;

    // Match patterns like: "1. B", "1) (c)", "Q1: D", "1 - A", "12. Option B", "3. Answer: B"
    const regex = /(?:^|[\s,;|])(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*(?:[\.\)\-–—:]\s*|\s+)(?:(?:ans(?:wer)?|option)\s*[:.\-]?\s*)?\(?([A-Ea-e])\)?(?=\s|$|[,;|.])/gim;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const num = parseInt(match[1], 10);
      const ans = match[2].toUpperCase();
      if (num > 0 && num <= 500 && !map[num]) {
        map[num] = ans;
      }
    }
    return map;
  }

  /**
   * Parse Detailed Explanations section into a map: { [questionNumber]: { text, answer? } }
   */
  function parseExplanations(text) {
    const map = {};
    if (!text || !text.trim()) return map;

    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const startRe = /^(?:Q(?:uestion)?\.?\s*|Ans(?:wer)?\.?\s*|Explanation\s*(?:for|to)?\s*(?:Q\.?)?\s*|Solution\s*(?:for|to)?\s*(?:Q\.?)?\s*)?(\d{1,3})\s*[\.\)\-–—:]\s*(.*)$/i;

    let currentNum = null;
    let buffer = [];

    function flush() {
      if (currentNum !== null && buffer.length > 0) {
        let content = buffer.join('\n').trim();
        let ans = null;
        const ansMatch = content.match(/^(?:Correct\s+)?Ans(?:wer)?\s*[:.\-–—]?\s*\(?([A-Ea-e])\)?(?:\s*[:.\-–—]|\b)/i);
        if (ansMatch) {
          ans = ansMatch[1].toUpperCase();
        }
        // Clean trailing page numbers like "Page 12 of 20" or bare digits
        content = content.replace(/\nPage\s+\d+(?:\s+of\s+\d+)?\s*$/i, '').trim();
        if (content) {
          map[currentNum] = { text: content, answer: ans };
        }
      }
      buffer = [];
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (currentNum !== null && buffer.length > 0) buffer.push('');
        continue;
      }
      // Skip bare page headers/footers
      if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line)) continue;

      const m = line.match(startRe);
      if (m) {
        const candidateNum = parseInt(m[1], 10);
        const isExplicit = /^(?:Q|Ans|Exp|Sol)/i.test(line);
        // Strongly prefer sequential question numbers (1, 2, 3, ..., 35) so bullets inside an explanation never split it
        const isNextSequential = currentNum === null ? candidateNum === 1 : candidateNum === currentNum + 1;
        const isBareNumLine = /^\d{1,3}\.$/.test(line);

        if (
          candidateNum > 0 &&
          candidateNum <= 500 &&
          (isExplicit || isNextSequential || (isBareNumLine && candidateNum > (currentNum || 0) && candidateNum <= (currentNum || 0) + 3))
        ) {
          flush();
          currentNum = candidateNum;
          if (m[2].trim()) buffer.push(m[2].trim());
          continue;
        }
      }

      if (currentNum !== null) {
        buffer.push(line);
      }
    }
    flush();

    return map;
  }

  /**
   * Convert common inline/OCR tables into clean pipe-delimited rows
   * even when PDF.js didn't produce a large horizontal gap:
   * - "List I (Feature) List II (Comparison)" -> "List I (Feature) | List II (Comparison)"
   * - "1. Operational mechanism (a) Forwards: ..." -> "1. Operational mechanism | (a) Forwards: ..."
   * - "Contract Expiry Futures Price (₹) Change (₹) Volume" + data rows (Q28 market snapshot)
   */
  function normalizeInlineTablesInStem(stem) {
    if (!stem) return stem;
    const lines = stem.split('\n');
    const out = [];

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];

      // Already pipe-delimited
      if (line.includes(' | ')) {
        out.push(line);
        continue;
      }

      // List I (...) List II (...) header collapsed to a single space
      const listHeaderM = line.match(/^(.+?\b(?:List|Column)\s*(?:I|1|A)\b(?:\s*\([^)]*\))?)\s+((?:List|Column)\s*(?:II|2|B)\b.*)$/i);
      if (listHeaderM) {
        out.push(`${listHeaderM[1].trim()} | ${listHeaderM[2].trim()}`);
        continue;
      }

      // Match-the-following row: "1. Left text (a) Right text"
      const matchRowM = line.match(/^(\d{1,2}\.\s+.+?)\s+(\([a-e]\)\s+.+)$/);
      if (matchRowM) {
        out.push(`${matchRowM[1].trim()} | ${matchRowM[2].trim()}`);
        continue;
      }

      // Market snapshot table header like "Contract Expiry Futures Price (₹) Change (₹) Volume"
      if (/^Contract\s+Expiry\s+Futures\s+Price.*Change.*Volume$/i.test(line.trim())) {
        out.push('Contract | Expiry | Futures Price (₹) | Change (₹) | Volume');
        continue;
      }
      const snapRowM = line.trim().match(/^([A-Za-z-]+)\s+(\d+-month)\s+([\d,]+\.\d+)\s+([−+\-]?[\d,]+\.\d+)\s+([\d.]+\s*[KMB])$/i);
      if (snapRowM) {
        out.push(`${snapRowM[1]} | ${snapRowM[2]} | ${snapRowM[3]} | ${snapRowM[4]} | ${snapRowM[5]}`);
        continue;
      }

      // Continuation line of a wrapped table row (e.g. "benchmarks)" or "exchange rate" in Q33)
      if (
        out.length > 0 &&
        out[out.length - 1].includes(' | ') &&
        !/^(?:choose|select|pick|identify|codes?|options?)\b/i.test(line.trim()) &&
        !/^(?:\([A-E]\)|[A-E][\.\)])\s+/.test(line.trim()) &&
        line.trim().length > 0 &&
        line.trim().length < 70 &&
        !/^\d{1,2}\.\s/.test(line.trim())
      ) {
        out[out.length - 1] = out[out.length - 1].trimEnd() + ' ' + line.trim();
        continue;
      }

      out.push(line);
    }

    return out.join('\n').trim();
  }

  /**
   * Parse Questions block into structured MCQ objects.
   */
  function parseQuestionsBlock(text) {
    const questions = [];
    if (!text || !text.trim()) return questions;

    const lines = text.replace(/\r\n/g, '\n').split('\n');

    // Question start: "1. ...", "Q1. ...", "Q. 12 ...", "1) ..."
    const qStartRe = /^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[\.\)]\s+(.+)$/i;
    const qStartOnlyNumRe = /^(?:Q(?:uestion)?\.?\s*)(\d{1,3})\s*[\.\):]?\s*$/i;

    // Option start: "(A) ...", "A. ...", "A) ...", "(a) ..."
    const optStartRe = /^(?:\(([A-Ea-e])\)|([A-Ea-e])[\.\)\]])\s+(.+)$/;

    // Inline answer/explanation
    const inlineAnsRe = /^(?:Correct\s+)?Ans(?:wer)?\s*[:.\-–—]\s*\(?([A-Ea-e])\)?(?:\s*[-–—:]\s*(.*))?$/i;
    const inlineExpRe = /^(?:Explanation|Solution|Rationale)\s*[:.\-–—]\s*(.*)$/i;

    let current = null;
    let mode = 'idle'; // 'stem' | 'option' | 'explanation'
    let currentOptKey = null;

    function pushCurrent() {
      if (!current) return;
      // Only keep if it has non-empty text
      const stem = normalizeInlineTablesInStem(current.question.trim());
      if (!stem) return;
      current.question = stem;
      current.options = current.options
        .map((o) => ({ key: o.key, text: o.text.trim() }))
        .filter((o) => o.text.length > 0);
      current.explanation = current.explanation.trim();
      questions.push(current);
      current = null;
      mode = 'idle';
      currentOptKey = null;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        if (mode === 'stem' && current && current.question) {
          current.question += '\n';
        }
        continue;
      }

      // Skip bare Part I header and bare page indicators
      if (/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line)) continue;
      if (/^part\s*(?:1|i|a)\s*[:.\-–—]?\s*(?:questions?|mcqs?|multiple\s*choice)?$/i.test(line)) continue;

      // Inline answer
      if (current) {
        const ansM = line.match(inlineAnsRe);
        if (ansM) {
          current.correctAnswer = ansM[1].toUpperCase();
          if (ansM[2] && ansM[2].trim()) {
            current.explanation = (current.explanation ? current.explanation + '\n' : '') + ansM[2].trim();
          }
          mode = 'explanation';
          continue;
        }
        const expM = line.match(inlineExpRe);
        if (expM && current.options.length >= 2) {
          if (expM[1].trim()) {
            current.explanation = (current.explanation ? current.explanation + '\n' : '') + expM[1].trim();
          }
          mode = 'explanation';
          continue;
        }
      }

      // Option line (strictly prevent lowercase (a)-(d) inside Match/List I/II tables from triggering Option A-D!)
      if (current && mode !== 'explanation') {
        const isMatchOrTableStem =
          current.question.includes(' | ') ||
          /\b(match|list\s*i|column\s*i|following\s+table)\b/i.test(current.question);
        const sawOptionsCue = /\b(choose|select|pick|codes?|correct\s+match|correct\s+combination)\b/i.test(
          current.question
        );

        // If we hit a cue line like "Choose the correct match:", keep it inside the stem and prepare for options
        if (
          /^(?:choose|select|pick|identify)\s+the\s+correct\b|^(?:codes?|options?|correct\s+match|correct\s+combination)\s*:/i.test(
            line
          )
        ) {
          // Reset any accidental lowercase false-starts from inside a table
          if (current.options.length > 0 && current.options.some((o) => !o.isUppercase)) {
            current.options = [];
          }
          mode = 'stem';
          currentOptKey = null;
          current.question += (current.question ? '\n' : '') + line;
          continue;
        }

        // Check if multiple options appear on a single line: "(A) foo  (B) bar"
        const multiOptMatches = [...line.matchAll(/(?:^|\s+)(?:\(([A-Ea-e])\)|([A-Ea-e])[\.\)])\s+/g)];
        const isFirstOpt = optStartRe.test(line);
        const canParseLowercase = !isMatchOrTableStem || sawOptionsCue;

        if (isFirstOpt && multiOptMatches.length >= 2) {
          const rawFirstKey = line.match(optStartRe)[1] || line.match(optStartRe)[2];
          const isUpper = rawFirstKey === rawFirstKey.toUpperCase();
          if (isUpper || canParseLowercase) {
            const keys = multiOptMatches.map((m) => (m[1] || m[2]).toUpperCase());
            if (keys.includes('B') || keys.includes('C') || keys.includes('D')) {
              for (let k = 0; k < multiOptMatches.length; k++) {
                const start = multiOptMatches[k].index + multiOptMatches[k][0].length;
                const end = k + 1 < multiOptMatches.length ? multiOptMatches[k + 1].index : line.length;
                const optText = line.slice(start, end).trim();
                const optKey = keys[k];
                if (!current.options.some((o) => o.key === optKey)) {
                  current.options.push({ key: optKey, text: optText, isUppercase: isUpper });
                  currentOptKey = optKey;
                  mode = 'option';
                }
              }
              continue;
            }
          }
        }

        const optM = line.match(optStartRe);
        if (optM) {
          const rawKey = optM[1] || optM[2];
          const isUpper = rawKey === rawKey.toUpperCase();
          const key = rawKey.toUpperCase();
          const optText = optM[3].trim();

          // Ignore lowercase "(a)", "(b)", "(c)", "(d)" inside a Match/Table stem before "Choose the correct..."
          if ((isUpper || canParseLowercase) && !line.includes(' | ')) {
            const alreadyHasKey = current.options.some((o) => o.key === key);
            const expectedNext =
              (current.options.length === 0 && key === 'A') ||
              (current.options.length > 0 && !alreadyHasKey);
            if (expectedNext) {
              current.options.push({ key, text: optText, isUppercase: isUpper });
              currentOptKey = key;
              mode = 'option';
              continue;
            }
          }
        }
      }

      // Check for new Question start
      const qM = line.match(qStartRe);
      const qOnlyM = !qM ? line.match(qStartOnlyNumRe) : null;
      if (qM || qOnlyM) {
        const num = parseInt((qM || qOnlyM)[1], 10);
        const rest = qM ? qM[2].trim() : '';

        // Guard: table rows like "1. Internal transport ... | (a) Office Overhead" or rows inside a Match-the-Following block
        const hasTablePipe = line.includes(' | ');
        const stemIsMatchOrTable =
          current &&
          current.options.length === 0 &&
          (current.question.includes(' | ') ||
            /\b(match|list\s*i|column\s*i|following\s+table)\b/i.test(current.question));
        const looksLikeTableRow =
          current &&
          current.options.length === 0 &&
          (hasTablePipe || (stemIsMatchOrTable && num >= 1 && num <= 10 && num !== (current.number || 0) + 1));

        // Guard against "1. Statement I..." inside a stem when current question has NO options yet
        const looksLikeNewQuestion =
          !looksLikeTableRow &&
          (!current ||
            current.options.length >= 2 ||
            mode === 'explanation' ||
            /^Q/i.test(line) ||
            num === (current.number || 0) + 1);

        if (num > 0 && num <= 500 && looksLikeNewQuestion) {
          pushCurrent();
          current = {
            id: window.SebiDB.uid('q'),
            number: num,
            question: rest,
            options: [],
            correctAnswer: '',
            explanation: '',
          };
          mode = 'stem';
          currentOptKey = null;
          continue;
        }
      }

      // Continuation lines
      if (current) {
        if (mode === 'stem') {
          current.question += (current.question.endsWith('\n') || !current.question ? '' : '\n') + line;
        } else if (mode === 'option' && currentOptKey) {
          const opt = current.options.find((o) => o.key === currentOptKey);
          if (opt) opt.text += ' ' + line;
        } else if (mode === 'explanation') {
          current.explanation += (current.explanation ? '\n' : '') + line;
        }
      }
    }

    pushCurrent();
    return questions;
  }

  /**
   * Main parser: combines Questions, Answer Key, and Detailed Explanations
   */
  function parseMcqDocument(rawText) {
    const sections = splitIntoSections(rawText);
    const questions = parseQuestionsBlock(sections.questionsText);
    const answerMap = parseAnswerKey(sections.answerKeyText);
    const explanationMap = parseExplanations(sections.explanationsText);

    let matchedAnswers = 0;
    let matchedExplanations = 0;

    const merged = questions.map((q) => {
      const fromKey = answerMap[q.number];
      const fromExp = explanationMap[q.number];

      const correctAnswer = q.correctAnswer || fromKey || (fromExp && fromExp.answer) || '';
      const explanation = q.explanation || (fromExp && fromExp.text) || '';

      if (correctAnswer) matchedAnswers++;
      if (explanation) matchedExplanations++;

      // Ensure at least A-D option slots exist for easy editing
      const options = [...q.options];
      const existingKeys = new Set(options.map((o) => o.key));
      if (options.length === 0) {
        ['A', 'B', 'C', 'D'].forEach((k) => options.push({ key: k, text: '' }));
      } else {
        ['A', 'B', 'C', 'D'].forEach((k) => {
          if (!existingKeys.has(k)) options.push({ key: k, text: '' });
        });
        options.sort((a, b) => a.key.localeCompare(b.key));
      }

      return {
        ...q,
        options,
        correctAnswer,
        explanation,
      };
    });

    return {
      questions: merged,
      stats: {
        totalQuestions: merged.length,
        matchedAnswers,
        matchedExplanations,
        answerKeyEntries: Object.keys(answerMap).length,
        explanationEntries: Object.keys(explanationMap).length,
        detectedSections: sections.detectedSections,
      },
    };
  }

  /**
   * Optional AI helper (Gemini or OpenAI) using user's locally stored API key
   */
  async function callAI(prompt, config) {
    if (!config || !config.apiKey) {
      throw new Error('No AI API key configured. Please add one in Settings.');
    }
    const provider = config.provider || 'gemini';

    if (provider === 'gemini') {
      const model = config.model || 'gemini-2.0-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4 },
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
      }
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    }

    // OpenAI compatible
    const model = config.model || 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.4,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || '';
  }

  function extractJsonArray(text) {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start === -1 || end === -1) throw new Error('AI response did not contain a valid JSON array.');
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  async function aiGenerateQuestions({ sourceText, count = 5, topic = 'SEBI Grade A', config }) {
    const snippet = (sourceText || '').slice(0, 12000);
    const prompt = `You are an expert SEBI Grade A exam question setter.
Generate exactly ${count} difficult, conceptual, and tricky SEBI-style MCQs (mix of statement-based, assertion-reason, conceptual, and numerical where relevant) based strictly on the study material below (topic: ${topic}).

Return ONLY a JSON array (no markdown commentary) where each object has:
{
  "question": "string",
  "options": [
    {"key": "A", "text": "..."},
    {"key": "B", "text": "..."},
    {"key": "C", "text": "..."},
    {"key": "D", "text": "..."},
    {"key": "E", "text": "..."}
  ],
  "correctAnswer": "A",
  "explanation": "detailed explanation string"
}

Study material:
${snippet}`;

    const raw = await callAI(prompt, config);
    const arr = extractJsonArray(raw);
    return arr.map((item, idx) => ({
      id: window.SebiDB.uid('q_ai'),
      number: idx + 1,
      question: String(item.question || '').trim(),
      options: Array.isArray(item.options)
        ? item.options.map((o) => ({ key: String(o.key || '').toUpperCase(), text: String(o.text || '').trim() }))
        : [],
      correctAnswer: String(item.correctAnswer || '').toUpperCase().trim(),
      explanation: String(item.explanation || '').trim(),
      isAiGenerated: true,
    }));
  }

  window.SebiPdfParser = {
    extractTextWithPdfJs,
    extractTextWithOCR,
    parseMcqDocument,
    aiGenerateQuestions,
    _itemsToLines: itemsToLines,
  };
})();
