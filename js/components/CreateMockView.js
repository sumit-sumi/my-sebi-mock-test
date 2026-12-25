/**
 * Create Mock Test View
 * - Select destination folder in My Library
 * - Select one or more uploaded PDFs / question collections
 * - Configure question count, duration, marks (+1), negative marking (-0.25)
 * - Optional AI question generation (only when API key configured in Settings)
 */
window.CreateMockView = function CreateMockView({
  currentUser,
  folders,
  pdfs,
  initialFolderId,
  initialPdfId,
  aiConfig,
  onSaveAndStart,
  onSaveOnly,
  onGoUpload,
  onCancel,
  notify,
}) {
  const { useState, useMemo } = React;
  const { ArrowLeft, Play, Sparkles, Check, Upload } = window.Icons;

  const [folderId, setFolderId] = useState(initialFolderId || '__ROOT__');
  const [selectedPdfIds, setSelectedPdfIds] = useState(initialPdfId ? [initialPdfId] : []);
  const [title, setTitle] = useState('');
  const [numQuestions, setNumQuestions] = useState(35);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksPerCorrect, setMarksPerCorrect] = useState(1);
  const [negativeMarks, setNegativeMarks] = useState(0.25);
  const [shuffle, setShuffle] = useState(false);

  // Optional AI generation
  const [useAi, setUseAi] = useState(false);
  const [aiCount, setAiCount] = useState(5);
  const [isGenerating, setIsGenerating] = useState(false);

  const folderOptions = useMemo(
    () =>
      folders
        .map((f) => ({ id: f.id, label: window.SebiDB.getFolderPathLabel(folders, f.id) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [folders]
  );

  const availablePool = useMemo(() => {
    const chosen = pdfs.filter((p) => selectedPdfIds.includes(p.id));
    return chosen.flatMap((p) =>
      (p.questions || []).map((q) => ({ ...q, sourcePdfName: p.name }))
    );
  }, [pdfs, selectedPdfIds]);

  function togglePdf(id) {
    setSelectedPdfIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    const pdf = pdfs.find((p) => p.id === id);
    if (pdf && !title) {
      setTitle(pdf.name.replace(/\.pdf$/i, '') + ' – Mock Test');
    }
  }

  async function buildMockRecord() {
    if (selectedPdfIds.length === 0) {
      notify('Please select at least one PDF question collection.', 'error');
      return null;
    }
    if (availablePool.length === 0) {
      notify('Selected PDF(s) contain no questions.', 'error');
      return null;
    }

    let pool = [...availablePool];
    if (shuffle) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }

    const desiredCount = Math.max(1, Math.min(Number(numQuestions) || pool.length, pool.length));
    let finalQuestions = pool.slice(0, desiredCount);

    // Optional AI extra questions
    if (useAi && aiCount > 0) {
      if (!aiConfig || !aiConfig.apiKey) {
        notify('To generate AI questions, add an API key in Settings first (or turn off AI option).', 'error');
        return null;
      }
      setIsGenerating(true);
      try {
        const sourceText = pdfs
          .filter((p) => selectedPdfIds.includes(p.id))
          .map((p) => p.rawText || (p.questions || []).map((q) => q.question).join('\n'))
          .join('\n\n');
        const aiQs = await window.SebiPdfParser.aiGenerateQuestions({
          sourceText,
          count: Math.min(Number(aiCount) || 5, 20),
          topic: title || 'SEBI Grade A',
          config: aiConfig,
        });
        finalQuestions = [...finalQuestions, ...aiQs];
        notify(`Added ${aiQs.length} AI-generated conceptual questions!`, 'success');
      } catch (err) {
        notify(err.message || 'AI generation failed', 'error');
        setIsGenerating(false);
        return null;
      } finally {
        setIsGenerating(false);
      }
    }

    const mockRecord = {
      id: window.SebiDB.uid('mock'),
      title: title.trim() || `Mock Test (${finalQuestions.length} Qs)`,
      folderId: folderId === '__ROOT__' ? null : folderId,
      pdfIds: [...selectedPdfIds],
      questions: finalQuestions.map((q, idx) => ({ ...q, number: idx + 1 })),
      durationMinutes: Math.max(1, Number(durationMinutes) || 30),
      marksPerCorrect: Number(marksPerCorrect) || 1,
      negativeMarks: Math.max(0, Number(negativeMarks) || 0),
      createdAt: Date.now(),
    };

    const saved = await window.SebiDataService.saveMock(mockRecord, currentUser);
    return saved;
  }

  async function handleStart() {
    const rec = await buildMockRecord();
    if (rec) onSaveAndStart(rec);
  }

  async function handleSaveOnly() {
    const rec = await buildMockRecord();
    if (rec) {
      notify(`Mock "${rec.title}" saved to library`, 'success');
      onSaveOnly(rec);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={onCancel}
          className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-navy-800">Create Mock Test</h1>
          <p className="text-sm text-slate-600">
            Configure your test settings, link it to a folder, and start immediately.
          </p>
        </div>
      </div>

      {pdfs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center shadow-sm">
          <Upload className="w-10 h-10 text-navy-700 mx-auto mb-3 opacity-80" />
          <h2 className="text-lg font-bold text-navy-800">No PDFs Uploaded Yet</h2>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Upload a PDF containing MCQs first so you can create mock tests from it.
          </p>
          <button
            onClick={onGoUpload}
            className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold"
          >
            Upload Your First PDF
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Step 1: Select PDFs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy-800 mb-3">
              1. Select Question Collection(s)
            </h2>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {pdfs.map((pdf) => {
                const checked = selectedPdfIds.includes(pdf.id);
                const pathLabel = window.SebiDB.getFolderPathLabel(folders, pdf.folderId);
                return (
                  <label
                    key={pdf.id}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-navy-50 border-navy-600'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePdf(pdf.id)}
                        className="w-4 h-4 accent-navy-700"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-navy-900 truncate">{pdf.name}</p>
                        <p className="text-xs text-slate-500 truncate">{pathLabel}</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 shrink-0">
                      {(pdf.questions || []).length} Qs
                    </span>
                  </label>
                );
              })}
            </div>
            {availablePool.length > 0 && (
              <p className="text-xs font-semibold text-emerald-700 mt-3">
                Total selected pool: {availablePool.length} questions
              </p>
            )}
          </div>

          {/* Step 2: Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                Mock Test Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Cost Accounting – Mock Test 1"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                Save Inside Folder (My Library)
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
                Number of Questions
              </label>
              <input
                type="number"
                min="1"
                max={Math.max(availablePool.length, 1)}
                value={numQuestions}
                onChange={(e) => setNumQuestions(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                Test Duration (Minutes)
              </label>
              <input
                type="number"
                min="1"
                max="300"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[10, 15, 20, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMinutes(m)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                      Number(durationMinutes) === m
                        ? 'bg-navy-800 text-white border-navy-800'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                Marks per Correct Answer
              </label>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={marksPerCorrect}
                onChange={(e) => setMarksPerCorrect(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                Negative Marking per Wrong Answer
              </label>
              <input
                type="number"
                step="0.05"
                min="0"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2 pt-1">
              <input
                id="shuffleQs"
                type="checkbox"
                checked={shuffle}
                onChange={(e) => setShuffle(e.target.checked)}
                className="w-4 h-4 accent-navy-700"
              />
              <label htmlFor="shuffleQs" className="text-sm text-slate-700">
                Shuffle question order
              </label>
            </div>
          </div>

          {/* Optional AI Question Generation */}
          <div className="bg-gradient-to-r from-navy-50 to-orange-50 rounded-2xl border border-navy-100 p-5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={useAi}
                onChange={(e) => setUseAi(e.target.checked)}
                className="w-4 h-4 mt-1 accent-saffron-500"
              />
              <div className="flex-1">
                <div className="flex items-center gap-1.5 font-bold text-navy-800 text-sm">
                  <Sparkles className="w-4 h-4 text-saffron-600" />
                  Optional: Add AI-generated difficult SEBI-style questions
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Requires your own Gemini or OpenAI API key in Settings. Leave unchecked to use only your uploaded PDF questions.
                </p>
                {useAi && (
                  <div className="mt-3 flex items-center gap-3">
                    <label className="text-xs font-semibold text-navy-800">Extra questions:</label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={aiCount}
                      onChange={(e) => setAiCount(e.target.value)}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                    />
                  </div>
                )}
              </div>
            </label>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
            <button
              onClick={handleSaveOnly}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              Save to Folder Only
            </button>
            <button
              onClick={handleStart}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm shadow-md disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {isGenerating ? 'Generating AI Questions...' : 'Start Mock Test'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
