/**
 * Upload PDF & Extract Questions View
 * - Select destination folder
 * - PDF.js extraction with automatic scanned-PDF detection & Tesseract.js OCR fallback
 * - Full preview & inline editor for questions, options (A-E), correct answer & explanation
 * - Saves permanently to IndexedDB
 */
window.UploadPdfView = function UploadPdfView({
  currentUser,
  folders,
  initialFolderId,
  editingPdf,
  onSaved,
  onCancel,
  notify,
}) {
  const { useState, useMemo, useRef } = React;
  const { Upload, Check, Plus, Trash, ArrowLeft, FilePdf } = window.Icons;

  const [folderId, setFolderId] = useState(
    editingPdf ? editingPdf.folderId || '__ROOT__' : initialFolderId || '__ROOT__'
  );
  const [pdfName, setPdfName] = useState(editingPdf ? editingPdf.name : '');
  const [fileBlob, setFileBlob] = useState(editingPdf ? editingPdf.blob || null : null);
  const [rawText, setRawText] = useState(editingPdf ? editingPdf.rawText || '' : '');
  const [pageCount, setPageCount] = useState(editingPdf ? editingPdf.pageCount || 0 : 0);
  const [usedOcr, setUsedOcr] = useState(editingPdf ? !!editingPdf.usedOcr : false);

  const [questions, setQuestions] = useState(
    editingPdf && Array.isArray(editingPdf.questions) ? editingPdf.questions : []
  );
  const [stats, setStats] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [needsOcrPrompt, setNeedsOcrPrompt] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);
  const [showRawText, setShowRawText] = useState(false);

  const fileInputRef = useRef(null);

  const folderOptions = useMemo(
    () =>
      folders
        .map((f) => ({ id: f.id, label: window.SebiDB.getFolderPathLabel(folders, f.id) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [folders]
  );

  async function processFile(file, forceOcr = false) {
    if (!file) return;
    const fileName = file.name || pdfName || 'document.pdf';
    if (file.type !== 'application/pdf' && !fileName.toLowerCase().endsWith('.pdf')) {
      notify('Please select a valid PDF file.', 'error');
      return;
    }

    setIsProcessing(true);
    setNeedsOcrPrompt(false);
    setPendingFile(file);
    setFileBlob(file);
    if (!pdfName) setPdfName(fileName);

    try {
      let extracted;
      if (forceOcr) {
        extracted = await window.SebiPdfParser.extractTextWithOCR(file, (p) => {
          setProgressMsg(p.message);
        });
        setUsedOcr(true);
      } else {
        extracted = await window.SebiPdfParser.extractTextWithPdfJs(file, (p) => {
          setProgressMsg(p.message);
        });
        setUsedOcr(false);
        if (extracted.isLikelyScanned) {
          setNeedsOcrPrompt(true);
          setRawText(extracted.text);
          setPageCount(extracted.pageCount);
          setProgressMsg('');
          setIsProcessing(false);
          notify('This PDF looks scanned. You can run OCR to extract text.', 'info');
          return;
        }
      }

      setRawText(extracted.text);
      setPageCount(extracted.pageCount);
      setProgressMsg('Parsing questions, answer key & explanations...');
      const parsed = window.SebiPdfParser.parseMcqDocument(extracted.text);
      setQuestions(parsed.questions);
      setStats(parsed.stats);
      setProgressMsg('');

      if (parsed.questions.length === 0) {
        notify('Text extracted, but no structured MCQs were auto-detected. You can edit raw text or add questions manually.', 'info');
      } else {
        notify(
          `Extracted ${parsed.stats.totalQuestions} questions (${parsed.stats.matchedAnswers} answers, ${parsed.stats.matchedExplanations} explanations matched)`,
          'success'
        );
      }
    } catch (err) {
      console.error(err);
      notify(err.message || 'Failed to process PDF', 'error');
      setProgressMsg('');
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReparseRaw() {
    const parsed = window.SebiPdfParser.parseMcqDocument(rawText);
    setQuestions(parsed.questions);
    setStats(parsed.stats);
    notify(`Re-parsed: ${parsed.stats.totalQuestions} questions found`, 'success');
  }

  function updateQuestion(idx, patch) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function updateOption(qIdx, optKey, text) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const exists = q.options.some((o) => o.key === optKey);
        const options = exists
          ? q.options.map((o) => (o.key === optKey ? { ...o, text } : o))
          : [...q.options, { key: optKey, text }];
        return { ...q, options };
      })
    );
  }

  function addOptionE(qIdx) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (q.options.some((o) => o.key === 'E')) return q;
        return { ...q, options: [...q.options, { key: 'E', text: '' }] };
      })
    );
  }

  function addBlankQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        id: window.SebiDB.uid('q'),
        number: prev.length + 1,
        question: '',
        options: [
          { key: 'A', text: '' },
          { key: 'B', text: '' },
          { key: 'C', text: '' },
          { key: 'D', text: '' },
        ],
        correctAnswer: 'A',
        explanation: '',
      },
    ]);
  }

  function removeQuestion(idx) {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSave() {
    const cleanName = pdfName.trim() || 'Untitled Question Bank.pdf';
    if (questions.length === 0) {
      notify('Please extract or add at least one question before saving.', 'error');
      return;
    }

    const record = {
      id: editingPdf ? editingPdf.id : window.SebiDB.uid('pdf'),
      name: cleanName,
      folderId: folderId === '__ROOT__' ? null : folderId,
      pageCount,
      usedOcr,
      rawText,
      blob: fileBlob,
      questions: questions.map((q, i) => ({
        ...q,
        number: q.number || i + 1,
        correctAnswer: (q.correctAnswer || '').toUpperCase().trim(),
      })),
      createdAt: editingPdf ? editingPdf.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    const saved = await window.SebiDataService.savePdf(record, currentUser);
    notify(`Saved "${cleanName}" with ${record.questions.length} questions`, 'success');
    onSaved(saved);
  }

  const matchedAnsCount = questions.filter((q) => !!q.correctAnswer).length;
  const matchedExpCount = questions.filter((q) => q.explanation && q.explanation.trim().length > 0).length;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-navy-800">
              {editingPdf ? 'Edit Extracted Questions' : 'Upload PDF & Extract Questions'}
            </h1>
            <p className="text-sm text-slate-600">
              Supports Part 1 Questions, Part 2 Answer Key, and Part 3 Detailed Explanations.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {editingPdf && editingPdf.blob && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => processFile(editingPdf.blob, false)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold shadow-sm disabled:opacity-60"
            >
              {isProcessing ? 'Re-extracting...' : 'Re-Extract Tables'}
            </button>
          )}
          {questions.length > 0 && (
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white font-semibold shadow-sm"
            >
              <Check className="w-4 h-4" />
              Save {questions.length} Questions
            </button>
          )}
        </div>
      </div>

      {/* Destination & Name */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Save in Folder (My Library)
          </label>
          <select
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
          >
            <option value="__ROOT__">My Library (Root)</option>
            {folderOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            PDF / Collection Name
          </label>
          <input
            type="text"
            value={pdfName}
            onChange={(e) => setPdfName(e.target.value)}
            placeholder="e.g., Cost Accounting – 35 MCQs.pdf"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
          />
        </div>
      </div>

      {/* Upload Dropzone */}
      {!editingPdf && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files && e.dataTransfer.files[0];
            if (file) processFile(file, false);
          }}
          className="bg-white rounded-2xl border-2 border-dashed border-navy-600/30 hover:border-navy-600 p-8 text-center transition-colors mb-6"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files && e.target.files[0];
              if (file) processFile(file, false);
            }}
          />

          <div className="w-12 h-12 rounded-2xl bg-navy-50 text-navy-700 flex items-center justify-center mx-auto mb-3">
            <Upload className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-navy-800">
            Drop your MCQ PDF here or click to browse
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Extracts options A–E, Assertion-Reason, Statement-based &amp; numerical questions. Formulas and symbols are preserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold shadow-sm disabled:opacity-60"
            >
              {isProcessing ? 'Processing...' : 'Select PDF File'}
            </button>
            {pendingFile && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => processFile(pendingFile, true)}
                className="px-4 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold disabled:opacity-60"
              >
                Run OCR (for Scanned PDF)
              </button>
            )}
          </div>

          {isProcessing && (
            <div className="mt-4 inline-flex items-center gap-2 text-sm text-navy-700 font-medium bg-navy-50 px-4 py-2 rounded-full">
              <span className="w-2.5 h-2.5 rounded-full bg-saffron-500 animate-ping" />
              {progressMsg || 'Working...'}
            </div>
          )}

          {needsOcrPrompt && !isProcessing && (
            <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm max-w-lg mx-auto">
              Very little selectable text was found in this PDF. It appears to be scanned. Click{' '}
              <strong>Run OCR (for Scanned PDF)</strong> above to extract text using Tesseract OCR.
            </div>
          )}
        </div>
      )}

      {/* Extraction Summary Bar */}
      {(questions.length > 0 || rawText) && (
        <div className="bg-navy-800 text-white rounded-2xl p-4 sm:p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <FilePdf className="w-5 h-5 text-saffron-400" />
              <span className="font-bold">{questions.length}</span> Questions
            </div>
            <div className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-medium">
              {matchedAnsCount} / {questions.length} Answers Matched
            </div>
            <div className="px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 font-medium">
              {matchedExpCount} / {questions.length} Explanations Matched
            </div>
            {stats && stats.detectedSections && (
              <span className="text-xs text-slate-300">
                Sections: {stats.detectedSections.hasAnswerKeySection ? 'Answer Key ✓' : 'Answer Key —'} ·{' '}
                {stats.detectedSections.hasExplanationSection ? 'Explanations ✓' : 'Explanations —'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {rawText && (
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                {showRawText ? 'Hide Raw Text' : 'View / Edit Raw Text'}
              </button>
            )}
            <button
              type="button"
              onClick={addBlankQuestion}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Question
            </button>
          </div>
        </div>
      )}

      {/* Optional Raw Text Inspector */}
      {showRawText && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-navy-800">Extracted Raw Text (Editable)</h3>
            <button
              onClick={handleReparseRaw}
              className="px-3 py-1.5 rounded-lg bg-navy-700 hover:bg-navy-800 text-white text-xs font-semibold"
            >
              Re-Parse Questions
            </button>
          </div>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            className="w-full font-mono text-xs p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-navy-600"
          />
        </div>
      )}

      {/* Preview & Inline Question Editor */}
      {questions.length > 0 && (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div
              key={q.id || idx}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-xs font-bold">
                    Q{idx + 1}
                  </span>
                  {!q.correctAnswer && (
                    <span className="text-xs px-2 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 font-medium">
                      Missing Answer
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-500">Correct Answer:</label>
                  <select
                    value={q.correctAnswer || ''}
                    onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold text-emerald-700 bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">--</option>
                    {q.options.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.key}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => removeQuestion(idx)}
                    title="Delete question"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <textarea
                value={q.question}
                onChange={(e) => updateQuestion(idx, { question: e.target.value })}
                rows={4}
                placeholder="Question statement... Tip: Use '|' to separate columns for tables (e.g. List I | List II)"
                className="w-full p-3 rounded-xl border border-slate-300 text-sm mb-1.5 focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
              {q.question && q.question.includes('|') && (
                <div className="mb-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                    Table Preview (as it will appear in mock)
                  </p>
                  <window.QuestionText text={q.question} className="text-xs text-slate-800" />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-3">
                {q.options.map((opt) => (
                  <div key={opt.key} className="flex items-center gap-2">
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                        q.correctAnswer === opt.key
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {opt.key}
                    </span>
                    <input
                      type="text"
                      value={opt.text}
                      onChange={(e) => updateOption(idx, opt.key, e.target.value)}
                      placeholder={`Option ${opt.key}`}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
                    />
                  </div>
                ))}
              </div>

              {!q.options.some((o) => o.key === 'E') && (
                <button
                  type="button"
                  onClick={() => addOptionE(idx)}
                  className="text-xs font-semibold text-navy-700 hover:underline mb-3 inline-block"
                >
                  + Add Option E
                </button>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Detailed Explanation
                </label>
                <textarea
                  value={q.explanation || ''}
                  onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                  rows={2}
                  placeholder="Detailed explanation from PDF..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-navy-600"
                />
              </div>
            </div>
          ))}

          <div className="flex justify-end gap-3 pt-4 pb-10">
            <button
              onClick={onCancel}
              className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold shadow-md"
            >
              <Check className="w-4 h-4" />
              Save {questions.length} Questions to Library
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
