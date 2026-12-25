/**
 * Multi-User Shared Library Data Service
 * - Uses Supabase (Auth + PostgreSQL + Storage) when configured.
 * - Falls back seamlessly to Local Multi-User Mode (IndexedDB) so you can
 *   test multiple accounts, shared library, separate attempts & leaderboard immediately.
 */
(function () {
  let supabaseClient = null;
  let activeConfig = null;

  function generateUuid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  async function init() {
    const saved = await window.SebiDB.getSetting('supabase_config', null);
    const url = (saved && saved.url) || (window.SEBI_CONFIG && window.SEBI_CONFIG.SUPABASE_URL) || '';
    const anonKey = (saved && saved.anonKey) || (window.SEBI_CONFIG && window.SEBI_CONFIG.SUPABASE_ANON_KEY) || '';

    // Auto-clear local active user demo flag? No, only used when Supabase is unset.
    if (url && anonKey && window.supabase && window.supabase.createClient) {
      try {
        supabaseClient = window.supabase.createClient(url.trim(), anonKey.trim());
        activeConfig = { url: url.trim(), anonKey: anonKey.trim() };
      } catch (e) {
        console.warn('Supabase init failed, using local mode:', e);
        supabaseClient = null;
        activeConfig = null;
      }
    } else {
      supabaseClient = null;
      activeConfig = null;
    }
    return isCloudMode();
  }

  function isCloudMode() {
    return !!supabaseClient;
  }

  function getConfig() {
    return activeConfig;
  }

  async function configureSupabase(url, anonKey) {
    const cleanUrl = (url || '').trim();
    const cleanKey = (anonKey || '').trim();
    if (!cleanUrl || !cleanKey) {
      await window.SebiDB.setSetting('supabase_config', null);
      supabaseClient = null;
      activeConfig = null;
      return false;
    }
    await window.SebiDB.setSetting('supabase_config', { url: cleanUrl, anonKey: cleanKey });
    return await init();
  }

  // -------------------- AUTHENTICATION --------------------

  async function getLocalUsers() {
    return (await window.SebiDB.getSetting('local_users', [])) || [];
  }

  async function getCurrentUser() {
    if (isCloudMode()) {
      const { data, error } = await supabaseClient.auth.getUser();
      if (error || !data || !data.user) return null;
      const u = data.user;
      const { data: prof } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', u.id)
        .maybeSingle();
      return {
        id: u.id,
        email: u.email,
        displayName: (prof && prof.display_name) || u.user_metadata?.display_name || u.email.split('@')[0],
        role: (prof && prof.role) || 'member',
        mode: 'supabase',
      };
    }

    // Local multi-user mode
    const activeId = await window.SebiDB.getSetting('local_active_user_id', null);
    if (!activeId) return null;
    const users = await getLocalUsers();
    const found = users.find((u) => u.id === activeId);
    return found ? { ...found, mode: 'local' } : null;
  }

  async function signUp({ email, password, displayName }) {
    const name = (displayName || '').trim() || email.split('@')[0];
    if (isCloudMode()) {
      const { data, error } = await supabaseClient.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: name } },
      });
      if (error) throw error;
      if (data.user) {
        await supabaseClient.from('profiles').upsert({
          id: data.user.id,
          display_name: name,
          email: email.trim(),
        });
      }
      return { user: data.user, needsEmailConfirm: !data.session };
    }

    // Local multi-user mode
    const users = await getLocalUsers();
    const cleanEmail = email.trim().toLowerCase();
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('An account with this email already exists locally.');
    }
    const newUser = {
      id: generateUuid(),
      email: cleanEmail,
      displayName: name,
      passwordHash: btoa(password), // demo-only local fallback
      role: 'member',
      createdAt: new Date().toISOString(),
    };
    users.push(newUser);
    await window.SebiDB.setSetting('local_users', users);
    await window.SebiDB.setSetting('local_active_user_id', newUser.id);
    return { user: { ...newUser, mode: 'local' }, needsEmailConfirm: false };
  }

  async function signIn({ email, password }) {
    if (isCloudMode()) {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      return await getCurrentUser();
    }

    // Local multi-user mode
    const users = await getLocalUsers();
    const cleanEmail = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found) throw new Error('Account not found. Please register first.');
    if (found.passwordHash && found.passwordHash !== btoa(password)) {
      throw new Error('Incorrect password.');
    }
    await window.SebiDB.setSetting('local_active_user_id', found.id);
    return { ...found, mode: 'local' };
  }

  async function signOut() {
    if (isCloudMode()) {
      await supabaseClient.auth.signOut();
      return;
    }
    await window.SebiDB.setSetting('local_active_user_id', null);
  }

  async function listLocalUsersForQuickSwitch() {
    if (isCloudMode()) return [];
    const users = await getLocalUsers();
    return users.map(({ passwordHash, ...safe }) => safe);
  }

  async function quickSwitchLocalUser(userId) {
    if (isCloudMode()) return null;
    await window.SebiDB.setSetting('local_active_user_id', userId);
    return await getCurrentUser();
  }

  // -------------------- SHARED LIBRARY DATA LOAD --------------------

  async function loadAllSharedData() {
    if (isCloudMode()) {
      const [fRes, pRes, qRes, mRes, aRes, profRes] = await Promise.all([
        supabaseClient.from('folders').select('*').order('order_index', { ascending: true }),
        supabaseClient.from('pdfs').select('*').order('created_at', { ascending: false }),
        supabaseClient.from('questions').select('*').order('number', { ascending: true }),
        supabaseClient.from('mock_tests').select('*').order('created_at', { ascending: false }),
        supabaseClient.from('mock_attempts').select('*').order('attempted_at', { ascending: false }),
        supabaseClient.from('profiles').select('id, display_name, email, role'),
      ]);

      const profMap = new Map((profRes.data || []).map((p) => [p.id, p]));
      const qByPdf = new Map();
      (qRes.data || []).forEach((q) => {
        if (!qByPdf.has(q.pdf_id)) qByPdf.set(q.pdf_id, []);
        qByPdf.get(q.pdf_id).push({
          id: q.id,
          number: q.number,
          question: q.question_text,
          options: q.options || [],
          correctAnswer: q.correct_answer,
          explanation: q.explanation,
          isAiGenerated: q.is_ai_generated,
        });
      });

      const folders = (fRes.data || []).map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parent_id,
        order: f.order_index,
        createdBy: f.created_by,
        createdAt: new Date(f.created_at).getTime(),
      }));

      const pdfs = (pRes.data || []).map((p) => ({
        id: p.id,
        folderId: p.folder_id,
        name: p.name,
        storagePath: p.storage_path,
        rawText: p.raw_text || '',
        pageCount: p.page_count || 0,
        usedOcr: !!p.used_ocr,
        questions: qByPdf.get(p.id) || [],
        createdBy: p.created_by,
        createdAt: new Date(p.created_at).getTime(),
      }));

      const mocks = (mRes.data || []).map((m) => ({
        id: m.id,
        folderId: m.folder_id,
        title: m.title,
        pdfIds: m.pdf_ids || [],
        questions: m.question_snapshot || [],
        durationMinutes: m.duration_minutes,
        marksPerCorrect: Number(m.marks_per_correct),
        negativeMarks: Number(m.negative_marks),
        createdBy: m.created_by,
        createdAt: new Date(m.created_at).getTime(),
      }));

      const attempts = (aRes.data || []).map((a) => {
        const prof = profMap.get(a.user_id);
        return {
          id: a.id,
          userId: a.user_id,
          userName: (prof && prof.display_name) || 'Unknown User',
          mockId: a.mock_test_id,
          folderId: a.folder_id,
          mockTitle: a.mock_title,
          date: a.attempted_at,
          score: Number(a.score),
          maxMarks: Number(a.max_marks),
          correct: a.correct,
          incorrect: a.incorrect,
          skipped: a.skipped,
          negativeMarks: Number(a.negative_marks),
          accuracy: Number(a.accuracy),
          timeTakenSeconds: a.time_taken_seconds,
          marksPerCorrect: Number(a.marks_per_correct),
          negativeMarksPerWrong: Number(a.negative_marks_per_wrong),
          autoSubmitted: a.auto_submitted,
          questions: (mocks.find((m) => m.id === a.mock_test_id) || {}).questions || [],
          responses: {},
        };
      });

      return { folders, pdfs, mocks, attempts, profiles: profRes.data || [] };
    }

    // Local Multi-User Mode (IndexedDB)
    await window.SebiDB.seedIfEmpty();
    const [folders, pdfs, mocks, attempts, localUsers] = await Promise.all([
      window.SebiDB.getAll('folders'),
      window.SebiDB.getAll('pdfs'),
      window.SebiDB.getAll('mocks'),
      window.SebiDB.getAll('attempts'),
      getLocalUsers(),
    ]);
    const userMap = new Map(localUsers.map((u) => [u.id, u.displayName]));
    const normalizedAttempts = attempts.map((a) => ({
      ...a,
      userName: a.userName || userMap.get(a.userId) || 'Local User',
    }));
    return {
      folders,
      pdfs,
      mocks,
      attempts: normalizedAttempts,
      profiles: localUsers.map((u) => ({ id: u.id, display_name: u.displayName, email: u.email })),
    };
  }

  // -------------------- SHARED CRUD HELPERS --------------------

  async function saveFolder(folder, currentUser) {
    if (isCloudMode()) {
      const payload = {
        id: folder.id && /^[0-9a-f-]{36}$/i.test(folder.id) ? folder.id : generateUuid(),
        name: folder.name,
        parent_id: folder.parentId || null,
        order_index: folder.order || 0,
        created_by: folder.createdBy || (currentUser ? currentUser.id : null),
      };
      const { error } = await supabaseClient.from('folders').upsert(payload);
      if (error) throw error;
      return { ...folder, id: payload.id };
    }
    return await window.SebiDB.putItem('folders', folder);
  }

  async function deleteFolder(folderId) {
    if (isCloudMode()) {
      const { error } = await supabaseClient.from('folders').delete().eq('id', folderId);
      if (error) throw error;
      return;
    }
    await window.SebiDB.deleteFolderCascade(folderId);
  }

  async function savePdf(pdfRecord, currentUser) {
    if (isCloudMode()) {
      const pdfId = pdfRecord.id && /^[0-9a-f-]{36}$/i.test(pdfRecord.id) ? pdfRecord.id : generateUuid();
      let storagePath = pdfRecord.storagePath || null;

      if (pdfRecord.blob) {
        const cleanName = pdfRecord.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        storagePath = `${pdfId}_${cleanName}`;
        await supabaseClient.storage.from('sebi-pdfs').upload(storagePath, pdfRecord.blob, { upsert: true });
      }

      const { error } = await supabaseClient.from('pdfs').upsert({
        id: pdfId,
        folder_id: pdfRecord.folderId || null,
        name: pdfRecord.name,
        storage_path: storagePath,
        raw_text: pdfRecord.rawText || '',
        page_count: pdfRecord.pageCount || 0,
        used_ocr: !!pdfRecord.usedOcr,
        created_by: currentUser ? currentUser.id : null,
      });
      if (error) throw error;

      // Replace questions for this PDF
      await supabaseClient.from('questions').delete().eq('pdf_id', pdfId);
      const qRows = (pdfRecord.questions || []).map((q, idx) => ({
        pdf_id: pdfId,
        number: q.number || idx + 1,
        question_text: q.question,
        options: q.options || [],
        correct_answer: q.correctAnswer || '',
        explanation: q.explanation || '',
        is_ai_generated: !!q.isAiGenerated,
      }));
      if (qRows.length > 0) {
        const { error: qErr } = await supabaseClient.from('questions').insert(qRows);
        if (qErr) throw qErr;
      }
      return { ...pdfRecord, id: pdfId, storagePath };
    }
    return await window.SebiDB.putItem('pdfs', pdfRecord);
  }

  async function deletePdf(pdfId) {
    if (isCloudMode()) {
      const { error } = await supabaseClient.from('pdfs').delete().eq('id', pdfId);
      if (error) throw error;
      return;
    }
    await window.SebiDB.deleteById('pdfs', pdfId);
  }

  async function saveMock(mockRecord, currentUser) {
    if (isCloudMode()) {
      const mockId = mockRecord.id && /^[0-9a-f-]{36}$/i.test(mockRecord.id) ? mockRecord.id : generateUuid();
      const { error } = await supabaseClient.from('mock_tests').upsert({
        id: mockId,
        folder_id: mockRecord.folderId || null,
        title: mockRecord.title,
        pdf_ids: mockRecord.pdfIds || [],
        question_snapshot: mockRecord.questions || [],
        duration_minutes: mockRecord.durationMinutes || 30,
        marks_per_correct: mockRecord.marksPerCorrect || 1,
        negative_marks: mockRecord.negativeMarks || 0.25,
        created_by: currentUser ? currentUser.id : null,
      });
      if (error) throw error;
      return { ...mockRecord, id: mockId };
    }
    return await window.SebiDB.putItem('mocks', mockRecord);
  }

  async function deleteMock(mockId) {
    if (isCloudMode()) {
      const { error } = await supabaseClient.from('mock_tests').delete().eq('id', mockId);
      if (error) throw error;
      return;
    }
    await window.SebiDB.deleteById('mocks', mockId);
  }

  /**
   * ALWAYS creates a NEW attempt record — never overwrites previous attempts!
   */
  async function saveAttempt(attempt, currentUser) {
    const attemptId = generateUuid();
    const enriched = {
      ...attempt,
      id: attemptId,
      userId: currentUser ? currentUser.id : attempt.userId || 'local',
      userName: currentUser ? currentUser.displayName : attempt.userName || 'Student',
      date: attempt.date || new Date().toISOString(),
    };

    if (isCloudMode()) {
      const { error } = await supabaseClient.from('mock_attempts').insert({
        id: attemptId,
        user_id: currentUser.id,
        mock_test_id: attempt.mockId,
        folder_id: attempt.folderId || null,
        mock_title: attempt.mockTitle,
        score: attempt.score,
        max_marks: attempt.maxMarks,
        correct: attempt.correct,
        incorrect: attempt.incorrect,
        skipped: attempt.skipped,
        negative_marks: attempt.negativeMarks,
        accuracy: attempt.accuracy,
        time_taken_seconds: attempt.timeTakenSeconds,
        marks_per_correct: attempt.marksPerCorrect,
        negative_marks_per_wrong: attempt.negativeMarksPerWrong,
        auto_submitted: !!attempt.autoSubmitted,
        attempted_at: enriched.date,
      });
      if (error) throw error;

      // Save per-question responses
      const qResponses = (attempt.questions || []).map((q, idx) => {
        const selected = (attempt.responses?.[idx] || '').toUpperCase();
        const correct = (q.correctAnswer || '').toUpperCase();
        const isSkipped = !selected;
        return {
          attempt_id: attemptId,
          question_id: q.id && /^[0-9a-f-]{36}$/i.test(q.id) ? q.id : null,
          question_index: idx,
          selected_answer: selected,
          correct_answer: correct,
          is_correct: !isSkipped && selected === correct,
          is_skipped: isSkipped,
        };
      });
      if (qResponses.length > 0) {
        const { error: rErr } = await supabaseClient.from('question_responses').insert(qResponses);
        if (rErr) console.warn('Failed saving question responses:', rErr);
      }
      return enriched;
    }

    await window.SebiDB.putItem('attempts', enriched);
    return enriched;
  }

  async function loadAttemptResponses(attempt) {
    if (!isCloudMode()) return attempt;
    if (attempt.responses && Object.keys(attempt.responses).length > 0) return attempt;
    const { data } = await supabaseClient
      .from('question_responses')
      .select('question_index, selected_answer')
      .eq('attempt_id', attempt.id);
    const responses = {};
    (data || []).forEach((row) => {
      if (row.selected_answer) responses[row.question_index] = row.selected_answer;
    });
    return { ...attempt, responses };
  }

  async function deleteAttempt(attemptId) {
    if (isCloudMode()) {
      const { error } = await supabaseClient.from('mock_attempts').delete().eq('id', attemptId);
      if (error) throw error;
      return;
    }
    await window.SebiDB.deleteById('attempts', attemptId);
  }

  window.SebiDataService = {
    generateUuid,
    init,
    isCloudMode,
    getConfig,
    configureSupabase,
    getCurrentUser,
    signUp,
    signIn,
    signOut,
    listLocalUsersForQuickSwitch,
    quickSwitchLocalUser,
    loadAllSharedData,
    saveFolder,
    deleteFolder,
    savePdf,
    deletePdf,
    saveMock,
    deleteMock,
    saveAttempt,
    loadAttemptResponses,
    deleteAttempt,
  };
})();
