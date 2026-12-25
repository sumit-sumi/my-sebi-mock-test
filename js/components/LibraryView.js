/**
 * My Library - Dark-themed folder & chapter management system
 * Supports unlimited nesting, numbered list, expand/collapse tree,
 * breadcrumb navigation, Back button, drag-and-drop + Move modal,
 * direct Upload PDF and Create Mock inside any folder.
 */
window.LibraryView = function LibraryView({
  currentUser,
  folders,
  pdfs,
  mocks,
  attempts,
  selectedFolderId,
  onSelectFolder,
  onRefresh,
  onUploadIntoFolder,
  onCreateMockInFolder,
  onEditPdf,
  onStartMock,
  onViewAttempt,
  notify,
}) {
  const { useState, useMemo } = React;
  const {
    Folder,
    FolderOpen,
    FolderPlus,
    Upload,
    ClipboardList,
    ChevronRight,
    ChevronDown,
    ArrowLeft,
    FilePdf,
    Download,
    Edit,
    Trash,
    Move,
    Play,
    X,
  } = window.Icons;

  const [expandedIds, setExpandedIds] = useState(() => {
    const init = {};
    folders.filter((f) => !f.parentId).forEach((f) => (init[f.id] = true));
    return init;
  });

  // Inline create / rename modals
  const [createModal, setCreateModal] = useState(null); // { parentId, titleLabel }
  const [folderNameInput, setFolderNameInput] = useState('');
  const [renameTarget, setRenameTarget] = useState(null); // { type: 'folder'|'mock'|'pdf', item }
  const [renameInput, setRenameInput] = useState('');
  const [moveTarget, setMoveTarget] = useState(null); // { type, item }
  const [moveDestId, setMoveDestId] = useState('__ROOT__');

  // Drag-and-drop state
  const [dragPayload, setDragPayload] = useState(null); // { type: 'folder'|'pdf'|'mock', id }
  const [dropHoverId, setDropHoverId] = useState(null);

  const currentFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) || null,
    [folders, selectedFolderId]
  );

  const breadcrumb = useMemo(
    () => window.SebiDB.getFolderPath(folders, selectedFolderId),
    [folders, selectedFolderId]
  );

  const childFolders = useMemo(
    () =>
      folders
        .filter((f) => (f.parentId || null) === (selectedFolderId || null))
        .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name)),
    [folders, selectedFolderId]
  );

  const currentPdfs = useMemo(
    () =>
      pdfs
        .filter((p) => (p.folderId || null) === (selectedFolderId || null))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [pdfs, selectedFolderId]
  );

  const currentMocks = useMemo(
    () =>
      mocks
        .filter((m) => (m.folderId || null) === (selectedFolderId || null))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [mocks, selectedFolderId]
  );

  function countItemsRecursive(folderId) {
    const desc = new Set(window.SebiDB.getDescendantFolderIds(folders, folderId));
    const subCount = folders.filter((f) => f.parentId === folderId).length;
    const pdfCount = pdfs.filter((p) => desc.has(p.folderId)).length;
    const mockCount = mocks.filter((m) => desc.has(m.folderId)).length;
    return { subCount, pdfCount, mockCount };
  }

  function toggleExpand(folderId, e) {
    if (e) e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  }

  function openFolder(folderId) {
    onSelectFolder(folderId);
    if (folderId) {
      setExpandedIds((prev) => ({ ...prev, [folderId]: true }));
    }
  }

  function goBack() {
    if (!currentFolder) return;
    onSelectFolder(currentFolder.parentId || null);
  }

  // Create Folder / Subfolder
  function openCreateModal(parentId, titleLabel) {
    setFolderNameInput('');
    setCreateModal({ parentId: parentId || null, titleLabel });
  }

  async function submitCreateFolder(e) {
    e.preventDefault();
    const name = folderNameInput.trim();
    if (!name) return;
    const siblings = folders.filter((f) => (f.parentId || null) === (createModal.parentId || null));
    const newFolder = {
      id: window.SebiDataService.generateUuid(),
      name,
      parentId: createModal.parentId || null,
      order: siblings.length,
      createdAt: Date.now(),
    };
    await window.SebiDataService.saveFolder(newFolder, currentUser);
    if (createModal.parentId) {
      setExpandedIds((prev) => ({ ...prev, [createModal.parentId]: true }));
    }
    setCreateModal(null);
    setFolderNameInput('');
    await onRefresh();
    notify(`Folder "${name}" created`, 'success');
  }

  // Rename
  function openRename(type, item) {
    setRenameTarget({ type, item });
    setRenameInput(item.name || item.title || '');
  }

  async function submitRename(e) {
    e.preventDefault();
    const name = renameInput.trim();
    if (!name || !renameTarget) return;
    const { type, item } = renameTarget;
    if (type === 'folder') {
      await window.SebiDataService.saveFolder({ ...item, name }, currentUser);
    } else if (type === 'pdf') {
      await window.SebiDataService.savePdf({ ...item, name }, currentUser);
    } else if (type === 'mock') {
      await window.SebiDataService.saveMock({ ...item, title: name }, currentUser);
    }
    setRenameTarget(null);
    await onRefresh();
    notify('Renamed successfully', 'success');
  }

  // Delete
  async function handleDeleteFolder(folder) {
    const counts = countItemsRecursive(folder.id);
    const extra =
      counts.subCount || counts.pdfCount || counts.mockCount
        ? `\n\nThis will also delete all subfolders, ${counts.pdfCount} PDF(s), and ${counts.mockCount} mock test(s) inside it.`
        : '';
    if (!window.confirm(`Delete folder "${folder.name}"?${extra}`)) return;
    await window.SebiDataService.deleteFolder(folder.id);
    if (selectedFolderId === folder.id) {
      onSelectFolder(folder.parentId || null);
    }
    await onRefresh();
    notify(`Deleted "${folder.name}"`, 'info');
  }

  async function handleDeletePdf(pdf) {
    if (!window.confirm(`Delete "${pdf.name}" and its extracted questions?`)) return;
    await window.SebiDataService.deletePdf(pdf.id);
    await onRefresh();
    notify(`Deleted "${pdf.name}"`, 'info');
  }

  async function handleDeleteMock(mock) {
    if (!window.confirm(`Delete mock test "${mock.title}"?`)) return;
    await window.SebiDataService.deleteMock(mock.id);
    await onRefresh();
    notify(`Deleted "${mock.title}"`, 'info');
  }

  function handleDownloadPdf(pdf) {
    if (!pdf.blob) {
      notify('Original PDF file is not stored for this entry.', 'error');
      return;
    }
    const url = URL.createObjectURL(pdf.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdf.name.endsWith('.pdf') ? pdf.name : `${pdf.name}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Move Logic (shared by Drag-and-Drop and Move Modal)
  async function moveItemToFolder(type, itemId, targetFolderId) {
    const destId = targetFolderId || null;
    if (type === 'folder') {
      const folder = folders.find((f) => f.id === itemId);
      if (!folder || (folder.parentId || null) === destId) return;
      if (destId) {
        const descendants = window.SebiDB.getDescendantFolderIds(folders, folder.id);
        if (descendants.includes(destId)) {
          notify('Cannot move a folder into itself or its own subfolder.', 'error');
          return;
        }
      }
      await window.SebiDataService.saveFolder({ ...folder, parentId: destId }, currentUser);
      if (destId) setExpandedIds((prev) => ({ ...prev, [destId]: true }));
      await onRefresh();
      notify(`Moved "${folder.name}"`, 'success');
    } else if (type === 'pdf') {
      const pdf = pdfs.find((p) => p.id === itemId);
      if (!pdf || (pdf.folderId || null) === destId) return;
      await window.SebiDataService.savePdf({ ...pdf, folderId: destId }, currentUser);
      await onRefresh();
      notify(`Moved "${pdf.name}"`, 'success');
    } else if (type === 'mock') {
      const mock = mocks.find((m) => m.id === itemId);
      if (!mock || (mock.folderId || null) === destId) return;
      await window.SebiDataService.saveMock({ ...mock, folderId: destId }, currentUser);
      await onRefresh();
      notify(`Moved "${mock.title}"`, 'success');
    }
  }

  function openMoveModal(type, item) {
    setMoveTarget({ type, item });
    setMoveDestId(item.parentId || item.folderId || '__ROOT__');
  }

  async function submitMove(e) {
    e.preventDefault();
    if (!moveTarget) return;
    const dest = moveDestId === '__ROOT__' ? null : moveDestId;
    await moveItemToFolder(moveTarget.type, moveTarget.item.id, dest);
    setMoveTarget(null);
  }

  // Drag & Drop handlers
  function onDragStart(e, type, id) {
    setDragPayload({ type, id });
    e.dataTransfer.setData('text/plain', JSON.stringify({ type, id }));
    e.dataTransfer.effectAllowed = 'move';
  }

  function onDragOverFolder(e, folderKey) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropHoverId !== folderKey) setDropHoverId(folderKey);
  }

  async function onDropOnFolder(e, targetFolderId) {
    e.preventDefault();
    e.stopPropagation();
    setDropHoverId(null);
    let payload = dragPayload;
    if (!payload) {
      try {
        payload = JSON.parse(e.dataTransfer.getData('text/plain'));
      } catch (_) {}
    }
    setDragPayload(null);
    if (!payload) return;
    await moveItemToFolder(payload.type, payload.id, targetFolderId);
  }

  // Recursive left sidebar tree
  function renderTree(parentId = null, depth = 0) {
    const items = folders
      .filter((f) => (f.parentId || null) === parentId)
      .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));

    return items.map((folder) => {
      const hasChildren = folders.some((f) => f.parentId === folder.id);
      const isExpanded = !!expandedIds[folder.id];
      const isSelected = selectedFolderId === folder.id;
      const isDropHover = dropHoverId === folder.id;

      return (
        <div key={folder.id}>
          <div
            draggable
            onDragStart={(e) => onDragStart(e, 'folder', folder.id)}
            onDragOver={(e) => onDragOverFolder(e, folder.id)}
            onDragLeave={() => setDropHoverId(null)}
            onDrop={(e) => onDropOnFolder(e, folder.id)}
            onClick={() => openFolder(folder.id)}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className={`flex items-center gap-1.5 py-1.5 pr-2 rounded-lg cursor-pointer text-sm transition-colors ${
              isSelected
                ? 'bg-amber-500/15 text-amber-300 font-semibold'
                : 'text-slate-300 hover:bg-[#21262d]'
            } ${isDropHover ? 'drop-target-active' : ''}`}
          >
            <button
              type="button"
              onClick={(e) => toggleExpand(folder.id, e)}
              className={`p-0.5 rounded hover:bg-white/10 ${hasChildren ? 'visible' : 'invisible'}`}
              title={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>
            {isExpanded && hasChildren ? (
              <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className="truncate">{folder.name}</span>
          </div>
          {hasChildren && isExpanded && <div>{renderTree(folder.id, depth + 1)}</div>}
        </div>
      );
    });
  }

  // Filter out invalid destinations for move modal
  const moveOptions = useMemo(() => {
    if (!moveTarget) return [];
    const blocked =
      moveTarget.type === 'folder'
        ? new Set(window.SebiDB.getDescendantFolderIds(folders, moveTarget.item.id))
        : new Set();
    return folders
      .filter((f) => !blocked.has(f.id))
      .map((f) => ({ id: f.id, label: window.SebiDB.getFolderPathLabel(folders, f.id) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [moveTarget, folders]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#0d1117] text-slate-100 animate-fade-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Top Library Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#30363d]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white tracking-tight">My Library</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-medium">
                IndexedDB Saved
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Click any folder to open it. Drag and drop folders, PDFs, or mock tests to organise.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => openCreateModal(null, 'Create Main Folder')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-sm font-medium text-white transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-amber-400" />
              New Main Folder
            </button>
            <button
              onClick={() => openCreateModal(selectedFolderId || null, currentFolder ? `Create Subfolder in "${currentFolder.name}"` : 'Create Folder')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-sm font-medium text-white transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-emerald-400" />
              New Subfolder
            </button>
            <button
              onClick={() => onUploadIntoFolder(selectedFolderId || null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-navy-600 hover:bg-navy-700 text-sm font-medium text-white transition-colors"
            >
              <Upload className="w-4 h-4" />
              Upload PDF
            </button>
            <button
              onClick={() => onCreateMockInFolder(selectedFolderId || null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-saffron-500 hover:bg-saffron-600 text-sm font-medium text-white transition-colors"
            >
              <ClipboardList className="w-4 h-4" />
              Create Mock
            </button>
          </div>
        </div>

        {/* Layout: Sidebar Tree + Main Folder View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
          {/* Left Tree Panel */}
          <aside className="lg:col-span-3 bg-[#161b22] border border-[#30363d] rounded-xl p-3 max-h-[70vh] overflow-y-auto library-scroll">
            <div
              onDragOver={(e) => onDragOverFolder(e, '__ROOT__')}
              onDragLeave={() => setDropHoverId(null)}
              onDrop={(e) => onDropOnFolder(e, null)}
              onClick={() => openFolder(null)}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-sm font-semibold mb-1.5 ${
                selectedFolderId === null
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'text-slate-200 hover:bg-[#21262d]'
              } ${dropHoverId === '__ROOT__' ? 'drop-target-active' : ''}`}
            >
              <FolderOpen className="w-4 h-4 text-amber-400" />
              <span>All Folders (Root)</span>
            </div>
            <div className="space-y-0.5">{renderTree(null, 0)}</div>
          </aside>

          {/* Right Main Content */}
          <section className="lg:col-span-9 space-y-5">
            {/* Breadcrumb & Back button */}
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl px-4 py-3 flex flex-wrap items-center gap-2">
              <button
                onClick={goBack}
                disabled={!currentFolder}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  currentFolder
                    ? 'bg-[#21262d] hover:bg-[#30363d] border-[#30363d] text-white'
                    : 'bg-[#161b22] border-[#21262d] text-slate-600 cursor-not-allowed'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>

              <div className="h-5 w-px bg-[#30363d] mx-1 hidden sm:block" />

              <nav className="flex flex-wrap items-center gap-1 text-sm">
                <button
                  onDragOver={(e) => onDragOverFolder(e, 'bc___ROOT__')}
                  onDragLeave={() => setDropHoverId(null)}
                  onDrop={(e) => onDropOnFolder(e, null)}
                  onClick={() => openFolder(null)}
                  className={`px-2 py-1 rounded hover:bg-[#21262d] transition-colors ${
                    !currentFolder ? 'text-amber-300 font-semibold' : 'text-slate-300'
                  } ${dropHoverId === 'bc___ROOT__' ? 'drop-target-active' : ''}`}
                >
                  My Library
                </button>
                {breadcrumb.map((bc, idx) => (
                  <React.Fragment key={bc.id}>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    <button
                      onDragOver={(e) => onDragOverFolder(e, `bc_${bc.id}`)}
                      onDragLeave={() => setDropHoverId(null)}
                      onDrop={(e) => onDropOnFolder(e, bc.id)}
                      onClick={() => openFolder(bc.id)}
                      className={`px-2 py-1 rounded hover:bg-[#21262d] transition-colors ${
                        idx === breadcrumb.length - 1
                          ? 'text-amber-300 font-semibold'
                          : 'text-slate-300'
                      } ${dropHoverId === `bc_${bc.id}` ? 'drop-target-active' : ''}`}
                    >
                      {bc.name}
                    </button>
                  </React.Fragment>
                ))}
              </nav>
            </div>

            {/* Clean single empty state when a folder has no folders, PDFs, or mocks */}
            {childFolders.length === 0 && currentPdfs.length === 0 && currentMocks.length === 0 && (
              <div className="bg-[#161b22] border border-[#30363d] rounded-xl px-6 py-10 text-center text-sm text-slate-400">
                This folder is empty. Use the buttons at the top to add a subfolder, upload a PDF, or create a mock test.
              </div>
            )}

            {/* Folders List (only shown when subfolders exist) */}
            {childFolders.length > 0 && (
            <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#30363d] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Folder className="w-4 h-4 text-amber-400" />
                  Folders ({childFolders.length})
                </h2>
              </div>

              <div className="divide-y divide-[#21262d]">
                  {childFolders.map((folder, index) => {
                    const c = countItemsRecursive(folder.id);
                    const isDrop = dropHoverId === `row_${folder.id}`;
                    return (
                      <div
                        key={folder.id}
                        draggable
                        onDragStart={(e) => onDragStart(e, 'folder', folder.id)}
                        onDragOver={(e) => onDragOverFolder(e, `row_${folder.id}`)}
                        onDragLeave={() => setDropHoverId(null)}
                        onDrop={(e) => onDropOnFolder(e, folder.id)}
                        onClick={() => openFolder(folder.id)}
                        className={`flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#1f2630] cursor-pointer transition-colors ${
                          isDrop ? 'drop-target-active' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 text-right text-xs font-mono text-slate-500 shrink-0">
                            {index + 1}.
                          </span>
                          <Folder className="w-5 h-5 text-amber-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium text-white truncate">{folder.name}</p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {c.subCount} folder{c.subCount === 1 ? '' : 's'} · {c.pdfCount} PDF
                              {c.pdfCount === 1 ? '' : 's'} · {c.mockCount} mock
                              {c.mockCount === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => openRename('folder', folder)}
                            title="Rename folder"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openMoveModal('folder', folder)}
                            title="Move folder"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                          >
                            <Move className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteFolder(folder)}
                            title="Delete folder"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
            </div>
            )}

            {/* Uploaded PDFs (only shown when PDFs exist in this folder) */}
            {currentPdfs.length > 0 && (
              <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#30363d] flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <FilePdf className="w-4 h-4 text-rose-400" />
                    Uploaded PDFs ({currentPdfs.length})
                  </h2>
                </div>

                <div className="divide-y divide-[#21262d]">
                    {currentPdfs.map((pdf) => (
                      <div
                        key={pdf.id}
                        draggable
                        onDragStart={(e) => onDragStart(e, 'pdf', pdf.id)}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#1f2630] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
                            PDF
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-white truncate">{pdf.name}</p>
                            <p className="text-xs text-slate-400">
                              {pdf.questions ? pdf.questions.length : 0} questions extracted
                              {pdf.pageCount ? ` · ${pdf.pageCount} pages` : ''}
                              {pdf.usedOcr ? ' · OCR' : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => onCreateMockInFolder(selectedFolderId || null, pdf.id)}
                            className="px-2.5 py-1 rounded-lg bg-saffron-500/20 hover:bg-saffron-500/30 text-saffron-400 text-xs font-semibold border border-saffron-500/30"
                          >
                            Create Mock
                          </button>
                          <button
                            onClick={() => onEditPdf(pdf)}
                            title="Preview / edit extracted questions"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {pdf.blob && (
                            <button
                              onClick={() => handleDownloadPdf(pdf)}
                              title="Download PDF"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => openMoveModal('pdf', pdf)}
                            title="Move PDF"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                          >
                            <Move className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeletePdf(pdf)}
                            title="Delete PDF"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
              </div>
            )}

            {/* Mock Tests (only shown when mocks exist in this folder) */}
            {currentMocks.length > 0 && (
              <div className="bg-[#161b22] border border-[#30363d] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#30363d] flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-emerald-400" />
                    Mock Tests ({currentMocks.length})
                  </h2>
                </div>

                <div className="divide-y divide-[#21262d]">
                    {currentMocks.map((mock) => {
                      const mockAttempts = attempts
                        .filter((a) => a.mockId === mock.id)
                        .sort((a, b) => new Date(b.date) - new Date(a.date));
                      const latest = mockAttempts[0];

                      return (
                        <div
                          key={mock.id}
                          draggable
                          onDragStart={(e) => onDragStart(e, 'mock', mock.id)}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#1f2630] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                              <ClipboardList className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-white truncate">{mock.title}</p>
                              <p className="text-xs text-slate-400 mt-0.5">
                                {mock.questions.length} Qs · {mock.durationMinutes} min · +{mock.marksPerCorrect} / -{mock.negativeMarks}
                                {latest && (
                                  <span className="text-emerald-400 ml-2 font-medium">
                                    Last: {latest.score}/{latest.maxMarks} ({latest.accuracy}%)
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => onStartMock(mock)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                            >
                              <Play className="w-3 h-3" />
                              Start
                            </button>
                            {latest && (
                              <button
                                onClick={() => onViewAttempt(latest)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-slate-200 border border-[#30363d] text-xs font-medium"
                              >
                                Result
                              </button>
                            )}
                            <button
                              onClick={() => openRename('mock', mock)}
                              title="Rename mock"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openMoveModal('mock', mock)}
                              title="Move mock"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#30363d]"
                            >
                              <Move className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteMock(mock)}
                              title="Delete mock"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Create Folder Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={submitCreateFolder}
            className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-md p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">{createModal.titleLabel}</h3>
              <button type="button" onClick={() => setCreateModal(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              placeholder="e.g., Chapter 5 – Corporate Governance"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-[#21262d]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={submitRename}
            className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-md p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">Rename {renameTarget.type}</h3>
              <button type="button" onClick={() => setRenameTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-white focus:outline-none focus:border-amber-400"
            />
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-[#21262d]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-saffron-500 hover:bg-saffron-400 text-white"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={submitMove}
            className="bg-[#161b22] border border-[#30363d] rounded-xl w-full max-w-md p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">
                Move "{moveTarget.item.name || moveTarget.item.title}"
              </h3>
              <button type="button" onClick={() => setMoveTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block text-xs text-slate-400 mb-2">Destination Folder</label>
            <select
              value={moveDestId}
              onChange={(e) => setMoveDestId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-white text-sm focus:outline-none focus:border-amber-400"
            >
              <option value="__ROOT__">My Library (Root)</option>
              {moveOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setMoveTarget(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-[#21262d]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                Move Here
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
