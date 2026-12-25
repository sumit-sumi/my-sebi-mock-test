/**
 * Home Dashboard - Clean 4-card layout (Upload PDF, Create Mock Test,
 * My Previous Mocks, Performance History) + My Library access strip
 */
window.HomeView = function HomeView({ onNavigate, stats }) {
  const { Upload, ClipboardList, History, TrendingUp, Folder } = window.Icons;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-7">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-800 tracking-tight">
            My SEBI Mock Test
          </h1>
          <p className="text-slate-600 mt-1 text-sm sm:text-base">
            Personal SEBI Grade A preparation — PDF extraction, chapter library, timed mocks &amp; analysis.
          </p>
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 self-start sm:self-auto">
          Saved locally in browser
        </span>
      </div>

      {/* Main 4 Dashboard Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {/* Card 1: Upload PDF (Navy) */}
        <button
          onClick={() => onNavigate('upload')}
          className="group text-left rounded-2xl p-6 sm:p-7 bg-gradient-to-br from-navy-700 to-navy-900 text-white shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-navy-700"
        >
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <Upload className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Upload PDF</h2>
          <p className="text-slate-200 text-sm mt-1">
            Extract questions, answer key &amp; explanations (OCR supported)
          </p>
        </button>

        {/* Card 2: Create Mock Test (Orange) */}
        <button
          onClick={() => onNavigate('create-mock')}
          className="group text-left rounded-2xl p-6 sm:p-7 bg-gradient-to-br from-saffron-400 to-saffron-600 text-white shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-saffron-500"
        >
          <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <ClipboardList className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Create Mock Test</h2>
          <p className="text-orange-50 text-sm mt-1">
            Configure questions, timer, marking &amp; start exam
          </p>
        </button>

        {/* Card 3: My Previous Mocks */}
        <button
          onClick={() => onNavigate('history')}
          className="group text-left rounded-2xl p-6 sm:p-7 bg-white border border-slate-200 text-navy-800 shadow-sm hover:shadow-md hover:border-navy-600/40 hover:-translate-y-0.5 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-navy-600"
        >
          <div className="w-11 h-11 rounded-xl bg-navy-50 text-navy-700 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <History className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">My Previous Mocks</h2>
          <p className="text-slate-600 text-sm mt-1">
            Revisit completed tests, scores &amp; detailed explanations
          </p>
          {stats.attempts > 0 && (
            <span className="inline-block mt-3 text-xs font-semibold text-navy-700 bg-navy-50 px-2.5 py-0.5 rounded-full">
              {stats.attempts} {stats.attempts === 1 ? 'attempt' : 'attempts'} saved
            </span>
          )}
        </button>

        {/* Card 4: Performance History */}
        <button
          onClick={() => onNavigate('performance')}
          className="group text-left rounded-2xl p-6 sm:p-7 bg-white border border-slate-200 text-navy-800 shadow-sm hover:shadow-md hover:border-saffron-500/50 hover:-translate-y-0.5 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-saffron-500"
        >
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-saffron-600 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <TrendingUp className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Performance History</h2>
          <p className="text-slate-600 text-sm mt-1">
            Track your mock scores and accuracy trend over time
          </p>
          {stats.avgAccuracy !== null && (
            <span className="inline-block mt-3 text-xs font-semibold text-saffron-600 bg-orange-50 px-2.5 py-0.5 rounded-full">
              Avg accuracy: {stats.avgAccuracy}%
            </span>
          )}
        </button>
      </div>

      {/* My Library Banner */}
      <button
        onClick={() => onNavigate('library')}
        className="mt-6 w-full text-left rounded-2xl p-5 sm:p-6 bg-[#0d1117] hover:bg-[#161b22] border border-[#30363d] text-white shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Folder className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold">My Library</h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Folders &amp; Chapters
              </span>
            </div>
            <p className="text-slate-400 text-sm mt-0.5">
              Organise subjects, chapters, uploaded PDFs &amp; mock tests with drag-and-drop folders.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-300 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-[#21262d] border border-[#30363d]">
            <span className="font-bold text-amber-400">{stats.folders}</span> folders
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#21262d] border border-[#30363d]">
            <span className="font-bold text-rose-400">{stats.pdfs}</span> PDFs
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#21262d] border border-[#30363d]">
            <span className="font-bold text-emerald-400">{stats.mocks}</span> mocks
          </div>
        </div>
      </button>
    </div>
  );
};
