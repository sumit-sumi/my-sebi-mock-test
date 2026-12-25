/**
 * Auth View (Register / Login)
 * Works seamlessly with Supabase Authentication when configured,
 * or Local Multi-User Mode (IndexedDB) for immediate testing with 2+ accounts.
 */
window.AuthView = function AuthView({ isCloudMode, onAuthSuccess, onOpenSettings, notify }) {
  const { useState, useEffect } = React;
  const { Check, Settings } = window.Icons;

  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localUsers, setLocalUsers] = useState([]);

  useEffect(() => {
    if (!isCloudMode) {
      window.SebiDataService.listLocalUsersForQuickSwitch().then(setLocalUsers);
    }
  }, [isCloudMode]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      notify('Please enter both email and password.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (tab === 'register') {
        if (!displayName.trim()) {
          notify('Please enter your display name (e.g., Sumit).', 'error');
          setBusy(false);
          return;
        }
        const res = await window.SebiDataService.signUp({ email, password, displayName });
        if (res.needsEmailConfirm) {
          notify('Account created! Please confirm your email, then log in.', 'info');
          setTab('login');
        } else {
          notify(`Welcome, ${displayName.trim()}!`, 'success');
          onAuthSuccess();
        }
      } else {
        await window.SebiDataService.signIn({ email, password });
        notify('Logged in successfully!', 'success');
        onAuthSuccess();
      }
    } catch (err) {
      notify(err.message || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickSwitch(userId) {
    await window.SebiDataService.quickSwitchLocalUser(userId);
    onAuthSuccess();
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
        {/* Header */}
        <div className="bg-navy-900 text-white px-6 py-6 text-center relative">
          <button
            onClick={onOpenSettings}
            title="Connect Supabase"
            className="absolute top-4 right-4 p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <Settings className="w-4 h-4" />
          </button>
          <div className="w-12 h-12 rounded-xl bg-saffron-500 text-white font-black text-xl flex items-center justify-center mx-auto mb-3 shadow-md">
            S
          </div>
          <h1 className="text-xl font-bold tracking-tight">My SEBI Mock Test</h1>
          <p className="text-xs text-slate-300 mt-1">
            Shared Study Library · Separate Mock Results · Leaderboard
          </p>
          <span
            className={`inline-flex items-center gap-1.5 mt-3 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              isCloudMode
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isCloudMode ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {isCloudMode ? 'Supabase Cloud Connected' : 'Local Multi-User Mode (Demo)'}
          </span>
        </div>

        {/* Form Body */}
        <div className="p-6">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'login' ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'register' ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Display Name / Username
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Sumit"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sumit@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm shadow-md transition-colors disabled:opacity-60"
            >
              {busy ? 'Please wait...' : tab === 'register' ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          {/* Local Mode Quick Switch */}
          {!isCloudMode && localUsers.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-500 mb-2">Quick Switch Local Account:</p>
              <div className="flex flex-wrap gap-2">
                {localUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleQuickSwitch(u.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-semibold border border-navy-100"
                  >
                    <Check className="w-3 h-3 text-emerald-600" />
                    {u.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isCloudMode && (
            <p className="text-[11px] text-slate-500 text-center mt-4 leading-relaxed">
              Testing locally? Register multiple accounts (e.g. Sumit &amp; User 2) to test the shared library &amp; separate leaderboard. Click the gear icon above to connect your Supabase project for real cloud sync.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
