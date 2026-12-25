/**
 * Result & Detailed Explanations View
 * - Score card: Score, Max Marks, Correct, Incorrect, Skipped, Negative, Accuracy, Time Taken
 * - Filter tabs: All / Correct / Incorrect / Skipped
 * - Every question shows all options (correct = green, wrong user choice = red),
 *   and detailed explanation (even for skipped questions!)
 */
window.ResultView = function ResultView({ attempt, folders, onBack, onRetake }) {
  const { useState, useMemo } = React;
  const { ArrowLeft, Check, X, Play } = window.Icons;

  const [filter, setFilter] = useState('all'); // 'all' | 'correct' | 'incorrect' | 'skipped'

  const folderLabel = window.SebiDB.getFolderPathLabel(folders, attempt.folderId);

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}s`;
  }

  const reviewed = useMemo(() => {
    const qs = attempt.questions || [];
    const r = attempt.responses || {};
    return qs.map((q, idx) => {
      const selected = (r[idx] || '').toUpperCase();
      const correct = (q.correctAnswer || '').toUpperCase();
      let outcome = 'skipped';
      if (selected) {
        outcome = selected === correct ? 'correct' : 'incorrect';
      }
      return { q, idx, selected, correct, outcome };
    });
  }, [attempt]);

  const filtered = reviewed.filter((item) => filter === 'all' || item.outcome === filter);

  const scorePercent =
    attempt.maxMarks > 0 ? Math.max(0, Math.round((attempt.score / attempt.maxMarks) * 100)) : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-navy-800">{attempt.mockTitle}</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {new Date(attempt.date).toLocaleString()} · {folderLabel}
              {attempt.autoSubmitted && (
                <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">
                  Auto-submitted
                </span>
              )}
            </p>
          </div>
        </div>
        {onRetake && (
          <button
            onClick={onRetake}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold shadow-sm"
          >
            <Play className="w-3.5 h-3.5" />
            Retake Mock
          </button>
        )}
      </div>

      {/* Summary Score Card */}
      <div className="bg-gradient-to-br from-navy-800 to-navy-950 text-white rounded-2xl p-6 shadow-md mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-5 border-b border-white/15">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-300 font-semibold">
              Total Score
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-4xl sm:text-5xl font-extrabold text-saffron-400">
                {attempt.score}
              </span>
              <span className="text-lg text-slate-300">/ {attempt.maxMarks}</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Marking scheme: +{attempt.marksPerCorrect || 1} correct, -
              {attempt.negativeMarksPerWrong ?? 0.25} incorrect
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
            <div className="px-4 py-2.5 rounded-xl bg-white/10">
              <p className="text-xs text-slate-300">Accuracy</p>
              <p className="text-xl font-bold text-white">{attempt.accuracy}%</p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-white/10">
              <p className="text-xs text-slate-300">Percentage</p>
              <p className="text-xl font-bold text-white">{scorePercent}%</p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-white/10 col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-300">Time Taken</p>
              <p className="text-xl font-bold text-white">{formatDuration(attempt.timeTakenSeconds)}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
          <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-xl p-3">
            <p className="text-xs text-emerald-300">Correct</p>
            <p className="text-2xl font-bold text-emerald-400">{attempt.correct}</p>
          </div>
          <div className="bg-rose-500/15 border border-rose-500/30 rounded-xl p-3">
            <p className="text-xs text-rose-300">Incorrect</p>
            <p className="text-2xl font-bold text-rose-400">{attempt.incorrect}</p>
          </div>
          <div className="bg-slate-500/20 border border-slate-400/30 rounded-xl p-3">
            <p className="text-xs text-slate-300">Skipped</p>
            <p className="text-2xl font-bold text-slate-100">{attempt.skipped}</p>
          </div>
          <div className="bg-amber-500/15 border border-amber-500/30 rounded-xl p-3">
            <p className="text-xs text-amber-300">Negative Marks</p>
            <p className="text-2xl font-bold text-amber-400">-{attempt.negativeMarks}</p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {[
          { id: 'all', label: `All (${reviewed.length})` },
          { id: 'correct', label: `Correct (${attempt.correct})` },
          { id: 'incorrect', label: `Incorrect (${attempt.incorrect})` },
          { id: 'skipped', label: `Skipped (${attempt.skipped})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              filter === tab.id
                ? 'bg-navy-800 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Detailed Question-by-Question Explanations */}
      <div className="space-y-4 pb-10">
        {filtered.map(({ q, idx, selected, correct, outcome }) => (
          <div
            key={q.id || idx}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-xs font-bold">
                  Q{idx + 1}
                </span>
                {outcome === 'correct' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                    <Check className="w-3.5 h-3.5" /> Correct
                  </span>
                )}
                {outcome === 'incorrect' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                    <X className="w-3.5 h-3.5" /> Incorrect
                  </span>
                )}
                {outcome === 'skipped' && (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
                    Skipped
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 font-medium">
                Your answer:{' '}
                <strong
                  className={
                    outcome === 'correct'
                      ? 'text-emerald-700'
                      : outcome === 'incorrect'
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }
                >
                  {selected || 'Not attempted'}
                </strong>{' '}
                · Correct answer:{' '}
                <strong className="text-emerald-700">{correct || 'N/A'}</strong>
              </div>
            </div>

            <window.QuestionText
              text={q.question}
              className="text-slate-900 font-medium text-[15px] mb-4"
            />

            <div className="space-y-2 mb-4">
              {(q.options || []).map((opt) => {
                const isRight = opt.key.toUpperCase() === correct;
                const isWrongChoice = selected === opt.key.toUpperCase() && !isRight;
                let cls = 'bg-slate-50 border-slate-200 text-slate-800';
                if (isRight) cls = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-medium';
                else if (isWrongChoice) cls = 'bg-rose-50 border-rose-500 text-rose-900 font-medium';

                return (
                  <div
                    key={opt.key}
                    className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm ${cls}`}
                  >
                    <span className="font-bold shrink-0">({opt.key})</span>
                    <span className="flex-1">{opt.text}</span>
                    {isRight && (
                      <span className="text-xs font-bold text-emerald-700 shrink-0">✓ Correct</span>
                    )}
                    {isWrongChoice && (
                      <span className="text-xs font-bold text-rose-700 shrink-0">✗ Your pick</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Explanation Box (always displayed, including skipped questions) */}
            <div className="rounded-xl bg-navy-50/70 border border-navy-100 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-navy-800 mb-1">
                Explanation
              </p>
              <window.QuestionText
                text={
                  q.explanation && q.explanation.trim()
                    ? q.explanation
                    : 'No detailed explanation was provided for this question in the PDF.'
                }
                className="text-sm text-slate-700"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
