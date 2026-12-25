/**
 * SEBI-Style Examination Interface
 * - Dark navy top navigation bar with title, countdown timer, Submit button
 * - Question area with separate rectangular option boxes & radio buttons
 * - Right-side Question Palette with 5 exact status colors:
 *     White: Not visited
 *     Pink: Visited but unanswered
 *     Green: Answered
 *     Purple: Marked for review
 *     Dark purple: Answered and marked for review
 * - Bottom buttons: Mark for Review, Clear, Previous, Next
 * - Auto-saves progress to IndexedDB and auto-submits when timer expires
 */
window.ExamView = function ExamView({ mock, onSubmitComplete, onExitExam }) {
  const { useState, useEffect, useRef, useMemo } = React;
  const { Clock, ArrowLeft } = window.Icons;

  const questions = mock.questions || [];
  const totalSeconds = (mock.durationMinutes || 30) * 60;
  const draftKey = `draft_${mock.id}`;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState({}); // { [qIndex]: 'A' }
  const [marked, setMarked] = useState({}); // { [qIndex]: true }
  const [visited, setVisited] = useState({ 0: true }); // { [qIndex]: true }
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittedRef = useRef(false);
  const stateRef = useRef({ responses, marked, visited, secondsLeft });
  stateRef.current = { responses, marked, visited, secondsLeft };

  // Restore draft if user refreshed accidentally
  useEffect(() => {
    let active = true;
    window.SebiDB.getSetting(draftKey, null).then((draft) => {
      if (!active || !draft) return;
      if (draft.responses) setResponses(draft.responses);
      if (draft.marked) setMarked(draft.marked);
      if (draft.visited) setVisited(draft.visited);
      if (typeof draft.secondsLeft === 'number' && draft.secondsLeft > 0) {
        setSecondsLeft(draft.secondsLeft);
      }
    });
    return () => {
      active = false;
    };
  }, [draftKey]);

  // Auto-save draft whenever answers/marks/visited change
  useEffect(() => {
    if (submittedRef.current) return;
    window.SebiDB.setSetting(draftKey, {
      responses,
      marked,
      visited,
      secondsLeft: stateRef.current.secondsLeft,
      updatedAt: Date.now(),
    });
  }, [responses, marked, visited, draftKey]);

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!submittedRef.current) {
            finalizeSubmit(true);
          }
          return 0;
        }
        if (prev % 10 === 0 && !submittedRef.current) {
          window.SebiDB.setSetting(draftKey, {
            ...stateRef.current,
            secondsLeft: prev - 1,
            updatedAt: Date.now(),
          });
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  function goToQuestion(idx) {
    if (idx < 0 || idx >= questions.length) return;
    setCurrentIndex(idx);
    setVisited((prev) => ({ ...prev, [idx]: true }));
  }

  function selectOption(optKey) {
    setResponses((prev) => ({ ...prev, [currentIndex]: optKey }));
    setVisited((prev) => ({ ...prev, [currentIndex]: true }));
  }

  function clearResponse() {
    setResponses((prev) => {
      const next = { ...prev };
      delete next[currentIndex];
      return next;
    });
  }

  function toggleMarkForReview() {
    setMarked((prev) => ({ ...prev, [currentIndex]: !prev[currentIndex] }));
    setVisited((prev) => ({ ...prev, [currentIndex]: true }));
    if (currentIndex < questions.length - 1) {
      goToQuestion(currentIndex + 1);
    }
  }

  function getStatus(idx) {
    const hasAns = !!responses[idx];
    const isMarked = !!marked[idx];
    const isVisited = !!visited[idx];
    if (hasAns && isMarked) return 'answered-marked';
    if (isMarked) return 'marked';
    if (hasAns) return 'answered';
    if (isVisited) return 'not-answered';
    return 'not-visited';
  }

  const counts = useMemo(() => {
    const c = { answered: 0, notAnswered: 0, notVisited: 0, marked: 0, answeredMarked: 0 };
    questions.forEach((_, i) => {
      const s = getStatus(i);
      if (s === 'answered') c.answered++;
      else if (s === 'not-answered') c.notAnswered++;
      else if (s === 'marked') c.marked++;
      else if (s === 'answered-marked') c.answeredMarked++;
      else c.notVisited++;
    });
    return c;
  }, [questions, responses, marked, visited]);

  async function finalizeSubmit(autoSubmitted = false) {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setIsSubmitting(true);

    const r = stateRef.current.responses;
    const m = stateRef.current.marked;
    const left = stateRef.current.secondsLeft;

    const marksRight = Number(mock.marksPerCorrect) || 1;
    const negMark = Number(mock.negativeMarks) || 0;

    let correct = 0;
    let incorrect = 0;
    let skipped = 0;

    questions.forEach((q, idx) => {
      const chosen = r[idx];
      if (!chosen) {
        skipped++;
      } else if ((q.correctAnswer || '').toUpperCase() === chosen.toUpperCase()) {
        correct++;
      } else {
        incorrect++;
      }
    });

    const negativeTotal = Number((incorrect * negMark).toFixed(2));
    const score = Number((correct * marksRight - negativeTotal).toFixed(2));
    const maxMarks = Number((questions.length * marksRight).toFixed(2));
    const attempted = correct + incorrect;
    const accuracy = attempted > 0 ? Number(((correct / attempted) * 100).toFixed(1)) : 0;
    const timeTakenSeconds = Math.max(1, totalSeconds - left);

    const attempt = {
      id: window.SebiDB.uid('att'),
      mockId: mock.id,
      folderId: mock.folderId || null,
      mockTitle: mock.title,
      date: new Date().toISOString(),
      questions: mock.questions,
      responses: r,
      marked: m,
      marksPerCorrect: marksRight,
      negativeMarksPerWrong: negMark,
      score,
      maxMarks,
      correct,
      incorrect,
      skipped,
      negativeMarks: negativeTotal,
      accuracy,
      timeTakenSeconds,
      autoSubmitted,
    };

    await window.SebiDB.deleteById('settings', draftKey);
    onSubmitComplete(attempt);
  }

  function handleManualSubmit() {
    const answeredTotal = counts.answered + counts.answeredMarked;
    const ok = window.confirm(
      `Submit "${mock.title}"?\n\nAnswered: ${answeredTotal} / ${questions.length}\nMarked for review: ${counts.marked + counts.answeredMarked}\nUnanswered: ${questions.length - answeredTotal}`
    );
    if (ok) finalizeSubmit(false);
  }

  function formatTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  const currentQ = questions[currentIndex];
  const currentSelected = responses[currentIndex] || '';
  const isTimeLow = secondsLeft < 300;

  if (!currentQ) {
    return (
      <div className="p-10 text-center">
        <p className="text-slate-600 mb-4">This mock test has no questions.</p>
        <button onClick={onExitExam} className="px-4 py-2 rounded-lg bg-navy-700 text-white">
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Dark Navy Top Navigation Bar */}
      <header className="bg-navy-900 text-white px-4 sm:px-6 h-16 flex items-center justify-between gap-3 shadow-md sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              if (window.confirm('Pause and exit exam? Your progress is auto-saved.')) {
                onExitExam();
              }
            }}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
            title="Exit Exam"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-bold text-sm sm:text-base truncate">{mock.title}</h1>
            <p className="text-[11px] text-slate-300 hidden sm:block">
              SEBI Grade A Examination Mode · +{mock.marksPerCorrect} / -{mock.negativeMarks}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono text-sm sm:text-base font-bold ${
              isTimeLow
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-navy-700 text-saffron-400 border border-white/15'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTime(secondsLeft)}
          </div>
          <button
            onClick={handleManualSubmit}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm shadow transition-colors"
          >
            Submit
          </button>
        </div>
      </header>

      {/* Main Exam Body */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Question Area */}
        <main className="lg:col-span-9 flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Question Header */}
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-navy-800 text-sm sm:text-base">
              Question No. {currentIndex + 1} of {questions.length}
            </span>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                +{mock.marksPerCorrect}
              </span>
              <span className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200">
                -{mock.negativeMarks}
              </span>
            </div>
          </div>

          {/* Question Statement & Options */}
          <div className="flex-1 p-5 sm:p-7 overflow-y-auto">
            <window.QuestionText
              text={currentQ.question}
              className="text-slate-900 text-base sm:text-[17px] font-medium mb-6"
            />

            <div className="space-y-3">
              {(currentQ.options || []).map((opt) => {
                const isSelected = currentSelected === opt.key;
                return (
                  <label
                    key={opt.key}
                    onClick={() => selectOption(opt.key)}
                    className={`flex items-start gap-3.5 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-navy-700 bg-navy-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q_${currentIndex}`}
                      checked={isSelected}
                      onChange={() => selectOption(opt.key)}
                      className="mt-1 w-4 h-4 accent-navy-700 shrink-0"
                    />
                    <span className="font-bold text-navy-800 text-sm mt-0.5 shrink-0">
                      ({opt.key})
                    </span>
                    <span className="text-sm sm:text-[15px] text-slate-800 leading-relaxed">
                      {opt.text}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Bottom Navigation Buttons */}
          <div className="px-4 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleMarkForReview}
                className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
              >
                {marked[currentIndex] ? 'Unmark Review' : 'Mark for Review & Next'}
              </button>
              <button
                type="button"
                onClick={clearResponse}
                disabled={!currentSelected}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold disabled:opacity-40"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="px-4 py-2 rounded-lg border border-navy-700 text-navy-700 hover:bg-navy-50 text-sm font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex + 1)}
                disabled={currentIndex === questions.length - 1}
                className="px-5 py-2 rounded-lg bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </main>

        {/* Right: Question Palette */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sticky top-20">
            <h2 className="text-sm font-bold text-navy-800 pb-3 border-b border-slate-200">
              Question Palette
            </h2>

            {/* Legend & Live Counts */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-2.5 py-3 text-xs text-slate-700 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded border border-slate-300 bg-white text-[10px] font-bold flex items-center justify-center">
                  {counts.notVisited}
                </span>
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded border border-pink-400 bg-pink-200 text-pink-900 text-[10px] font-bold flex items-center justify-center">
                  {counts.notAnswered}
                </span>
                <span>Unanswered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-green-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {counts.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-purple-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {counts.marked}
                </span>
                <span>Review</span>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-purple-900 text-white text-[10px] font-bold flex items-center justify-center relative">
                  {counts.answeredMarked}
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 absolute bottom-0.5 right-0.5" />
                </span>
                <span>Answered &amp; Marked for Review</span>
              </div>
            </div>

            {/* Number Buttons */}
            <div className="pt-4 grid grid-cols-5 sm:grid-cols-7 lg:grid-cols-5 gap-2 max-h-[48vh] overflow-y-auto pr-1">
              {questions.map((_, idx) => {
                const status = getStatus(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    className={`palette-btn palette-${status} ${idx === currentIndex ? 'current' : ''}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
