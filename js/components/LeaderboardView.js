/**
 * Shared Leaderboard Tab
 * - Filter by a specific mock test or view all mocks
 * - Shows Highest Score, Average Score, and Total Attempts
 * - Displays ALL historical attempts (never overwrites or hides earlier attempts)
 */
window.LeaderboardView = function LeaderboardView({
  currentUser,
  mocks,
  attempts,
  initialMockId,
  onClearInitialMock,
}) {
  const { useState, useMemo, useEffect } = React;
  const { TrendingUp } = window.Icons;

  const [selectedMockId, setSelectedMockId] = useState(initialMockId || '__ALL__');
  const [sortBy, setSortBy] = useState('score'); // 'score' | 'latest' | 'accuracy'

  useEffect(() => {
    if (initialMockId) {
      setSelectedMockId(initialMockId);
      if (onClearInitialMock) onClearInitialMock();
    }
  }, [initialMockId]);

  const filteredAttempts = useMemo(() => {
    const base =
      selectedMockId === '__ALL__'
        ? [...attempts]
        : attempts.filter((a) => a.mockId === selectedMockId);

    if (sortBy === 'latest') {
      base.sort((a, b) => new Date(b.date) - new Date(a.date));
    } else if (sortBy === 'accuracy') {
      base.sort((a, b) => b.accuracy - a.accuracy || b.score - a.score);
    } else {
      base.sort((a, b) => {
        const pctA = a.maxMarks > 0 ? a.score / a.maxMarks : 0;
        const pctB = b.maxMarks > 0 ? b.score / b.maxMarks : 0;
        return pctB - pctA || a.timeTakenSeconds - b.timeTakenSeconds;
      });
    }
    return base;
  }, [attempts, selectedMockId, sortBy]);

  const summary = useMemo(() => {
    if (filteredAttempts.length === 0) return null;
    const highest = filteredAttempts.reduce((best, a) => {
      const pct = a.maxMarks > 0 ? a.score / a.maxMarks : 0;
      const bestPct = best.maxMarks > 0 ? best.score / best.maxMarks : 0;
      return pct > bestPct ? a : best;
    }, filteredAttempts[0]);

    const avgPct = (
      filteredAttempts.reduce(
        (s, a) => s + (a.maxMarks > 0 ? (a.score / a.maxMarks) * 100 : 0),
        0
      ) / filteredAttempts.length
    ).toFixed(1);

    const avgScore = (
      filteredAttempts.reduce((s, a) => s + Number(a.score || 0), 0) / filteredAttempts.length
    ).toFixed(2);

    const latest = [...filteredAttempts].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    const uniqueUsers = new Set(filteredAttempts.map((a) => a.userId)).size;

    return { highest, avgPct, avgScore, latest, uniqueUsers };
  }, [filteredAttempts]);

  function formatTime(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}s`;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      {/* Header & Filters */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-800">Shared Leaderboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Compare scores across all users. Every historical attempt is kept and visible here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedMockId}
            onChange={(e) => setSelectedMockId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-navy-600"
          >
            <option value="__ALL__">All Shared Mock Tests</option>
            {mocks.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-navy-600"
          >
            <option value="score">Sort: Highest Score</option>
            <option value="latest">Sort: Latest Attempts</option>
            <option value="accuracy">Sort: Highest Accuracy</option>
          </select>
        </div>
      </div>

      {filteredAttempts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
          <TrendingUp className="w-10 h-10 text-saffron-500 mx-auto mb-3 opacity-80" />
          <h2 className="text-lg font-bold text-navy-800">No Attempts Recorded Yet</h2>
          <p className="text-sm text-slate-500 mt-1">
            When users submit this mock test, their scores and rankings will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-navy-800 to-navy-900 text-white rounded-2xl p-5 shadow-sm">
              <p className="text-xs uppercase text-slate-300 font-semibold">Highest Score</p>
              <p className="text-2xl font-extrabold text-saffron-400 mt-1">
                {summary.highest.score} / {summary.highest.maxMarks}
              </p>
              <p className="text-xs text-slate-300 mt-1 truncate">
                by {summary.highest.userName}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs uppercase text-slate-500 font-semibold">Average Score</p>
              <p className="text-2xl font-extrabold text-navy-800 mt-1">
                {selectedMockId === '__ALL__' ? `${summary.avgPct}%` : summary.avgScore}
              </p>
              <p className="text-xs text-slate-500 mt-1">Avg %: {summary.avgPct}%</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs uppercase text-slate-500 font-semibold">Total Attempts</p>
              <p className="text-2xl font-extrabold text-navy-800 mt-1">
                {filteredAttempts.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {summary.uniqueUsers} unique user{summary.uniqueUsers === 1 ? '' : 's'}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <p className="text-xs uppercase text-slate-500 font-semibold">Latest Attempt</p>
              <p className="text-lg font-extrabold text-emerald-700 mt-1 truncate">
                {summary.latest.userName}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {summary.latest.score}/{summary.latest.maxMarks} ·{' '}
                {new Date(summary.latest.date).toLocaleDateString()}
              </p>
            </div>
          </div>

          {/* All Attempts Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-800 text-white text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">#</th>
                    <th className="px-4 py-3.5">User</th>
                    {selectedMockId === '__ALL__' && <th className="px-4 py-3.5">Mock Test</th>}
                    <th className="px-4 py-3.5">Score</th>
                    <th className="px-4 py-3.5">Accuracy</th>
                    <th className="px-4 py-3.5">Time Taken</th>
                    <th className="px-4 py-3.5">Attempt Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAttempts.map((att, idx) => {
                    const isMe = currentUser && att.userId === currentUser.id;
                    const medal =
                      sortBy === 'score' && idx === 0
                        ? '🥇'
                        : sortBy === 'score' && idx === 1
                        ? '🥈'
                        : sortBy === 'score' && idx === 2
                        ? '🥉'
                        : idx + 1;
                    return (
                      <tr
                        key={att.id}
                        className={isMe ? 'bg-orange-50/70' : 'hover:bg-slate-50'}
                      >
                        <td className="px-4 py-3.5 font-bold text-slate-700 whitespace-nowrap">
                          {medal}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-navy-900 whitespace-nowrap">
                          {att.userName || 'User'}
                          {isMe && (
                            <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-saffron-500 text-white">
                              You
                            </span>
                          )}
                        </td>
                        {selectedMockId === '__ALL__' && (
                          <td className="px-4 py-3.5 text-slate-700 max-w-xs truncate">
                            {att.mockTitle}
                          </td>
                        )}
                        <td className="px-4 py-3.5 font-bold text-navy-800 whitespace-nowrap">
                          {att.score} / {att.maxMarks}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            {att.accuracy}%
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap text-xs font-medium">
                          {formatTime(att.timeTakenSeconds)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap text-xs">
                          {new Date(att.date).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
