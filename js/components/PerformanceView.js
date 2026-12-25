/**
 * My Performance Tab (Strictly scoped to logged-in user)
 * - KPI cards: Total Mocks Attempted, Average Score, Highest Score, Accuracy
 * - 3 Chart.js graphs:
 *   1. Score progression across attempts
 *   2. Accuracy progression across attempts
 *   3. Chapter-wise average scores
 */
window.PerformanceView = function PerformanceView({ currentUser, folders, attempts, onGoCreateMock }) {
  const { useEffect, useRef, useMemo } = React;
  const { TrendingUp } = window.Icons;

  const scoreCanvasRef = useRef(null);
  const accCanvasRef = useRef(null);
  const chapterCanvasRef = useRef(null);
  const chartsRef = useRef([]);

  const myAttempts = useMemo(
    () =>
      attempts
        .filter((a) => !currentUser || a.userId === currentUser.id)
        .sort((a, b) => new Date(a.date) - new Date(b.date)),
    [attempts, currentUser]
  );

  const summary = useMemo(() => {
    if (myAttempts.length === 0) return null;
    const avgAccuracy = (
      myAttempts.reduce((s, a) => s + Number(a.accuracy || 0), 0) / myAttempts.length
    ).toFixed(1);
    const avgPct = (
      myAttempts.reduce(
        (s, a) => s + (a.maxMarks > 0 ? (a.score / a.maxMarks) * 100 : 0),
        0
      ) / myAttempts.length
    ).toFixed(1);
    const bestPct = Math.max(
      ...myAttempts.map((a) => (a.maxMarks > 0 ? (a.score / a.maxMarks) * 100 : 0))
    ).toFixed(1);
    return { avgAccuracy, avgPct, bestPct };
  }, [myAttempts]);

  const chapterStats = useMemo(() => {
    const map = new Map();
    const folderMap = new Map(folders.map((f) => [f.id, f.name]));
    myAttempts.forEach((a) => {
      const label = a.folderId && folderMap.get(a.folderId) ? folderMap.get(a.folderId) : 'General';
      if (!map.has(label)) map.set(label, { totalPct: 0, count: 0 });
      const entry = map.get(label);
      entry.totalPct += a.maxMarks > 0 ? (a.score / a.maxMarks) * 100 : 0;
      entry.count += 1;
    });
    return Array.from(map.entries()).map(([chapter, val]) => ({
      chapter,
      avgPct: Number((val.totalPct / val.count).toFixed(1)),
      count: val.count,
    }));
  }, [myAttempts, folders]);

  useEffect(() => {
    chartsRef.current.forEach((c) => c && c.destroy());
    chartsRef.current = [];
    if (myAttempts.length === 0 || !window.Chart) return;

    const labels = myAttempts.map((a, idx) => {
      const short = a.mockTitle.length > 14 ? a.mockTitle.slice(0, 14) + '…' : a.mockTitle;
      return `#${idx + 1} ${short}`;
    });
    const scorePcts = myAttempts.map((a) =>
      a.maxMarks > 0 ? Number(((a.score / a.maxMarks) * 100).toFixed(1)) : 0
    );
    const accPcts = myAttempts.map((a) => Number((a.accuracy || 0).toFixed(1)));

    // 1. Score Progression
    if (scoreCanvasRef.current) {
      chartsRef.current.push(
        new window.Chart(scoreCanvasRef.current.getContext('2d'), {
          type: 'line',
          data: {
            labels,
            datasets: [
              {
                label: 'Score %',
                data: scorePcts,
                borderColor: '#152c4a',
                backgroundColor: 'rgba(21, 44, 74, 0.14)',
                borderWidth: 2.5,
                tension: 0.3,
                fill: true,
                pointRadius: 5,
                pointBackgroundColor: '#152c4a',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (v) => v + '%' } } },
          },
        })
      );
    }

    // 2. Accuracy Progression
    if (accCanvasRef.current) {
      chartsRef.current.push(
        new window.Chart(accCanvasRef.current.getContext('2d'), {
          type: 'line',
          data: {
            labels,
            datasets: [
              {
                label: 'Accuracy %',
                data: accPcts,
                borderColor: '#f97316',
                backgroundColor: 'rgba(249, 115, 22, 0.12)',
                borderWidth: 2.5,
                tension: 0.3,
                fill: true,
                pointRadius: 5,
                pointBackgroundColor: '#f97316',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (v) => v + '%' } } },
          },
        })
      );
    }

    // 3. Chapter-wise Average Scores
    if (chapterCanvasRef.current && chapterStats.length > 0) {
      chartsRef.current.push(
        new window.Chart(chapterCanvasRef.current.getContext('2d'), {
          type: 'bar',
          data: {
            labels: chapterStats.map((c) => c.chapter),
            datasets: [
              {
                label: 'Average Score %',
                data: chapterStats.map((c) => c.avgPct),
                backgroundColor: '#1e3a5f',
                borderRadius: 6,
              },
            ],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: { x: { beginAtZero: true, max: 100, ticks: { callback: (v) => v + '%' } } },
          },
        })
      );
    }

    return () => {
      chartsRef.current.forEach((c) => c && c.destroy());
      chartsRef.current = [];
    };
  }, [myAttempts, chapterStats]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-800">My Performance</h1>
        <p className="text-sm text-slate-600">
          Personal performance analytics for <strong>{currentUser?.displayName || 'you'}</strong> only.
        </p>
      </div>

      {myAttempts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
          <TrendingUp className="w-10 h-10 text-saffron-500 mx-auto mb-3 opacity-80" />
          <h2 className="text-lg font-bold text-navy-800">No Personal Data Yet</h2>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Attempt a mock test to view your score progression, accuracy trend, and chapter-wise averages.
          </p>
          <button
            onClick={onGoCreateMock}
            className="px-5 py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold"
          >
            Attempt a Mock Test
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs text-slate-500 font-semibold uppercase">Total Attempted</p>
              <p className="text-3xl font-extrabold text-navy-800 mt-1">{myAttempts.length}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs text-slate-500 font-semibold uppercase">Average Score</p>
              <p className="text-3xl font-extrabold text-navy-800 mt-1">{summary.avgPct}%</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs text-slate-500 font-semibold uppercase">Highest Score</p>
              <p className="text-3xl font-extrabold text-emerald-600 mt-1">{summary.bestPct}%</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs text-slate-500 font-semibold uppercase">Avg Accuracy</p>
              <p className="text-3xl font-extrabold text-saffron-500 mt-1">{summary.avgAccuracy}%</p>
            </div>
          </div>

          {/* Graphs 1 & 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h2 className="text-base font-bold text-navy-800 mb-3">1. Score Progression (%)</h2>
              <div className="h-64">
                <canvas ref={scoreCanvasRef} />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h2 className="text-base font-bold text-navy-800 mb-3">2. Accuracy Progression (%)</h2>
              <div className="h-64">
                <canvas ref={accCanvasRef} />
              </div>
            </div>
          </div>

          {/* Graph 3: Chapter-wise Average Scores */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-navy-800 mb-3">
              3. Chapter-wise Average Scores (%)
            </h2>
            <div className="h-64">
              <canvas ref={chapterCanvasRef} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
