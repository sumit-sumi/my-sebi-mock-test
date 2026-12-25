/**
 * My Mock Tests Tab
 * - Shows all shared mock tests available in the library (anyone can attempt/reattempt)
 * - Below: the logged-in user's own previous attempts (separate records, never overwritten)
 */
window.MockTestsView = function MockTestsView({
  currentUser,
  folders,
  mocks,
  attempts,
  onStartMock,
  onViewAttempt,
  onDeleteAttempt,
  onOpenLeaderboardForMock,
  onGoCreateMock,
}) {
  const { Play, Trash, ClipboardList, History } = window.Icons;

  const myAttempts = attempts
    .filter((a) => !currentUser || a.userId === currentUser.id)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-8 animate-fade-in">
      {/* Available Shared Mock Tests */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-navy-800">My Mock Tests</h1>
            <p className="text-sm text-slate-600">
              All shared mock tests are listed below. Reattempting any mock creates a new separate attempt record.
            </p>
          </div>
          <button
            onClick={onGoCreateMock}
            className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold shadow-sm"
          >
            + Create Mock Test
          </button>
        </div>

        {mocks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center shadow-sm">
            <ClipboardList className="w-10 h-10 text-navy-700 mx-auto mb-3 opacity-70" />
            <h2 className="text-lg font-bold text-navy-800">No Shared Mock Tests Yet</h2>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              Upload a PDF and create a mock test so all users can attempt it.
            </p>
            <button
              onClick={onGoCreateMock}
              className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold"
            >
              Create First Mock Test
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mocks.map((mock) => {
              const pathLabel = window.SebiDB.getFolderPathLabel(folders, mock.folderId);
              const myMockAttempts = myAttempts.filter((a) => a.mockId === mock.id);
              const totalCommunityAttempts = attempts.filter((a) => a.mockId === mock.id).length;
              const bestMine = myMockAttempts.length
                ? Math.max(...myMockAttempts.map((a) => a.score))
                : null;

              return (
                <div
                  key={mock.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-navy-600/40 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-navy-900 text-base leading-snug">
                        {mock.title}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-navy-50 text-navy-700 shrink-0">
                        {(mock.questions || []).length} Qs
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 truncate">{pathLabel}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-3 text-xs text-slate-600">
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-medium">
                        {mock.durationMinutes} min
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                        +{mock.marksPerCorrect} / -{mock.negativeMarks}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-orange-50 text-saffron-600 font-medium">
                        {totalCommunityAttempts} total attempt{totalCommunityAttempts === 1 ? '' : 's'}
                      </span>
                    </div>
                    {bestMine !== null && (
                      <p className="text-xs font-semibold text-emerald-700 mt-2.5">
                        Your attempts: {myMockAttempts.length} · Best score: {bestMine}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      onClick={() => onStartMock(mock)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {myMockAttempts.length > 0 ? 'Reattempt' : 'Start Mock'}
                    </button>
                    <button
                      onClick={() => onOpenLeaderboardForMock(mock.id)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                    >
                      Leaderboard
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Personal Attempt History */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <History className="w-5 h-5 text-navy-700" />
          <h2 className="text-lg font-bold text-navy-800">
            My Attempt History ({myAttempts.length})
          </h2>
        </div>

        {myAttempts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            You haven&apos;t completed any mock tests yet as <strong>{currentUser?.displayName}</strong>.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-800 text-white text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Mock Name</th>
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Accuracy</th>
                    <th className="px-4 py-3">Breakdown</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {myAttempts.map((att) => (
                    <tr
                      key={att.id}
                      onClick={() => onViewAttempt(att)}
                      className="hover:bg-navy-50/50 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-semibold text-navy-900">{att.mockTitle}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {new Date(att.date).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-bold text-navy-800 whitespace-nowrap">
                        {att.score} / {att.maxMarks}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                          {att.accuracy}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span className="text-emerald-700 font-semibold">{att.correct}✓</span>{' '}
                        <span className="text-rose-700 font-semibold">{att.incorrect}✗</span>{' '}
                        <span className="text-slate-500">{att.skipped} skip</span>
                      </td>
                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => onViewAttempt(att)}
                          className="text-xs font-semibold text-navy-700 hover:underline mr-2"
                        >
                          Review
                        </button>
                        <button
                          onClick={() => onDeleteAttempt(att)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex align-middle"
                          title="Delete my attempt"
                        >
                          <Trash className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
