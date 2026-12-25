/**
 * Main Application Shell for My SEBI Mock Test
 * Multi-User Shared Library + Separate Mock Attempts + Leaderboard
 * 5 Navigation Tabs: Dashboard | Shared Library | My Mock Tests | Leaderboard | My Performance
 */
const { useState, useEffect, useCallback, useMemo } = React;

function App() {
  const { Home, Folder, ClipboardList, TrendingUp, Settings, BookOpen } = window.Icons;

  const [loading, setLoading] = useState(true);
  const [isCloudMode, setIsCloudMode] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  const [view, setView] = useState('home'); // home | library | mocks | leaderboard | performance | upload | create-mock | exam | result

  const [folders, setFolders] = useState([]);
  const [pdfs, setPdfs] = useState([]);
  const [mocks, setMocks] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [aiConfig, setAiConfig] = useState(null);

  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [contextFolderId, setContextFolderId] = useState(null);
  const [contextPdfId, setContextPdfId] = useState(null);
  const [editingPdf, setEditingPdf] = useState(null);
  const [activeMock, setActiveMock] = useState(null);
  const [pendingStartMock, setPendingStartMock] = useState(null);
  const [customMinutes, setCustomMinutes] = useState(30);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [leaderboardMockId, setLeaderboardMockId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && prev.message === message ? null : prev));
    }, 3800);
  }, []);

  const loadAll = useCallback(async () => {
    const [shared, cfg] = await Promise.all([
      window.SebiDataService.loadAllSharedData(),
      window.SebiDB.getSetting('ai_config', null),
    ]);
    setFolders(shared.folders);
    setPdfs(shared.pdfs);
    setMocks(shared.mocks);
    setAttempts(shared.attempts);
    setAiConfig(cfg);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      await window.SebiDB.openDB();
      const cloud = await window.SebiDataService.init();
      setIsCloudMode(cloud);
      const user = await window.SebiDataService.getCurrentUser();
      setCurrentUser(user);
      if (user) {
        await loadAll();
      }
    } catch (err) {
      console.error(err);
      notify('Error initializing app: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [loadAll, notify]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const myStats = useMemo(() => {
    const mine = attempts.filter((a) => currentUser && a.userId === currentUser.id);
    const avgAccuracy =
      mine.length > 0
        ? (mine.reduce((s, a) => s + Number(a.accuracy || 0), 0) / mine.length).toFixed(1)
        : null;
    return {
      folders: folders.length,
      pdfs: pdfs.length,
      mocks: mocks.length,
      attempts: mine.length,
      avgAccuracy,
    };
  }, [folders, pdfs, mocks, attempts, currentUser]);

  function navigate(nextView) {
    setEditingPdf(null);
    setContextPdfId(null);
    setView(nextView);
    window.scrollTo(0, 0);
  }

  function handleUploadIntoFolder(folderId) {
    setEditingPdf(null);
    setContextFolderId(folderId);
    setView('upload');
    window.scrollTo(0, 0);
  }

  function handleCreateMockInFolder(folderId, pdfId = null) {
    setContextFolderId(folderId);
    setContextPdfId(pdfId);
    setView('create-mock');
    window.scrollTo(0, 0);
  }

  function handleEditPdf(pdf) {
    setEditingPdf(pdf);
    setContextFolderId(pdf.folderId || null);
    setView('upload');
    window.scrollTo(0, 0);
  }

  function handleStartMock(mock) {
    setPendingStartMock(mock);
    setCustomMinutes(mock.durationMinutes || 30);
  }

  function confirmStartMockWithTimer(e) {
    e.preventDefault();
    if (!pendingStartMock) return;
    const mins = Math.max(1, Math.min(300, Number(customMinutes) || pendingStartMock.durationMinutes || 30));
    setActiveMock({ ...pendingStartMock, durationMinutes: mins });
    setPendingStartMock(null);
    setView('exam');
    window.scrollTo(0, 0);
  }

  async function handleViewAttempt(attempt) {
    const hydrated = await window.SebiDataService.loadAttemptResponses(attempt);
    setActiveAttempt(hydrated);
    setView('result');
    window.scrollTo(0, 0);
  }

  async function handleDeleteAttempt(att) {
    if (currentUser && att.userId !== currentUser.id) {
      notify('You can only delete your own attempts.', 'error');
      return;
    }
    if (!window.confirm(`Delete your attempt for "${att.mockTitle}"?`)) return;
    await window.SebiDataService.deleteAttempt(att.id);
    await loadAll();
    notify('Attempt deleted', 'info');
  }

  function handleRetakeFromAttempt(attempt) {
    const existingMock = mocks.find((m) => m.id === attempt.mockId);
    const mockToRun = existingMock || {
      id: attempt.mockId || window.SebiDataService.generateUuid(),
      title: attempt.mockTitle,
      folderId: attempt.folderId || null,
      questions: attempt.questions || [],
      durationMinutes: 30,
      marksPerCorrect: attempt.marksPerCorrect || 1,
      negativeMarks: attempt.negativeMarksPerWrong ?? 0.25,
    };
    handleStartMock(mockToRun);
  }

  async function handleSignOut() {
    await window.SebiDataService.signOut();
    setCurrentUser(null);
    setView('home');
    notify('Signed out', 'info');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-navy-800 font-semibold">
        Loading My SEBI Mock Test...
      </div>
    );
  }

  // Show Login / Register screen when not signed in
  if (!currentUser) {
    return (
      <>
        <window.AuthView
          isCloudMode={isCloudMode}
          onAuthSuccess={async () => {
            const user = await window.SebiDataService.getCurrentUser();
            setCurrentUser(user);
            await loadAll();
            setView('home');
          }}
          onOpenSettings={() => setShowSettings(true)}
          notify={notify}
        />
        {showSettings && (
          <window.SettingsModal
            aiConfig={aiConfig}
            onSaveAiConfig={setAiConfig}
            onSupabaseChanged={bootstrap}
            onDataChanged={loadAll}
            onClose={() => setShowSettings(false)}
            notify={notify}
          />
        )}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white ${
              toast.type === 'error'
                ? 'bg-rose-600'
                : toast.type === 'success'
                ? 'bg-emerald-600'
                : 'bg-navy-800'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  // Exactly 5 Navigation Tabs as requested
  const navItems = [
    { id: 'home', label: 'Dashboard', icon: Home },
    { id: 'library', label: 'Shared Library', icon: Folder },
    { id: 'mocks', label: 'My Mock Tests', icon: ClipboardList },
    { id: 'leaderboard', label: 'Leaderboard', icon: BookOpen },
    { id: 'performance', label: 'My Performance', icon: TrendingUp },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      {view !== 'exam' && (
        <header className="bg-navy-900 text-white shadow-md sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
            <button
              onClick={() => navigate('home')}
              className="flex items-center gap-2.5 text-left shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-saffron-500 text-white font-black text-sm flex items-center justify-center shadow">
                S
              </span>
              <span className="font-bold text-sm sm:text-base tracking-tight hidden sm:inline">
                My SEBI Mock Test
              </span>
            </button>

            <nav className="flex items-center gap-1 overflow-x-auto">
              {navItems.map((item) => {
                const IconComp = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? item.id === 'library'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-white/15 text-white'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <IconComp className="w-4 h-4 shrink-0" />
                    <span className="hidden lg:inline">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden md:flex flex-col items-end leading-tight mr-1">
                <span className="text-xs font-bold text-white">{currentUser.displayName}</span>
                <span className="text-[10px] text-slate-400">
                  {isCloudMode ? 'Supabase' : 'Local Demo'}
                </span>
              </div>
              <button
                onClick={handleSignOut}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
                title="Switch user or sign out"
              >
                Logout
              </button>
              <button
                onClick={() => setShowSettings(true)}
                title="Settings & Supabase"
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {view === 'home' && <window.HomeView onNavigate={(v) => navigate(v === 'history' ? 'mocks' : v)} stats={myStats} />}

        {view === 'library' && (
          <window.LibraryView
            currentUser={currentUser}
            folders={folders}
            pdfs={pdfs}
            mocks={mocks}
            attempts={attempts.filter((a) => a.userId === currentUser.id)}
            selectedFolderId={selectedFolderId}
            onSelectFolder={setSelectedFolderId}
            onRefresh={loadAll}
            onUploadIntoFolder={handleUploadIntoFolder}
            onCreateMockInFolder={handleCreateMockInFolder}
            onEditPdf={handleEditPdf}
            onStartMock={handleStartMock}
            onViewAttempt={handleViewAttempt}
            notify={notify}
          />
        )}

        {view === 'mocks' && (
          <window.MockTestsView
            currentUser={currentUser}
            folders={folders}
            mocks={mocks}
            attempts={attempts}
            onStartMock={handleStartMock}
            onViewAttempt={handleViewAttempt}
            onDeleteAttempt={handleDeleteAttempt}
            onOpenLeaderboardForMock={(mockId) => {
              setLeaderboardMockId(mockId);
              navigate('leaderboard');
            }}
            onGoCreateMock={() => navigate('create-mock')}
          />
        )}

        {view === 'leaderboard' && (
          <window.LeaderboardView
            currentUser={currentUser}
            mocks={mocks}
            attempts={attempts}
            initialMockId={leaderboardMockId}
            onClearInitialMock={() => setLeaderboardMockId(null)}
          />
        )}

        {view === 'performance' && (
          <window.PerformanceView
            currentUser={currentUser}
            folders={folders}
            attempts={attempts}
            onGoCreateMock={() => navigate('create-mock')}
          />
        )}

        {view === 'upload' && (
          <window.UploadPdfView
            currentUser={currentUser}
            folders={folders}
            initialFolderId={contextFolderId}
            editingPdf={editingPdf}
            onSaved={async (savedPdf) => {
              await loadAll();
              setSelectedFolderId(savedPdf.folderId || null);
              setEditingPdf(null);
              setView('library');
            }}
            onCancel={() => navigate(editingPdf ? 'library' : 'home')}
            notify={notify}
          />
        )}

        {view === 'create-mock' && (
          <window.CreateMockView
            currentUser={currentUser}
            folders={folders}
            pdfs={pdfs}
            initialFolderId={contextFolderId}
            initialPdfId={contextPdfId}
            aiConfig={aiConfig}
            onSaveAndStart={async (mock) => {
              await loadAll();
              handleStartMock(mock);
            }}
            onSaveOnly={async (mock) => {
              await loadAll();
              setSelectedFolderId(mock.folderId || null);
              setView('library');
            }}
            onGoUpload={() => navigate('upload')}
            onCancel={() => navigate('mocks')}
            notify={notify}
          />
        )}

        {view === 'exam' && activeMock && (
          <window.ExamView
            mock={activeMock}
            onSubmitComplete={async (rawAttempt) => {
              const saved = await window.SebiDataService.saveAttempt(rawAttempt, currentUser);
              await loadAll();
              setActiveAttempt(saved);
              setView('result');
              window.scrollTo(0, 0);
              notify('Attempt saved separately to your history & leaderboard!', 'success');
            }}
            onExitExam={() => navigate('mocks')}
          />
        )}

        {view === 'result' && activeAttempt && (
          <window.ResultView
            attempt={activeAttempt}
            folders={folders}
            onBack={() => navigate('mocks')}
            onRetake={() => handleRetakeFromAttempt(activeAttempt)}
          />
        )}
      </main>

      {/* Custom Timer Modal before starting any mock */}
      {pendingStartMock && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={confirmStartMockWithTimer}
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-fade-in"
          >
            <div className="bg-navy-800 text-white px-5 py-4">
              <h3 className="text-base font-bold">Set Your Exam Time</h3>
              <p className="text-xs text-slate-300 mt-0.5 truncate">{pendingStartMock.title}</p>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between">
                <span>
                  Questions: <strong>{(pendingStartMock.questions || []).length}</strong>
                </span>
                <span>
                  Marking:{' '}
                  <strong>
                    +{pendingStartMock.marksPerCorrect || 1} / -{pendingStartMock.negativeMarks ?? 0.25}
                  </strong>
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min="1"
                  max="300"
                  autoFocus
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-bold text-navy-900 focus:outline-none focus:ring-2 focus:ring-saffron-500"
                />
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Quick Presets:</p>
                <div className="flex flex-wrap gap-2">
                  {[10, 15, 20, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCustomMinutes(m)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        Number(customMinutes) === m
                          ? 'bg-navy-800 text-white border-navy-800'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingStartMock(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-bold shadow"
                >
                  Start Mock ({Math.max(1, Number(customMinutes) || 30)} min)
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <window.SettingsModal
          aiConfig={aiConfig}
          onSaveAiConfig={setAiConfig}
          onSupabaseChanged={bootstrap}
          onDataChanged={loadAll}
          onClose={() => setShowSettings(false)}
          notify={notify}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white animate-fade-in ${
            toast.type === 'error'
              ? 'bg-rose-600'
              : toast.type === 'success'
              ? 'bg-emerald-600'
              : 'bg-navy-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
