/**
 * My Previous Mocks View
 * Displays all completed attempts with name, folder path, date, score,
 * accuracy, correct & incorrect counts. Click any row to open full review.
 */
window.HistoryView = function HistoryView({
  attempts,
  folders,
  onViewAttempt,
  onDeleteAttempt,
  onGoCreateMock,
}) {
  const { Trash, History } = window.Icons;
  const sorted = [...attempts].sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-7 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-800">My Previous Mocks</h1>
          <p className="text-sm text-slate-600">
            Click any completed mock test to revisit its full result and explanations.
          </p>
        </div>
        <button
          onClick={onGoCreateMock}
          className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-semibold shadow-sm"
        >
          + New Mock Test
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
          <History className="w-10 h-10 text-navy-700 mx-auto mb-3 opacity-70" />
          <h2 className="text-lg font-bold text-navy-800">No Completed Mocks Yet</h2>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Once you attempt and submit a mock test, it will appear here automatically.
          </p>
          <button
            onClick={onGoCreateMock}
            className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold"
          >
            Create Your First Mock
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-navy-800 text-white text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Mock Name</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Score</th>
                  <th className="px-4 py-3.5">Accuracy</th>
                  <th className="px-4 py-3.5">Correct / Incorrect</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sorted.map((att) => {
                  const pathLabel = window.SebiDB.getFolderPathLabel(folders, att.folderId);
                  return (
                    <tr
                      key={att.id}
                      onClick={() => onViewAttempt(att)}
                      className="hover:bg-navy-50/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-navy-900">{att.mockTitle}</p>
                        <p className="text-xs text-slate-500 truncate max-w-xs">{pathLabel}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap text-xs">
                        {new Date(att.date).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-navy-800 whitespace-nowrap">
                        {att.score} / {att.maxMarks}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            att.accuracy >= 70
                              ? 'bg-emerald-100 text-emerald-800'
                              : att.accuracy >= 45
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {att.accuracy}%
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold">
                        <span className="text-emerald-700">{att.correct} ✓</span>
                        <span className="text-slate-300 mx-1.5">|</span>
                        <span className="text-rose-700">{att.incorrect} ✗</span>
                        <span className="text-slate-300 mx-1.5">|</span>
                        <span className="text-slate-500">{att.skipped} skip</span>
                      </td>
                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => onViewAttempt(att)}
                          className="text-xs font-semibold text-navy-700 hover:underline mr-3"
                        >
                          Review
                        </button>
                        <button
                          onClick={() => onDeleteAttempt(att)}
                          title="Delete attempt"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex align-middle"
                        >
                          <Trash className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
