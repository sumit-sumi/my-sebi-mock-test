/**
 * Settings Modal
 * - Connect Supabase (Project URL + Anon Key) for real multi-user cloud sync
 * - Optional AI API key configuration (Gemini or OpenAI) stored locally only
 * - Export / Import JSON backup
 */
window.SettingsModal = function SettingsModal({
  aiConfig,
  onSaveAiConfig,
  onSupabaseChanged,
  onDataChanged,
  onClose,
  notify,
}) {
  const { useState, useRef } = React;
  const { X, Check, Download } = window.Icons;

  const currentSupa = window.SebiDataService.getConfig() || {};
  const [supaUrl, setSupaUrl] = useState(currentSupa.url || '');
  const [supaKey, setSupaKey] = useState(currentSupa.anonKey || '');

  const [provider, setProvider] = useState(aiConfig?.provider || 'gemini');
  const [apiKey, setApiKey] = useState(aiConfig?.apiKey || '');
  const [model, setModel] = useState(
    aiConfig?.model || (aiConfig?.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash')
  );
  const importRef = useRef(null);

  async function handleSave(e) {
    e.preventDefault();
    const cfg = { provider, apiKey: apiKey.trim(), model: model.trim() };
    await window.SebiDB.setSetting('ai_config', cfg);
    onSaveAiConfig(cfg);

    const prevUrl = currentSupa.url || '';
    const prevKey = currentSupa.anonKey || '';
    if (supaUrl.trim() !== prevUrl || supaKey.trim() !== prevKey) {
      await window.SebiDataService.configureSupabase(supaUrl, supaKey);
      if (onSupabaseChanged) await onSupabaseChanged();
      notify(
        supaUrl.trim() && supaKey.trim()
          ? 'Supabase connected! Please sign in with your Supabase account.'
          : 'Switched to Local Multi-User Mode.',
        'success'
      );
    } else {
      notify('Settings saved!', 'success');
    }
    onClose();
  }

  async function handleExport() {
    const data = await window.SebiDB.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-sebi-mock-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Backup exported!', 'success');
  }

  async function handleImport(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await window.SebiDB.importBackup(json);
      await onDataChanged();
      notify('Backup restored successfully!', 'success');
    } catch (err) {
      notify(err.message || 'Failed to import backup', 'error');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-fade-in">
        <div className="bg-navy-800 text-white px-5 py-4 flex items-center justify-between sticky top-0">
          <h2 className="text-base font-bold">Settings, Supabase &amp; Backup</h2>
          <button onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {/* Supabase Connection */}
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-emerald-900">
                Supabase Cloud Sync (Multi-User)
              </h3>
              <p className="text-xs text-emerald-800/80 mt-0.5">
                First run <code className="font-mono bg-white/80 px-1 rounded">supabase/schema.sql</code> in your Supabase SQL Editor, then paste your Project URL and Anon Key below. Leave blank to use Local Multi-User Mode.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supabase Project URL
              </label>
              <input
                type="text"
                value={supaUrl}
                onChange={(e) => setSupaUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supabase Anon Public Key
              </label>
              <input
                type="password"
                value={supaKey}
                onChange={(e) => setSupaKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIs..."
                className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white text-sm"
              />
            </div>
          </div>

          {/* Optional AI */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-navy-800">
                Optional AI API Configuration
              </h3>
              <p className="text-xs text-slate-500">
                Only needed if you want AI-generated extra SEBI-style questions.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Provider</label>
                <select
                  value={provider}
                  onChange={(e) => {
                    const p = e.target.value;
                    setProvider(p);
                    setModel(p === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={provider === 'gemini' ? 'AIza...' : 'sk-...'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Backup */}
          <div className="pt-3 border-t border-slate-200">
            <h3 className="text-sm font-bold text-navy-800 mb-2">Local Backup &amp; Restore</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
              >
                <Download className="w-4 h-4" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => importRef.current && importRef.current.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
              >
                Restore JSON
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImport}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Close
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-700 hover:bg-navy-800 text-white text-sm font-semibold"
            >
              <Check className="w-4 h-4" />
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
