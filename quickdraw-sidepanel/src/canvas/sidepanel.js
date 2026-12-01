(() => {
  'use strict';

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const clone = globalThis.QDCore.clone;
  const newId = () => globalThis.QDCore.newId('e');
  const MAX_AI_OUTPUT_IMAGES = Number(globalThis.QuickdrawAI?.MAX_INPUT_IMAGES || 4);
  const DEFAULT_ZOOM = .5;
  const SHAPE_PRESETS = Object.freeze({
    blue:{type:'rect',color:'#85b8fa'},
    purple:{type:'rect',color:'#aa96f5'},
    pink:{type:'rect',color:'#e89beb'},
    orange:{type:'rect',color:'#ffb47f'},
    'solid-rect':{type:'rect',color:'#2B2B2B',fillOpacity:1,stroke:'none'}
  });
  const COLOR_PALETTES = [
    { name:'多巴胺', colors:['#A785FE','#FF7BB5','#F73A2C','#FF7131','#FEE717','#557EF2','#45B4FC','#03BF61','#DDF977','#2B2B2B','#F2F2F2'] },
    { name:'浅霏', colors:['#E3ECB3','#E9E9CF','#E9F2FB','#D8ECEA','#FDE9EA','#E8EAF6','#F9EEF6','#E2D9EC','#FBFBDD','#FFF5E1','#D2E4F5'] },
    { name:'糖果', colors:['#E4465E','#EF6F8C','#FE8F00','#FFEB17','#BDCB22','#5DC6C3','#6B9ACE','#AAABC4','#B7D0EA','#E3BEA4','#F0EFEB'] },
    { name:'国风', colors:['#326257','#1F9B90','#E70500','#C25B58','#F6C12C','#6C5CE8','#1A4F98','#6B9ACE','#0D1219','#DEDEDE','#FAFAFA'] },
    { name:'复古', colors:['#CE0000','#A0522D','#D4B87A','#4A6741','#5FB3B3','#234497','#7E6BB8','#F0E68C','#2B2B2B','#C0C0C0','#F5EDE2'] },
    { name:'莫兰迪', colors:['#4A4B7B','#8E86C2','#881A1F','#DB5476','#DD793E','#C4A37E','#98AA72','#F9DF9D','#1D1D1D','#EDF1F4','#FAFAFA'] }
  ];

  class QuickdrawBoard {
    constructor() {
      this.app = $('#app');
      this.container = $('#canvas-container');
      this.gridCanvas = $('#grid-canvas');
      this.paintCanvas = $('#paint-canvas');
      this.gridCtx = this.gridCanvas.getContext('2d');
      this.ctx = this.paintCanvas.getContext('2d');

      this.elements = [];
      this.groups = [];
      this.imageCache = new Map();
      this.currentTool = 'select';
      this.currentShape = 'rect';
      this.currentShapePreset = null;
      this.currentCornerSize = 'M';
      this.currentColor = '#2B2B2B';
      this.currentFillColor = this.currentColor;
      this.currentStrokeColor = this.currentColor;
      this.currentTextSize = 28;
      this.currentArrowHeadSize = 'M';
      this.sizeControlMode = 'text';
      this.wheelZoomLocked = false;
      this.currentSize = 3;
      this.currentDash = 'solid';
      this.currentFill = 'none';
      this.currentStroke = 'solid';
      this.currentOpacity = 1;
      this.currentMindStyle = 'rounded';
      this.gridType = 'lines';
      this.theme = 'light';
      this.colorPaletteIndex = 0;

      this.scale = DEFAULT_ZOOM;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = window.devicePixelRatio || 1;

      this.selectedElement = null;
      this.selectedElements = [];
      this.currentElement = null;
      this.isMarqueeSelecting = false;
      this.marqueeStart = null;
      this.marqueeRect = null;
      this.marqueeBase = [];
      this.marqueeAdditive = false;
      this.pointerDown = false;
      this.isPanning = false;
      this.isDragging = false;
      this.isResizing = false;
      this.resizeHandle = null;
      this.dragStart = null;
      this.dragOrigin = null;
      this.altDuplicatePending = false;
      this.dragHasMoved = false;
      this.panStart = null;
      this.panPointerId = null;
      this.interactionPointerId = null;
      this.cropTarget = null;
      this.cropStart = null;
      this.cropRect = null;
      this.cropSession = 0;
      this.watermarkTarget = null;
      this.watermarkStart = null;
      this.watermarkRect = null;
      this.watermarkSession = 0;
      this.watermarkRemovalInProgress = false;
      this.openCvSandbox = null;
      this.openCvSandboxReadyPromise = null;
      this.resizeStart = null;
      this.eraserChanged = false;
      this.spaceDown = false;
      this.penDraft = null;
      this.penDrag = null;
      this.penEdit = null;
      this.rotationDrag = null;
      this.textDraft = null;
      this.editingBusy = false;
      this.cropRatio = 0;
      this.mindLinkDraft = null;
      this.mindEdgePointDrag = null;
      this.arrowCurveDrag = null;
      this.arrowPointDrag = null;
      this.contextMindNode = null;

      this.history = [];
      this.redos = [];
      this.saveTimer = null;
      this.currentFileId = null;
      this.fileIndex = null;
      this.store = new QuickdrawStorage();
      this.aiTaskStore = globalThis.QuickdrawAITaskStore ? new globalThis.QuickdrawAITaskStore() : null;
      this.aiTasks = [];
      this.aiProvider = 'gpt';
      this.aiDiagramType = 'flowchart';
      this.aiImporting = new Set();
      this.aiTaskReceipts = new Map();
      this.aiSubmitBusy = false;
      this.aiCurrentTaskId = null;
      this.aiProgressTask = null;
      this.aiDismissedTaskIds = new Set();
      this.aiDialogMode = 'mindmap';
      this.aiImageSelection = null;
      this.aiBoardEpoch = 0;
      this.boardLoading = false;
      this.instanceId = globalThis.QDCore.newId('i');
      this.documentRevision = 0;
      this.saveQueue = Promise.resolve();
      this.assetGcQueue = Promise.resolve();
      this.lastAssetGcAt = 0;
      this.dirty = false;
      this.windowId = null;
      this.snapToGrid = true;
      this.exporting = false;
      this.renderFrame = null;
      this.gridRenderKey = '';
      this.spatialIndex = new Map();
      this.spatialDirty = true;
      this.EXPORT_DIRECTORY_KEY = 'quickdraw-export-directory';
      this.koukoutuClient = new globalThis.QuickdrawKoukoutuClient();
      this.backgroundRemovalInProgress = false;

      this.init();
    }

    async init() {
      this.setupUI();
      this.setupAIUI();
      this.setupEditingUI();
      this.setupEvents();
      this.resizeCanvas();
      await this.initPersistence();
      await this.syncExportDirectoryUI();
      await this.initWindowContext();
      this.setupImageHandlers();
      await this.checkPendingCapture();
      this.render();
      this.container.focus({ preventScroll: true });
    }

    // ---------- storage / files ----------
    async storageGet(keys) {
      return this.store.get(keys);
    }

    async storageSet(obj) {
      return this.store.set(obj);
    }

    async storageRemove(keys) {
      return this.store.remove(keys);
    }

    fileKey(id) { return `quickdraw_v2_file:${id}`; }

    async initPersistence() {
      const INDEX_KEY = 'quickdraw_v2_files';
      const PREF_KEY = 'quickdraw_v2_prefs';
      this.INDEX_KEY = INDEX_KEY;
      this.PREF_KEY = PREF_KEY;
      const stored = await this.storageGet([INDEX_KEY, PREF_KEY]);
      const prefs = stored[PREF_KEY] || {};
      this.theme = prefs.theme || 'light';
      this.gridType = prefs.grid || 'lines';
      this.currentMindStyle = prefs.mindStyle || 'rounded';
      this.snapToGrid = prefs.snapToGrid !== false;
      this.aiProvider = globalThis.QuickdrawAI?.provider(prefs.aiProvider)?.id || 'gpt';
      this.aiDiagramType = globalThis.QuickdrawAI?.normalizeDiagramType?.(prefs.aiDiagramType) || 'flowchart';
      this.applyTheme();
      this.syncGridUI();

      this.fileIndex = stored[INDEX_KEY];
      if (!this.fileIndex?.files?.length) {
        const id = `f${newId().slice(1)}`;
        this.fileIndex = { current: id, files: [{ id, name: 'Untitled', updatedAt: Date.now() }] };

        // Migrate drawings made with the previous extension version instead of
        // silently discarding them during the UI/engine upgrade.
        let initialDoc = this.blankDocument();
        const legacy = await this.storageGet(['quickdraw_elements']);
        if (legacy.quickdraw_elements) {
          try {
            const raw = typeof legacy.quickdraw_elements === 'string'
              ? JSON.parse(legacy.quickdraw_elements)
              : legacy.quickdraw_elements;
            if (Array.isArray(raw)) {
              initialDoc.elements = raw.map(el => ({
                ...el,
                id: el.id || newId(),
                type: el.type === 'pen' ? 'draw' : el.type === 'highlighter' ? 'highlight' : el.type,
                dash: el.dash || 'solid'
              }));
            }
          } catch {}
        }
        await this.storageSet({ [INDEX_KEY]: this.fileIndex, [this.fileKey(id)]: initialDoc });
      }
      const requestedId = new URLSearchParams(location.search).get('file');
      const initialId = this.fileIndex.files.some(file => file.id === requestedId)
        ? requestedId
        : (this.fileIndex.current || this.fileIndex.files[0].id);
      this.currentFileId = null;
      await this.openFile(initialId, false, false, true);
      await this.refreshAITasks();
    }

    blankDocument() { return globalThis.QuickdrawDocumentModel.createBlank(); }

    serializeDocument() {
      return globalThis.QuickdrawDocumentModel.encode({
        version: globalThis.QuickdrawDocumentModel.CURRENT_VERSION,
        revision: this.documentRevision,
        updatedBy: this.instanceId,
        elements: clone(this.elements),
        groups: clone(this.groups),
        camera: { scale: this.scale, offsetX: this.offsetX, offsetY: this.offsetY },
        aiTaskReceipts: Object.fromEntries(this.aiTaskReceipts || [])
      });
    }

    async saveFileNow(options = {}) {
      if (!this.currentFileId) return null;
      clearTimeout(this.saveTimer);
      const fileId = this.currentFileId;
      const localFile = this.fileIndex.files.find(file => file.id === fileId);
      const document = this.serializeDocument();
      const updatedAt = Date.now();
      this.saveQueue = this.saveQueue.catch(() => {}).then(() => this.store.withLock('documents', async () => {
        const stored = await this.storageGet([this.INDEX_KEY, this.fileKey(fileId)]);
        const latestIndex = stored[this.INDEX_KEY] || this.fileIndex;
        const remote = stored[this.fileKey(fileId)];
        if (remote?.revision > this.documentRevision && remote.updatedBy && remote.updatedBy !== this.instanceId) {
          const conflictId = `f${newId().slice(1)}`;
          const conflictName = `${localFile?.name || 'Untitled'}（冲突副本）`;
          const conflictDocument = { ...document, revision: 1, updatedBy: this.instanceId };
          latestIndex.files.push({ id: conflictId, name: conflictName, updatedAt });
          latestIndex.current = conflictId;
          await this.storageSet({ [this.fileKey(conflictId)]: conflictDocument, [this.INDEX_KEY]: latestIndex });
          this.currentFileId = conflictId;
          this.documentRevision = 1;
          this.fileIndex = latestIndex;
          $('#file-name').value = conflictName;
          this.sizeFileName();
          this.dirty = false;
          if (options.snapshot !== false) await this.store.saveVersion(conflictId, conflictDocument, conflictName, true);
          this.toast('检测到其他窗口的修改，当前内容已保存为冲突副本。');
          return conflictId;
        }
        document.revision = Math.max(this.documentRevision, remote?.revision || 0) + 1;
        document.updatedBy = this.instanceId;
        const remoteFile = latestIndex.files.find(file => file.id === fileId);
        if (remoteFile) {
          remoteFile.name = localFile?.name || remoteFile.name;
          remoteFile.updatedAt = updatedAt;
        } else latestIndex.files.push({ id: fileId, name: localFile?.name || 'Untitled', updatedAt });
        latestIndex.current = fileId;
        await this.storageSet({ [this.fileKey(fileId)]: document, [this.INDEX_KEY]: latestIndex });
        this.documentRevision = document.revision;
        this.fileIndex = latestIndex;
        this.dirty = false;
        if (options.snapshot !== false) await this.store.saveVersion(fileId, document, localFile?.name || 'Untitled');
        return fileId;
      })).catch(error => {
        console.error('Quickdraw save failed', error);
        this.toast('保存失败：请导出项目文件后重试。');
        throw error;
      });
      // Reclaim orphaned image blobs after the document is safely persisted.
      // Throttled and fully backgrounded: never block or fail the save itself.
      this.saveQueue.then(() => this.runAssetGarbageCollection()).catch(() => {});
      return this.saveQueue;
    }

    // Collect every assetId that is still reachable from live documents, undo/redo
    // history, stored version snapshots or in-flight AI tasks. Anything not in this
    // set is an orphan blob that is safe to delete from IndexedDB.
    async collectReferencedAssetIds() {
      const keep = new Set();
      const addElement = element => {
        if (element?.assetId) keep.add(String(element.assetId));
        if (element?.sourceAssetId) keep.add(String(element.sourceAssetId));
        if (element?.imageAssetId) keep.add(String(element.imageAssetId));
      };
      const addElements = elements => (elements || []).forEach(addElement);
      const addReceipts = receipts => {
        for (const receipt of Object.values(receipts || {})) {
          if (receipt?.outputAssetId) keep.add(String(receipt.outputAssetId));
          (receipt?.outputAssetIds || []).forEach(id => id && keep.add(String(id)));
        }
      };
      // Live board (may include edits not persisted yet) and its undo/redo history,
      // so cropping/removing a background stays undoable after a GC pass.
      addElements(this.elements);
      for(const source of this.visualEditContext?.sources||[])if(source.assetId)keep.add(String(source.assetId));
      for (const patch of [...(this.history || []), ...(this.redos || [])]) {
        for (const change of patch.changes || []) { addElement(change.before); addElement(change.after); }
      }
      addReceipts(Object.fromEntries(this.aiTaskReceipts || []));
      // Every persisted document across all boards.
      const index = (await this.storageGet([this.INDEX_KEY]))[this.INDEX_KEY];
      const fileIds = (index?.files || []).map(file => file.id);
      if (fileIds.length) {
        const documents = await this.storageGet(fileIds.map(id => this.fileKey(id)));
        for (const id of fileIds) {
          const document = documents[this.fileKey(id)];
          addElements(document?.elements);
          addReceipts(document?.aiTaskReceipts);
        }
        // Stored version snapshots (up to 30 per board).
        for (const id of fileIds) {
          try {
            const versions = await this.store.listVersions(id);
            for (const version of versions) {
              if(Array.isArray(version.assetIds)){
                for(const assetId of version.assetIds)if(assetId)keep.add(String(assetId));
              }else addElements(version.document?.elements);
            }
          } catch (error) { console.warn('Quickdraw version scan failed', error); }
        }
      }
      // Inputs/outputs owned by background AI tasks that have not been cleaned up.
      try {
        const tasks = (await this.store.get('quickdraw_ai_tasks_v1'))['quickdraw_ai_tasks_v1'];
        for (const task of Array.isArray(tasks) ? tasks : []) {
          if (task.inputAssetId) keep.add(String(task.inputAssetId));
          if (task.outputAssetId) keep.add(String(task.outputAssetId));
          if (task.visualMainAssetId) keep.add(String(task.visualMainAssetId));
          if (task.visualMaskAssetId) keep.add(String(task.visualMaskAssetId));
          (task.inputAssetIds || []).forEach(id => id && keep.add(String(id)));
          (task.inputAssets || []).forEach(item => item?.assetId && keep.add(String(item.assetId)));
          (task.outputImages || []).forEach(item => item?.assetId && keep.add(String(item.assetId)));
        }
      } catch (error) { console.warn('Quickdraw AI task scan failed', error); }
      return keep;
    }

    isImageEditBusy() {
      return !!(this.editingBusy || this.backgroundRemovalInProgress || this.watermarkRemovalInProgress || this.cropTarget || this.watermarkTarget);
    }

    async runAssetGarbageCollection(options = {}) {
      const force = options.force === true;
      const now = Date.now();
      if (!force && now - this.lastAssetGcAt < 60_000) return;
      // Never collect while an edit may have staged a new asset that is not yet
      // attached to an element; the next save will run the GC instead.
      if (this.isImageEditBusy()) return;
      this.assetGcQueue = this.assetGcQueue.catch(() => {}).then(async () => {
        if (this.isImageEditBusy()) return;
        const referenced = await this.collectReferencedAssetIds();
        await this.store.cleanupAssets(referenced);
        this.lastAssetGcAt = Date.now();
      }).catch(error => console.warn('Quickdraw asset GC failed', error));
      return this.assetGcQueue;
    }

    scheduleSave() {
      clearTimeout(this.saveTimer);
      this.dirty = true;
      this.saveTimer = setTimeout(() => this.saveFileNow().catch(() => {}), 250);
    }

    async openFile(id, fit = true, skipSave = false, initialOpen = false) {
      const loadEpoch = ++this.aiBoardEpoch;
      this.boardLoading = true;
      try {
        if (!skipSave) await this.saveFileNow();
        if (loadEpoch !== this.aiBoardEpoch) return;
        const file = this.fileIndex.files.find(f => f.id === id);
        if (!file) return;
        this.currentFileId = id;
        this.fileIndex.current = id;
        const data = await this.storageGet([this.fileKey(id)]);
        if (loadEpoch !== this.aiBoardEpoch || this.currentFileId !== id) return;
        const doc = globalThis.QuickdrawDocumentModel.normalizeDocument(data[this.fileKey(id)] || this.blankDocument());
        this.elements = doc.elements;
        this.groups = doc.groups;
        this.aiTaskReceipts = new Map(Object.entries(doc.aiTaskReceipts || {}).map(([taskId, receipt]) => [taskId, { ...receipt, taskId, boardId:id }]));
        this.store.releaseObjectUrlsExcept(this.elements.flatMap(el=>[el.assetId,el.imageAssetId,el.sourceAssetId]).filter(Boolean));
        this.imageCache.clear();
        this.documentRevision = Number(doc.revision) || 0;
        const migratedImages = await this.migrateImageAssets();
        if (loadEpoch !== this.aiBoardEpoch || this.currentFileId !== id) return;
        this.migrateMindEdges();
        const savedScale=doc.camera?.scale||DEFAULT_ZOOM;
        this.scale=initialOpen?(this.elements.length?Math.max(DEFAULT_ZOOM,savedScale):DEFAULT_ZOOM):savedScale;
        this.offsetX=doc.camera?.offsetX||0;
        this.offsetY=doc.camera?.offsetY||0;
        if(initialOpen&&savedScale!==this.scale&&this.elements.length){
          // Keep the saved viewport center in view when correcting legacy 10% zoom.
          this.offsetX=this.width/2-(this.width/2-this.offsetX)*this.scale/savedScale;
          this.offsetY=this.height/2-(this.height/2-this.offsetY)*this.scale/savedScale;
        }
        this.clearSelection();
        this.currentElement = null;
        this.penDraft=null;this.penDrag=null;this.penEdit=null;this.rotationDrag=null;
        this.resetHistory();
        $('#file-name').value = file.name;
        this.sizeFileName();
        await this.storageSet({ [this.INDEX_KEY]: this.fileIndex });
        if (loadEpoch !== this.aiBoardEpoch || this.currentFileId !== id) return;
        if (fit && this.elements.length) this.fitContent();
        else this.updateZoomUI();
        this.render();
        await this.preloadImages();
        if (loadEpoch !== this.aiBoardEpoch || this.currentFileId !== id) return;
        if (migratedImages || doc.migrated) await this.saveFileNow({ snapshot: false });
      } finally {
        if (loadEpoch === this.aiBoardEpoch) this.boardLoading = false;
      }
    }

    async createFile() {
      await this.saveFileNow();
      const id = `f${newId().slice(1)}`;
      await this.store.withLock('documents', async () => {
        const stored = await this.storageGet([this.INDEX_KEY]);
        this.fileIndex = stored[this.INDEX_KEY] || this.fileIndex;
        let n = this.fileIndex.files.length + 1;
        let name = `Untitled ${n}`;
        const names = new Set(this.fileIndex.files.map(file => file.name));
        while (names.has(name)) name = `Untitled ${++n}`;
        this.fileIndex.files.push({ id, name, updatedAt: Date.now() });
        this.fileIndex.current = id;
        await this.storageSet({ [this.fileKey(id)]: this.blankDocument(), [this.INDEX_KEY]: this.fileIndex });
      });
      this.currentFileId = null;
      await this.openFile(id, false, true);
      this.closePopovers();
      $('#file-name').focus();
      $('#file-name').select();
    }

    async deleteFile(id) {
      if (this.fileIndex.files.length <= 1) return;
      const file = this.fileIndex.files.find(f => f.id === id);
      if (!file || !confirm(`删除“${file.name}”？此操作无法撤销。`)) return;
      let nextId = null;
      await this.store.withLock('documents', async () => {
        const stored = await this.storageGet([this.INDEX_KEY]);
        const latest = stored[this.INDEX_KEY] || this.fileIndex;
        latest.files = latest.files.filter(item => item.id !== id);
        const next = [...latest.files].sort((a,b) => b.updatedAt - a.updatedAt)[0];
        nextId = next?.id || null;
        latest.current = nextId;
        await this.storageRemove([this.fileKey(id)]);
        await this.storageSet({ [this.INDEX_KEY]: latest });
        this.fileIndex = latest;
      });
      if (this.currentFileId === id && nextId) {
        this.currentFileId = null;
        await this.openFile(nextId, false, true);
      }
      await this.store.deleteVersions(id).catch(error=>console.warn('Quickdraw version cleanup failed',error));
      this.runAssetGarbageCollection({ force: true }).catch(error=>console.warn('Quickdraw asset GC failed',error));
      this.renderFilesMenu();
    }

    renderFilesMenu() {
      const menu = $('#files-menu');
      menu.textContent = '';
      for (const file of [...this.fileIndex.files].sort((a,b) => b.updatedAt - a.updatedAt)) {
        const row = document.createElement('div');
        row.className = `file-row${file.id === this.currentFileId ? ' current' : ''}`;
        row.innerHTML = `<span class="dot"></span><span class="name"></span>`;
        $('.name', row).textContent = file.name;
        if (this.fileIndex.files.length > 1) {
          const del = document.createElement('button');
          del.className = 'delete-file'; del.textContent = '×'; del.title = '删除文件';
          del.addEventListener('click', e => { e.stopPropagation(); this.deleteFile(file.id); });
          row.append(del);
        }
        row.addEventListener('click', () => { menu.hidden = true; if (file.id !== this.currentFileId) this.openFile(file.id); });
        menu.append(row);
      }
    }

    sizeFileName() {
      const input = $('#file-name');
      input.style.width = `${clamp(input.value.length + 2, 7, 20)}ch`;
      this.positionOpenTabButton();
    }

    positionOpenTabButton() {
      const buttons = [$('#btn-open-tab'), $('#btn-export-assets')].filter(Boolean);
      const filebar = $('#filebar');
      if (!buttons.length || !filebar) return;
      requestAnimationFrame(() => {
        const gap = 8;
        const totalWidth = buttons.reduce((sum, button) => sum + button.offsetWidth, 0) + gap * (buttons.length - 1);
        const requestedLeft = filebar.getBoundingClientRect().right + gap;
        let left = Math.max(gap, Math.min(requestedLeft, window.innerWidth - totalWidth - gap));
        for (const button of buttons) {
          button.style.left = `${left}px`;
          left += button.offsetWidth + gap;
        }
      });
    }

    async openCanvasTab() {
      try {
        await this.saveFileNow({ snapshot: false });
        const url = new URL(globalThis.chrome?.runtime?.getURL
          ? chrome.runtime.getURL('sidepanel.html')
          : location.href);
        url.searchParams.set('file', this.currentFileId);
        url.searchParams.set('view', 'tab');
        if (globalThis.chrome?.tabs?.create) await chrome.tabs.create({ url: url.href });
        else window.open(url.href, '_blank', 'noopener');
      } catch (error) {
        console.error('Quickdraw open tab failed', error);
        this.toast('无法在新标签页中打开画板。');
      }
    }

    // ---------- history ----------
    resetHistory() {
      this.history = [];
      this.redos = [];
      this.historyBaseline = { elements: clone(this.elements), groups: clone(this.groups) };
      this.spatialDirty = true;
      this.updateHistoryUI();
    }

    commit() {
      const next = { elements: clone(this.elements), groups: clone(this.groups) };
      const before = this.historyBaseline || { elements: [], groups: [] };
      const diff=globalThis.QDCore.buildElementPatch(before.elements,next.elements);
      const groupsChanged=JSON.stringify(before.groups)!==JSON.stringify(next.groups);
      if (diff || groupsChanged) {
        this.history.push({...diff,changes:diff?.changes||[],beforeOrder:diff?.beforeOrder||before.elements.map(el=>el.id),afterOrder:diff?.afterOrder||next.elements.map(el=>el.id),beforeGroups:clone(before.groups),afterGroups:clone(next.groups)});
        if (this.history.length > 50) this.history.shift();
        this.redos = [];
      }
      this.historyBaseline = next;
      this.renderLayersPanel();
      this.updateHistoryUI();
      this.spatialDirty = true;
      const activeAssets=this.elements.flatMap(el=>[el.assetId,el.imageAssetId,el.sourceAssetId]).filter(Boolean);this.store.releaseObjectUrlsExcept(activeAssets);const activeImages=new Set(this.elements.flatMap(el=>[el.type==='image'?(el.assetId||el.src):'',el.imageAssetId||'']).filter(Boolean));for(const key of this.imageCache.keys())if(!activeImages.has(key))this.imageCache.delete(key);
      this.scheduleSave();
    }

    undo() {
      if (!this.history.length) return;
      const patch = this.history.pop();
      this.elements = patch.before ? clone(patch.before.elements) : globalThis.QDCore.applyElementPatch(this.elements,patch,'undo');
      this.groups = clone(patch.beforeGroups || patch.before?.groups || []);
      this.redos.push(patch);
      this.historyBaseline = { elements: clone(this.elements), groups: clone(this.groups) };
      this.spatialDirty = true;
      this.clearSelection();
      this.updateHistoryUI(); this.scheduleSave(); this.render();this.renderLayersPanel();
    }

    redo() {
      if (!this.redos.length) return;
      const patch = this.redos.pop();
      this.elements = patch.after ? clone(patch.after.elements) : globalThis.QDCore.applyElementPatch(this.elements,patch,'redo');
      this.groups = clone(patch.afterGroups || patch.after?.groups || []);
      this.history.push(patch);
      this.historyBaseline = { elements: clone(this.elements), groups: clone(this.groups) };
      this.spatialDirty = true;
      this.clearSelection();
      this.updateHistoryUI(); this.scheduleSave(); this.render();this.renderLayersPanel();
    }

    updateHistoryUI() {
      $('#btn-undo').disabled = this.history.length === 0;
      $('#btn-redo').disabled = this.redos.length === 0;
      $('#btn-duplicate').disabled = this.getSelectedElements().length === 0;
      const selected=this.getSelectedElements();
      const opacityTypes=new Set(['image','path','draw','highlight','line','arrow','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']);
      const opacityButton=$('#btn-opacity');if(opacityButton)opacityButton.disabled=!selected.some(el=>opacityTypes.has(el.type));
      const canEditOneImage=selected.length===1&&selected[0].type==='image';
      const canRemoveBackground=selected.length>0&&selected.every(element=>element.type==='image');
      const cropButton=$('#btn-crop'),removeBgButton=$('#btn-remove-bg'),watermarkButton=$('#btn-remove-watermark'),cropDivider=$('#crop-divider');
      const aiEditButton=$('#btn-ai-edit');
      if(aiEditButton)aiEditButton.disabled=this.backgroundRemovalInProgress||this.watermarkRemovalInProgress;
      const visualButton=$('#btn-ai-visual-edit');if(visualButton)visualButton.disabled=!selected.length||!selected.every(el=>el.type==='image')||selected.length>4||this.backgroundRemovalInProgress||this.watermarkRemovalInProgress;
      const compareButton=$('#btn-ai-compare');if(compareButton)compareButton.disabled=!(selected.length===1&&selected[0].type==='image'&&selected[0].sourceAssetId);
      if(cropButton){cropButton.hidden=!canEditOneImage;cropButton.disabled=this.backgroundRemovalInProgress||this.watermarkRemovalInProgress;cropButton.classList.toggle('active',canEditOneImage&&this.cropTarget===selected[0]);}
      if(removeBgButton){removeBgButton.hidden=!canRemoveBackground;removeBgButton.disabled=this.backgroundRemovalInProgress||this.watermarkRemovalInProgress;removeBgButton.classList.toggle('processing',this.backgroundRemovalInProgress);}
      if(watermarkButton){watermarkButton.hidden=!canEditOneImage;watermarkButton.disabled=this.backgroundRemovalInProgress||this.watermarkRemovalInProgress;watermarkButton.classList.toggle('active',canEditOneImage&&this.watermarkTarget===selected[0]);watermarkButton.classList.toggle('processing',this.watermarkRemovalInProgress);}
      if(cropDivider)cropDivider.hidden=!(canEditOneImage||canRemoveBackground);
      const clearAction = $('#btn-clear-action');
      if (clearAction) clearAction.disabled = this.elements.length === 0;
      this.syncOpacityUI?.();
      this.syncShapeStyleUI(selected);
      this.updateEditingUI?.();
    }

    // ---------- canvas / camera ----------
    resizeCanvas() {
      const r = this.container.getBoundingClientRect();
      this.width = Math.max(1, r.width);
      this.height = Math.max(1, r.height);
      this.dpr = window.devicePixelRatio || 1;
      for (const canvas of [this.gridCanvas, this.paintCanvas]) {
        canvas.width = Math.round(this.width * this.dpr);
        canvas.height = Math.round(this.height * this.dpr);
      }
      this.positionOpenTabButton();
      this.render();
    }

    screenToWorld(x, y) { return { x: (x - this.offsetX) / this.scale, y: (y - this.offsetY) / this.scale }; }
    worldToScreen(x, y) { return { x: x * this.scale + this.offsetX, y: y * this.scale + this.offsetY }; }

    eventPos(e) {
      const r = this.container.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      return { sx, sy, ...this.screenToWorld(sx, sy) };
    }

    zoom(factor, clientX, clientY) {
      const old = this.scale;
      const next = clamp(old * factor, .1, 8);
      if (clientX == null) { clientX = this.width / 2; clientY = this.height / 2; }
      else {
        const r = this.container.getBoundingClientRect();
        clientX -= r.left; clientY -= r.top;
      }
      const wx = (clientX - this.offsetX) / old;
      const wy = (clientY - this.offsetY) / old;
      this.scale = next;
      this.offsetX = clientX - wx * next;
      this.offsetY = clientY - wy * next;
      this.updateZoomUI(); this.scheduleSave(); this.render();
    }

    resetZoom() { this.scale = 1; this.offsetX = 0; this.offsetY = 0; this.updateZoomUI(); this.scheduleSave(); this.render(); }
    updateZoomUI() { $('#zoom-level').textContent = `${Math.round(this.scale * 100)}%`; }

    fitBounds(b) {
      if(!b)return false;
      const pad = Math.min(100, Math.min(this.width, this.height) * .12);
      const sx = (this.width - pad * 2) / Math.max(1, b.w);
      const sy = (this.height - pad * 2) / Math.max(1, b.h);
      this.scale = clamp(Math.min(sx, sy), .1, 4);
      this.offsetX = this.width / 2 - (b.x + b.w / 2) * this.scale;
      this.offsetY = this.height / 2 - (b.y + b.h / 2) * this.scale;
      this.updateZoomUI(); this.scheduleSave(); this.render();return true;
    }

    fitContent() { const b=this.contentBounds();if(!b)return this.resetZoom();this.fitBounds(b); }
    fitSelection() { const items=this.getSelectedElements();if(!items.length)return this.toast('请先选择要缩放查看的内容。');this.fitBounds(this.getElementsBBox(items)); }

    // ---------- rendering ----------
    prepareCtx(ctx, clear = true) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (clear) ctx.clearRect(0, 0, this.width, this.height);
    }

    drawGrid() {
      const ctx = this.gridCtx;
      const key=[this.gridType,this.theme,this.width,this.height,this.dpr,this.scale.toFixed(4),this.offsetX.toFixed(2),this.offsetY.toFixed(2)].join('|');if(key===this.gridRenderKey)return;this.gridRenderKey=key;
      this.prepareCtx(ctx);
      if (this.gridType === 'none') return;
      let step = 24 * this.scale;
      while (step < 14) step *= 2;
      while (step > 48) step /= 2;
      const ox = ((this.offsetX % step) + step) % step;
      const oy = ((this.offsetY % step) + step) % step;
      ctx.save();
      ctx.strokeStyle = this.theme === 'dark' ? 'rgba(255,255,255,.12)' : 'rgba(72,72,68,.14)';
      ctx.fillStyle = this.theme === 'dark' ? 'rgba(255,255,255,.22)' : 'rgba(72,72,68,.22)';
      ctx.lineWidth = 1;
      if (this.gridType === 'dots') {
        for (let x = ox; x < this.width; x += step) for (let y = oy; y < this.height; y += step) { ctx.beginPath(); ctx.arc(x,y,1,0,Math.PI*2); ctx.fill(); }
      } else if (this.gridType === 'crosses') {
        for (let x = ox; x < this.width; x += step) for (let y = oy; y < this.height; y += step) { ctx.beginPath(); ctx.moveTo(x-2.5,y); ctx.lineTo(x+2.5,y); ctx.moveTo(x,y-2.5); ctx.lineTo(x,y+2.5); ctx.stroke(); }
      } else if (this.gridType === 'ruled') {
        ctx.beginPath(); for (let y = oy; y < this.height; y += step) { ctx.moveTo(0,y); ctx.lineTo(this.width,y); } ctx.stroke();
      } else if (this.gridType === 'iso') {
        const h = step * .866;
        const first = (((this.offsetY - this.offsetX * .577) % h) + h) % h;
        const second = (((this.offsetY + this.offsetX * .577) % h) + h) % h;
        ctx.beginPath();
        for (let y = first - this.width*.58; y < this.height + this.width*.58; y += h) { ctx.moveTo(0,y); ctx.lineTo(this.width,y + this.width*.577); }
        for (let y = second - this.width*.58; y < this.height + this.width*.58; y += h) { ctx.moveTo(0,y); ctx.lineTo(this.width,y - this.width*.577); }
        ctx.stroke();
      } else {
        ctx.beginPath();
        for (let x = ox; x < this.width; x += step) { ctx.moveTo(x,0); ctx.lineTo(x,this.height); }
        for (let y = oy; y < this.height; y += step) { ctx.moveTo(0,y); ctx.lineTo(this.width,y); }
        ctx.stroke();
      }
      ctx.restore();
    }

    render() {
      if(this.renderFrame!=null)return;
      this.renderFrame=requestAnimationFrame(()=>{this.renderFrame=null;this.renderNow();});
    }

    renderNow() {
      if (!this.ctx) return;
      this.drawGrid();
      const ctx = this.ctx;
      this.prepareCtx(ctx);
      ctx.save();
      ctx.translate(this.offsetX, this.offsetY);
      ctx.scale(this.scale, this.scale);
      for (const el of this.elements) if (el.type === 'boundary' && this.isElementVisible(el)) this.drawElement(ctx, el);
      this.drawMindMapConnections(ctx);
      if (this.mindLinkDraft) this.drawMindLinkDraft(ctx);
      for (const el of this.elements) if (el.type !== 'boundary' && this.isElementVisible(el)) this.drawElement(ctx, el);
      if (this.currentElement) this.drawElement(ctx, this.currentElement);
      this.drawEditingOverlay(ctx);
      if(this.cropTarget)this.drawCropOverlay(ctx);
      if(this.watermarkTarget)this.drawWatermarkOverlay(ctx);
      if (this.currentTool === 'select' || this.currentTool === 'mindmap') {
        this.drawCurrentSelection(ctx);
        if (this.isMarqueeSelecting && this.marqueeRect) this.drawMarquee(ctx, this.marqueeRect);
      }
      if(this.smartGuides&&this.currentTool==='select')this.drawSmartGuides(ctx);
      ctx.restore();
      this.updateHistoryUI();
      this.syncMindFloatingBar?.();
    }

    applyStrokeStyle(ctx, el) {
      ctx.strokeStyle = el.strokeColor || el.color || this.currentStrokeColor || this.currentColor;
      ctx.fillStyle = el.fillColor || el.color || this.currentFillColor || this.currentColor;
      const matrix=QDVector.matrix(el),transformScale=Math.sqrt(Math.abs(matrix[0]*matrix[3]-matrix[1]*matrix[2]))||1;
      ctx.lineWidth = (el.size || 2)/transformScale;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (el.dash === 'dashed') ctx.setLineDash([8, 16]);
      else if (el.dash === 'dotted') ctx.setLineDash([1, 11]);
      else ctx.setLineDash([]);
    }

    fillCurrentPath(ctx, el) {
      if (el.fill === 'solid') { ctx.save();ctx.globalAlpha*=el.fillOpacity==null?1:clamp(Number(el.fillOpacity),0,1);ctx.fill();ctx.restore(); }
      else if (el.fill === 'pattern') {
        ctx.save(); ctx.clip(); ctx.globalAlpha *= .35; ctx.strokeStyle = el.fillColor || el.color || this.currentFillColor || this.currentColor; ctx.lineWidth = 1.2;
        const b = this.getRawElementBBox(el); if (b) for (let x = b.x - b.h; x < b.x + b.w + b.h; x += 10) { ctx.beginPath(); ctx.moveTo(x,b.y+b.h); ctx.lineTo(x+b.h,b.y); ctx.stroke(); }
        ctx.restore();
      }
    }

    freehandClosureTolerance(el) {
      const box=this.getRawElementBBox(el);if(!box)return 0;
      return Math.min(48,Math.max(18,Math.hypot(box.w,box.h)*.12,(el.size||4)*3));
    }

    isClosedFreehand(el) {
      const points=el?.points||[];if(el?.type!=='draw'||points.length<3)return false;
      return Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)<=this.freehandClosureTolerance(el);
    }

    traceFreehandPath(ctx,el,close=false) {
      const points=el?.points||[];if(!points.length)return false;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);if(close)ctx.closePath();return true;
    }

    mindNodePath(ctx, el) {
      const x=el.x,y=el.y,w=el.w||150,h=el.h||44,shape=el.nodeShape||'rounded';
      ctx.beginPath();
      if(shape==='diamond'){ctx.moveTo(x+w/2,y);ctx.lineTo(x+w,y+h/2);ctx.lineTo(x+w/2,y+h);ctx.lineTo(x,y+h/2);ctx.closePath();return;}
      if(shape==='ellipse'){ctx.ellipse(x+w/2,y+h/2,Math.abs(w/2),Math.abs(h/2),0,0,Math.PI*2);return;}
      const r=shape==='pill'?h/2:shape==='rect'?4:Math.min(10,h/2);
      if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
    }

    drawElement(ctx, el) {
      ctx.save();
      if(el.transform)ctx.transform(...el.transform);
      ctx.globalAlpha*=clamp(el.opacity==null?1:Number(el.opacity),0,1);
      this.applyStrokeStyle(ctx, el);
      if(el.type==='path'){
        this.drawVectorPath(ctx,el);
      } else if (el.type === 'draw' || el.type === 'highlight') {
        const pts = el.points || [];
        if (el.type === 'highlight') {
          ctx.globalAlpha *= .28;
          ctx.globalCompositeOperation = this.theme === 'dark' ? 'screen' : 'multiply';
          ctx.lineWidth = (el.size || 4) * 4;
        }
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0].x, pts[0].y, el.type === 'highlight' ? (el.size || 4) * 2 : (el.size || 4) / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (pts.length > 1) {
          const closed=el.type==='draw'&&el.fill&&el.fill!=='none'&&this.isClosedFreehand(el);
          if(closed){this.traceFreehandPath(ctx,el,true);this.fillCurrentPath(ctx,el);}
          if (el.type === 'highlight') {
            this.traceFreehandPath(ctx, el);
            ctx.stroke();
          } else {
            const pressure=p=>Number.isFinite(Number(p?.pressure))?Number(p.pressure):.5;
            const uniform=pts.every(p=>Math.abs(pressure(p)-pressure(pts[0]))<.02);
            if(uniform){
              ctx.lineWidth=(el.size||4)*(.65+pressure(pts[0])*.7);
              ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
              for(let i=1;i<pts.length-1;i++)ctx.quadraticCurveTo(pts[i].x,pts[i].y,(pts[i].x+pts[i+1].x)/2,(pts[i].y+pts[i+1].y)/2);
              ctx.lineTo(pts.at(-1).x,pts.at(-1).y);ctx.stroke();
            }else{
              let start=0;
              while(start<pts.length-1){
                const base=pressure(pts[start+1]),width=(el.size||4)*(.65+base*.7);
                let end=start+1;
                while(end<pts.length-1&&Math.abs(pressure(pts[end+1])-base)<.04)end++;
                ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(pts[start].x,pts[start].y);
                for(let j=start+1;j<=end;j++)ctx.lineTo(pts[j].x,pts[j].y);
                ctx.stroke();start=end;
              }
            }
          }
          if(closed){const first=pts[0],last=pts.at(-1);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(first.x,first.y);ctx.stroke();}
        }
      } else if (el.type === 'line' || el.type === 'arrow') {
        const ex=el.x+(el.w||0), ey=el.y+(el.h||0);
        ctx.beginPath(); ctx.moveTo(el.x,el.y);
        if(el.type==='arrow' && Math.abs(el.bend||0)>.01){const g=this.arrowGeometry(el);ctx.quadraticCurveTo(g.cx,g.cy,ex,ey);}else ctx.lineTo(ex,ey);
        ctx.stroke();
        if (el.type === 'arrow') {
          const g=this.arrowGeometry(el), ang=Math.atan2(ey-g.cy,ex-g.cx), len=this.arrowHeadLength(el);
          ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(ex,ey); ctx.lineTo(ex-len*Math.cos(ang-.55), ey-len*Math.sin(ang-.55)); ctx.moveTo(ex,ey); ctx.lineTo(ex-len*Math.cos(ang+.55), ey-len*Math.sin(ang+.55)); ctx.stroke();
        }
      } else if (el.type === 'boundary') {
        const x=Math.min(el.x,el.x+(el.w||0)),y=Math.min(el.y,el.y+(el.h||0)),w=Math.abs(el.w||160),h=Math.abs(el.h||90);
        const r=Math.min(el.cornerRadius||14,w/2,h/2),unit=this.exporting?1:1/this.scale;
        ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
        if(el.fill!=='none'){ctx.save();ctx.fillStyle=el.fillColor||(this.theme==='dark'?'#233329':'#eef6ee');ctx.globalAlpha*=el.fillOpacity==null?(this.theme==='dark'?.22:.35):clamp(Number(el.fillOpacity),0,1);ctx.fill();ctx.restore();}
        if(el.stroke!=='none'){ctx.save();ctx.strokeStyle=el.strokeColor||el.color||(this.theme==='dark'?'#7fb495':'#6b9e78');ctx.lineWidth=(el.size||1.8)*unit;ctx.setLineDash(el.dash==='solid'?[]:[7*unit,5*unit]);ctx.stroke();ctx.restore();}
        if(el.text){
          const fs=el.fontSize||13;ctx.save();ctx.font=`600 ${fs}px ui-sans-serif,system-ui,sans-serif`;
          const label=String(el.text),tw=Math.min(w-24,ctx.measureText(label).width+16),th=fs+8;
          ctx.fillStyle=el.strokeColor||el.color||(this.theme==='dark'?'#7fb495':'#6b9e78');
          ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x+12,y+8,tw,th,6);else ctx.rect(x+12,y+8,tw,th);
          ctx.globalAlpha*=.16;ctx.fill();ctx.restore();
          ctx.save();ctx.font=`600 ${fs}px ui-sans-serif,system-ui,sans-serif`;ctx.fillStyle=el.textColor||el.strokeColor||el.color||(this.theme==='dark'?'#a7d7b8':'#3d6b49');ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillText(label,x+20,y+8+th/2,Math.max(24,w-36));ctx.restore();
        }
      } else if (['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow'].includes(el.type)) {
        const hasStroke = el.stroke !== 'none';
        this.geometryPath(ctx, el); this.fillCurrentPath(ctx, el); if (hasStroke){ctx.save();ctx.globalAlpha*=el.strokeOpacity==null?1:clamp(Number(el.strokeOpacity),0,1);ctx.stroke();ctx.restore();}
      } else if (el.type === 'text' && this.editingElementId !== el.id) {
        const layout=this.measureTextLayout(el,ctx);
        ctx.fillStyle = el.color || this.currentColor; ctx.setLineDash([]); ctx.font = layout.font; ctx.textBaseline='alphabetic';ctx.textAlign='left';
        layout.rows.forEach((row,i)=>{
          const align=el.textAlign||'left',offset=align==='center'?(layout.width-row.width)/2:align==='right'?layout.width-row.width:0;
          if(row.text)this.drawTrackedText(ctx,row.text,el.x+row.left+offset,el.y+i*layout.lineHeight+row.ascent,layout.letterSpacing);
        });
      } else if (el.type === 'mindnode') {
        const w=el.w||150,h=el.h||44;
        const isRoot=!el.parentId&&!el.mermaid;
        const nodeBg=el.bgColor || (this.theme==='dark'?(isRoot?'#34302a':'#24211d'):(isRoot?'#fffdf8':'#ffffff'));
        const nodeBgOpacity=el.bgOpacity==null?1:clamp(Number(el.bgOpacity),0,1);
        const stroke=el.color || (this.theme==='dark'?'#d8d3ca':'#5d5952');
        const fg=el.textColor || (this.theme==='dark'?'rgba(255,255,255,.94)':'#292722');
        if(el.mermaidRole==='state-start'){
          ctx.beginPath();ctx.arc(el.x+w/2,el.y+h/2,Math.min(w,h)/2,0,Math.PI*2);ctx.fillStyle=stroke;ctx.fill();
        }else if(el.mermaidRole==='state-end'){
          const r=Math.min(w,h)/2;
          ctx.beginPath();ctx.arc(el.x+w/2,el.y+h/2,r,0,Math.PI*2);ctx.fillStyle=nodeBg;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.6*(this.exporting?1:1/this.scale);ctx.stroke();
          ctx.beginPath();ctx.arc(el.x+w/2,el.y+h/2,Math.max(3,r-5*(this.exporting?1:1/this.scale)),0,Math.PI*2);ctx.fillStyle=stroke;ctx.fill();
        }else if(el.mermaidType==='class'){
          ctx.beginPath();if(ctx.roundRect)ctx.roundRect(el.x,el.y,w,h,4);else ctx.rect(el.x,el.y,w,h);
          ctx.save();ctx.fillStyle=nodeBg;ctx.globalAlpha*=Number.isFinite(nodeBgOpacity)?nodeBgOpacity:1;ctx.fill();ctx.restore();
          ctx.strokeStyle=stroke;ctx.lineWidth=1.35*(this.exporting?1:1/this.scale);ctx.setLineDash([]);ctx.stroke();
          const rawLines=String(el.text||'').split('\n'),title=rawLines[0]||'',members=rawLines.slice(1),fs=el.fontSize||15;
          const titleH=38;
          if(members.length){ctx.beginPath();ctx.moveTo(el.x,el.y+titleH);ctx.lineTo(el.x+w,el.y+titleH);ctx.stroke();}
          ctx.fillStyle=fg;ctx.textBaseline='middle';ctx.font=`600 ${fs}px ui-sans-serif,system-ui,sans-serif`;ctx.textAlign='center';ctx.fillText(title,el.x+w/2,el.y+titleH/2);
          ctx.font=`500 ${Math.max(12,fs-1)}px ui-monospace,SFMono-Regular,Consolas,monospace`;ctx.textAlign='left';
          const lineH=22,memberY=el.y+titleH+lineH/2+5;
          members.forEach((line,i)=>{if(memberY+i*lineH<=el.y+h-8)ctx.fillText(line,el.x+12,memberY+i*lineH);});
        }else{
          if(!el.plainMind){
            this.mindNodePath(ctx,el);
            ctx.save();ctx.fillStyle=nodeBg;ctx.globalAlpha*=Number.isFinite(nodeBgOpacity)?nodeBgOpacity:1;ctx.fill();ctx.restore();
            ctx.strokeStyle=stroke;ctx.lineWidth=(isRoot?2:1.35)*(this.exporting?1:1/this.scale);ctx.setLineDash([]);ctx.stroke();
          }
          const hasImg=!!el.imageAssetId,imgH=hasImg?Math.min(Math.max(40,el.imageHeight||92),Math.max(40,h-34)):0;
          if(hasImg){
            const nodeImg=this.getCachedImage({assetId:el.imageAssetId});
            const ix=el.x+8,iy=el.y+8,iw=Math.max(24,w-16);
            ctx.save();ctx.beginPath();if(ctx.roundRect)ctx.roundRect(ix,iy,iw,imgH,7);else ctx.rect(ix,iy,iw,imgH);ctx.clip();
            if(nodeImg?.complete&&nodeImg.naturalWidth){
              const scale=Math.min(iw/nodeImg.naturalWidth,imgH/nodeImg.naturalHeight);
              const dw=nodeImg.naturalWidth*scale,dh=nodeImg.naturalHeight*scale;
              ctx.drawImage(nodeImg,ix+(iw-dw)/2,iy+(imgH-dh)/2,dw,dh);
            }else{
              ctx.fillStyle=this.theme==='dark'?'rgba(255,255,255,.06)':'rgba(0,0,0,.04)';ctx.fillRect(ix,iy,iw,imgH);
            }
            ctx.restore();
          }
          const bv=globalThis.QDMindmap?.badgeVisual?.(el.badge);
          const badgePad=bv?24:0;
          const textTop=el.y+(hasImg?imgH+10:0),textH=Math.max(24,h-(hasImg?imgH+10:0));
          const textCenterY=textTop+textH/2;
          if(bv){
            const bx=el.x+18,by=textCenterY;
            ctx.save();
            if(bv.kind==='pill'){
              ctx.beginPath();ctx.arc(bx,by,8.5,0,Math.PI*2);ctx.fillStyle=bv.bg;ctx.fill();
              ctx.fillStyle=bv.fg;ctx.font='700 11px ui-sans-serif,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(bv.text,bx,by+.5);
            }else if(bv.kind==='dot'){
              ctx.beginPath();ctx.arc(bx,by,5.5,0,Math.PI*2);ctx.fillStyle=bv.color;ctx.fill();
            }else{
              ctx.font='14px ui-sans-serif,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(bv.text,bx,by+.5);
            }
            ctx.restore();
          }
          ctx.fillStyle=fg;
          ctx.font=`${isRoot?(el.plainMind?700:600):500} ${el.fontSize||15}px ui-sans-serif,system-ui,sans-serif`;
          ctx.textBaseline='middle';
          ctx.textAlign='center';
          const pad=(el.nodeShape==='diamond'?42:20)+badgePad;
          const lines=this.getMindNodeLines(ctx,el.text||'',Math.max(36,w-pad));
          const lh=(el.fontSize||15)*1.3;
          const startY=textCenterY-(lines.length-1)*lh/2;
          const textCenterX=el.x+badgePad/2+w/2;
          lines.forEach((line,i)=>ctx.fillText(line,textCenterX,startY+i*lh));
        }
      } else if (el.type === 'note') {
        const w=el.w||180,h=el.h||130;
        ctx.fillStyle=el.bgColor || (this.theme==='dark'?'#6f5b20':'#fff0a6'); ctx.shadowColor='rgba(0,0,0,.12)'; ctx.shadowBlur=8;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(el.x,el.y,w,h,6);else ctx.rect(el.x,el.y,w,h);ctx.fill();ctx.shadowColor='transparent';
        this.drawMarkdownNote(ctx,el);
      } else if (el.type === 'image') {
        const img=this.getCachedImage(el); if (img?.complete && img.naturalWidth) ctx.drawImage(img,el.x,el.y,el.w,el.h); else { ctx.setLineDash([6,5]); ctx.strokeStyle=img?.dataset?.failed==='true'?'#ef4444':'#8b8b8b'; ctx.strokeRect(el.x,el.y,el.w,el.h); }
      }
      ctx.restore();
    }

    roundedCornerRadius(el) {
      const shortSide=Math.min(Math.abs(Number(el.w)||0),Math.abs(Number(el.h)||0));
      if(!el.cornerSize)return Math.min(12,shortSide/2); // preserve existing roundrects
      const ratio=({S:.06,M:.14,L:.28,XL:.5})[el.cornerSize]??.14;
      return Math.min(shortSide/2,shortSide*ratio);
    }

    shapePathCommands(el) {
      if(el.type!=='speechbubble'&&el.type!=='downarrow')return null;
      const x=Math.min(el.x,el.x+el.w),y=Math.min(el.y,el.y+el.h),w=Math.abs(el.w),h=Math.abs(el.h);
      const p=(u,v)=>[x+w*u,y+h*v];
      if(el.type==='downarrow')return [
        ['M',...p(.37,0)],['L',...p(.63,0)],['L',...p(.63,.69)],
        ['L',...p(.92,.69)],['L',...p(.5,1)],['L',...p(.08,.69)],
        ['L',...p(.37,.69)],['Z']
      ];
      return [
        ['M',...p(.5,.02)],
        ['C',...p(.79,.02),...p(.98,.22),...p(.98,.49)],
        ['C',...p(.98,.77),...p(.77,.92),...p(.49,.92)],
        ['C',...p(.37,.92),...p(.29,.89),...p(.23,.86)],
        ['L',...p(.05,.99)],['L',...p(.14,.79)],
        ['C',...p(.06,.71),...p(.02,.61),...p(.02,.49)],
        ['C',...p(.02,.22),...p(.21,.02),...p(.5,.02)],
        ['Z']
      ];
    }

    geometryPath(ctx, el) {
      const x=el.x,y=el.y,w=el.w,h=el.h,cx=x+w/2,cy=y+h/2;
      ctx.beginPath();
      if (el.type==='rect') ctx.rect(x,y,w,h);
      else if(el.type==='roundrect'){const r=this.roundedCornerRadius(el);if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);}
      else if(el.type==='speechbubble'||el.type==='downarrow'){
        for(const [kind,...values] of this.shapePathCommands(el)){
          if(kind==='M')ctx.moveTo(...values);
          else if(kind==='L')ctx.lineTo(...values);
          else if(kind==='C')ctx.bezierCurveTo(...values);
          else if(kind==='Z')ctx.closePath();
        }
      }
      else if (el.type==='ellipse') ctx.ellipse(cx,cy,Math.abs(w/2),Math.abs(h/2),0,0,Math.PI*2);
      else if (el.type==='triangle') { ctx.moveTo(cx,y); ctx.lineTo(x+w,y+h); ctx.lineTo(x,y+h); ctx.closePath(); }
      else if (el.type==='diamond') { ctx.moveTo(cx,y); ctx.lineTo(x+w,cy); ctx.lineTo(cx,y+h); ctx.lineTo(x,cy); ctx.closePath(); }
      else if (el.type==='hexagon') { ctx.moveTo(x+w*.25,y); ctx.lineTo(x+w*.75,y); ctx.lineTo(x+w,cy); ctx.lineTo(x+w*.75,y+h); ctx.lineTo(x+w*.25,y+h); ctx.lineTo(x,cy); ctx.closePath(); }
      else if (el.type==='star') {
        const rx=Math.abs(w/2),ry=Math.abs(h/2); for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?0.45:1,px=cx+Math.cos(a)*rx*r,py=cy+Math.sin(a)*ry*r;i?ctx.lineTo(px,py):ctx.moveTo(px,py);} ctx.closePath();
      } else if (el.type==='cloud') {
        const ax=Math.min(x,x+w), ay=Math.min(y,y+h), aw=Math.abs(w), ah=Math.abs(h); const X=ax,Y=ay,W=aw,H=ah;
        ctx.moveTo(X+W*.18,Y+H*.78); ctx.bezierCurveTo(X-W*.04,Y+H*.78,X-W*.04,Y+H*.45,X+W*.22,Y+H*.45); ctx.bezierCurveTo(X+W*.25,Y+H*.16,X+W*.60,Y+H*.08,X+W*.72,Y+H*.36); ctx.bezierCurveTo(X+W*1.04,Y+H*.31,X+W*1.10,Y+H*.73,X+W*.82,Y+H*.78); ctx.closePath();
      }
    }

    wrapText(ctx,text,x,y,maxWidth,lineHeight,maxHeight=Infinity){
      const paragraphs=String(text).split('\n'); let yy=y;
      for(const para of paragraphs){ const words=para.split(/\s+/); let line=''; for(const word of words){ const test=line?`${line} ${word}`:word; if(ctx.measureText(test).width>maxWidth && line){ctx.fillText(line,x,yy);yy+=lineHeight;line=word;if(yy>y+maxHeight)return;} else line=test;} ctx.fillText(line,x,yy); yy+=lineHeight; if(yy>y+maxHeight)return; }
    }


    parseMarkdownInline(text){
      const src=String(text||'');const out=[];const re=/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;let i=0,m;
      while((m=re.exec(src))){if(m.index>i)out.push({text:src.slice(i,m.index)});const tok=m[0];if(tok.startsWith('**'))out.push({text:tok.slice(2,-2),bold:true});else if(tok.startsWith('`'))out.push({text:tok.slice(1,-1),code:true});else if(tok.startsWith('[')){const mm=tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);out.push({text:mm?mm[1]:tok,link:true});}else out.push({text:tok.slice(1,-1),italic:true});i=m.index+tok.length;}if(i<src.length)out.push({text:src.slice(i)});return out;
    }

    markdownNoteRows(ctx,el){
      const w=el.w||180,base=el.fontSize||16,maxW=Math.max(24,w-24),rows=[];
      const fontFor=(segment,size,weight)=>`${segment.italic?'italic ':'normal '}${segment.bold?'700':weight} ${size}px ${segment.code?'ui-monospace,SFMono-Regular,Menlo,monospace':'ui-sans-serif,system-ui,sans-serif'}`;
      ctx.save();
      for(const raw of String(el.text||'').split('\n')){
        let text=raw,size=base,weight='400',prefix='';const hm=text.match(/^(#{1,3})\s+(.*)$/);
        if(hm){size=base*(hm[1].length===1?1.55:hm[1].length===2?1.3:1.12);weight='700';text=hm[2];}else{const lm=text.match(/^\s*[-*+]\s+(.*)$/),nm=text.match(/^\s*(\d+)\.\s+(.*)$/);if(lm){prefix='• ';text=lm[1];}else if(nm){prefix=`${nm[1]}. `;text=nm[2];}}
        const pieces=[...(prefix?[{text:prefix,bold:weight>='600'}]:[]),...this.parseMarkdownInline(text)];let row={segments:[],size,weight,width:0,height:size*1.35};
        const pushRow=()=>{if(!row.segments.length)row.segments.push({text:' ',width:0});rows.push(row);row={segments:[],size,weight,width:0,height:size*1.35};};
        for(const segment of pieces){for(const ch of [...String(segment.text||'')]){ctx.font=fontFor(segment,size,weight);const cw=ctx.measureText(ch).width;if(row.width>0&&row.width+cw>maxW)pushRow();const styleKey=`${!!segment.bold}|${!!segment.italic}|${!!segment.code}|${!!segment.link}`,last=row.segments.at(-1);if(last?._styleKey===styleKey){last.text+=ch;last.width+=cw;}else row.segments.push({...segment,text:ch,width:cw,_styleKey:styleKey});row.width+=cw;}}
        pushRow();
      }
      ctx.restore();return rows;
    }

    drawMarkdownNote(ctx,el){
      const w=el.w||180,h=el.h||130,rows=this.markdownNoteRows(ctx,el),fg=el.color||(this.theme==='dark'?'#fff8dc':'#2b261d'),align=el.textAlign||'left',valign=el.verticalAlign||'top',total=rows.reduce((sum,row)=>sum+row.height,0),top=el.y+12,bottom=el.y+h-12;
      let y=valign==='bottom'?Math.max(top,bottom-total):valign==='middle'?Math.max(top,el.y+(h-total)/2):top;
      ctx.save();ctx.textBaseline='top';ctx.textAlign='left';
      for(const row of rows){if(y+row.height>bottom+1)break;let x=align==='center'?el.x+w/2-row.width/2:align==='right'?el.x+w-12-row.width:el.x+12;for(const seg of row.segments){const styleWeight=seg.bold?'700':row.weight,style=seg.italic?'italic ':'normal ',family=seg.code?'ui-monospace,SFMono-Regular,Menlo,monospace':'ui-sans-serif,system-ui,sans-serif';ctx.font=`${style}${styleWeight} ${row.size}px ${family}`;ctx.fillStyle=seg.link?'#2f6fed':fg;if(seg.code&&seg.width){ctx.save();ctx.fillStyle=this.theme==='dark'?'rgba(255,255,255,.10)':'rgba(31,31,31,.07)';ctx.fillRect(x-2,y-1,seg.width+4,row.size+3);ctx.restore();ctx.fillStyle=fg;}ctx.fillText(seg.text||' ',x,y);x+=seg.width||0;}y+=row.height;}
      ctx.restore();
    }
    getCachedImage(element) {
      const key=typeof element==='string'?element:(element?.assetId||element?.src);
      if (!key) return null;
      let img=this.imageCache.get(key);
      if (!img) {
        img=new Image();
        img.onload=()=>this.render();
        img.onerror=()=>{img.dataset.failed='true';this.render();};
        this.imageCache.set(key,img);
        if(typeof element==='object'&&element.assetId)this.store.getAssetUrl(element.assetId).then(url=>{if(url)img.src=url;else img.dataset.failed='true';}).catch(()=>{img.dataset.failed='true';});
        else img.src=typeof element==='string'?element:element.src;
      }
      return img;
    }

    // ---------- selection ----------
    getElementBBox(el) {
      if(el?.type==='mindedge')return this.getRawElementBBox(el);
      return QDVector.transformBounds(this.getRawElementBBox(el),QDVector.matrix(el));
    }

    getRawElementBBox(el) {
      if(el?.type==='path')return QDVector.pathBounds(el);
      if (!el) return null;
      if(el.type==='mindedge'){const pts=this.mindEdgeSamplePoints(el);if(!pts.length)return null;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const q of pts){minX=Math.min(minX,q.x);minY=Math.min(minY,q.y);maxX=Math.max(maxX,q.x);maxY=Math.max(maxY,q.y);}const pad=8/this.scale;return{x:minX-pad,y:minY-pad,w:Math.max(1,maxX-minX+pad*2),h:Math.max(1,maxY-minY+pad*2)};}
      if(el.type==='arrow'){const g=this.arrowGeometry(el),head=this.arrowHeadPoints(el),xs=[el.x,el.x+(el.w||0),g.cx,...head.map(p=>p.x)],ys=[el.y,el.y+(el.h||0),g.cy,...head.map(p=>p.y)],pad=Math.max(4,(el.size||4));return{x:Math.min(...xs)-pad,y:Math.min(...ys)-pad,w:Math.max(...xs)-Math.min(...xs)+pad*2,h:Math.max(...ys)-Math.min(...ys)+pad*2};}
      if(el.type==='line'){const x1=el.x,y1=el.y,x2=el.x+(el.w||0),y2=el.y+(el.h||0),pad=Math.max(8,(el.size||4)*1.5)/this.scale;return{x:Math.min(x1,x2)-pad,y:Math.min(y1,y2)-pad,w:Math.abs(x2-x1)+pad*2,h:Math.abs(y2-y1)+pad*2};}
      if (el.type==='draw'||el.type==='highlight') {
        if (!el.points?.length) return null;
        let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
        for(const p of el.points){minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);} const pad=(el.size||4)*2;
        return {x:minX-pad,y:minY-pad,w:Math.max(1,maxX-minX+pad*2),h:Math.max(1,maxY-minY+pad*2)};
      }
      if (el.type==='text') {
        const layout=this.measureTextLayout(el);
        el.w=layout.width;el.h=layout.height;
        return {x:el.x,y:el.y,w:layout.width,h:layout.height};
      }
      const pad=['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow','boundary'].includes(el.type)&&el.stroke!=='none'?Math.max(0,(el.size||2)/2):0;
      return {x:Math.min(el.x,el.x+(el.w||0))-pad,y:Math.min(el.y,el.y+(el.h||0))-pad,w:Math.abs(el.w||1)+pad*2,h:Math.abs(el.h||1)+pad*2};
    }

    contentBounds() { return this.getElementsBBox(this.elements.filter(el=>this.isElementVisible(el))); }

    isElementVisible(el) {
      if(!el)return false;
      if(el.hidden)return false;
      if(el.groupId&&globalThis.QDGroups.ancestors(el.groupId,this.groups).some(id=>this.groups.find(g=>g.id===id)?.hidden))return false;
      if(el.type==='mindedge'){
        const from=this.elements.find(node=>node.id===el.fromId),to=this.elements.find(node=>node.id===el.toId);
        return !!from&&!!to&&this.isElementVisible(from)&&this.isElementVisible(to);
      }
      if(el.type!=='mindnode')return true;
      const seen=new Set();let current=el;
      while(current?.parentId&&!seen.has(current.id)){seen.add(current.id);const parent=this.elements.find(node=>node.id===current.parentId&&node.type==='mindnode');if(!parent)break;if(parent.collapsed)return false;current=parent;}
      return true;
    }

    isElementLocked(el){
      if(!el)return false;
      return !!el.locked||!!(el.groupId&&globalThis.QDGroups.ancestors(el.groupId,this.groups).some(id=>this.groups.find(g=>g.id===id)?.locked));
    }

    getElementsBBox(items) {
      let out=null;
      for(const el of items||[]){const b=this.getElementBBox(el);if(!b)continue;if(!out)out={...b};else{const x=Math.min(out.x,b.x),y=Math.min(out.y,b.y),r=Math.max(out.x+out.w,b.x+b.w),bt=Math.max(out.y+out.h,b.y+b.h);out={x,y,w:r-x,h:bt-y};}}
      return out;
    }

    getSelectedElements() {
      const list=(this.selectedElements||[]).filter(el=>this.elements.includes(el));
      if(list.length!==this.selectedElements.length)this.selectedElements=list;
      this.selectedElement=list[list.length-1]||null;
      return list;
    }

    expandGroupedItems(items) {
      if(this.isolationGroupId){
        const output=[],seen=new Set();
        for(const element of items||[]){
          const chain=globalThis.QDGroups.ancestors(element.groupId,this.groups),index=chain.indexOf(this.isolationGroupId);
          const members=index<0?globalThis.QDGroups.expandSelection([element],this.groups,this.elements)
            :index===0?[element]:globalThis.QDGroups.leafMembers(chain[index-1],this.groups,this.elements);
          for(const member of members)if(!seen.has(member.id)){seen.add(member.id);output.push(member);}
        }
        return output;
      }
      return globalThis.QDGroups.expandSelection(items,this.groups,this.elements);
    }

    setSelection(items, expandGroups=true) {
      const source=expandGroups?this.expandGroupedItems(items):items;
      const seen=new Set();
      this.selectedElements=(source||[]).filter(el=>el&&this.elements.includes(el)&&!seen.has(el.id)&&(seen.add(el.id),true));
      this.selectedElement=this.selectedElements[this.selectedElements.length-1]||null;
      if(this.cropTarget&&!this.selectedElements.includes(this.cropTarget)){this.cropTarget=null;this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.remove('crop-mode');}
      if(this.watermarkTarget&&!this.selectedElements.includes(this.watermarkTarget)){this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');}
      this.updateHistoryUI();this.updateMindStyleUI?.();this.syncSizeLevelUI?.();
      this.renderLayersPanel();
      const arrow=this.selectedElements.length===1&&this.selectedElements[0].type==='arrow'?this.selectedElements[0]:null;
      if(arrow)this.updateTextSizeUI?.(arrow.arrowHeadSize||'M',true,'arrow');
      else if(this.sizeControlMode==='arrow'&&this.currentTool!=='arrow')this.updateTextSizeUI?.(this.currentArrowHeadSize,false,'arrow');
    }

    clearSelection() {
      if(this.cropTarget){this.cropTarget=null;this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.remove('crop-mode');}
      if(this.watermarkTarget){this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');}
      this.selectedElements=[];this.selectedElement=null;this.updateHistoryUI();this.updateMindStyleUI?.();this.syncSizeLevelUI?.();
      this.renderLayersPanel();
      if(this.sizeControlMode==='arrow'&&this.currentTool!=='arrow')this.updateTextSizeUI?.(this.currentArrowHeadSize,false,'arrow');
    }

    getSelectionBBox() { return this.getElementsBBox(this.getSelectedElements()); }
    pointInElement(p, el) {
      if(el?.type==='mindedge')return this.pointNearMindEdge(p,el,9/this.scale);
      return this.pointInRawElement(QDVector.point(QDVector.inverse(QDVector.matrix(el)),p),el);
    }
    pointInRawElement(p, el) {
      if(clamp(el?.opacity==null?1:Number(el.opacity),0,1)<=0)return false;
      if(el?.type==='path')return this.pointInVectorPath(p,el);
      if(el?.type==='arrow')return this.pointNearArrow(p,el,10/this.scale);
      if(el?.type==='line')return QDCore.pointSegmentDistance(p,{x:el.x,y:el.y},{x:el.x+(el.w||0),y:el.y+(el.h||0)})<=Math.max(8,(el.size||4)*1.5)/this.scale;
      if(el?.type==='draw'||el?.type==='highlight'){
        const points=el.points||[],tolerance=Math.max(8,(el.type==='highlight'?(el.size||4)*4:(el.size||4)*1.5))/this.scale;
        if(el.type==='draw'&&el.fill&&el.fill!=='none'&&this.isClosedFreehand(el)){this.ctx.save();this.ctx.setTransform(1,0,0,1,0,0);this.traceFreehandPath(this.ctx,el,true);const inside=this.ctx.isPointInPath(p.x,p.y);this.ctx.restore();if(inside)return true;}
        if(points.length===1)return Math.hypot(p.x-points[0].x,p.y-points[0].y)<=tolerance;
        for(let i=1;i<points.length;i++)if(QDCore.pointSegmentDistance(p,points[i-1],points[i])<=tolerance)return true;
        return false;
      }
      if(el?.type==='boundary'){
        const x=Math.min(el.x,el.x+(el.w||0)),y=Math.min(el.y,el.y+(el.h||0)),w=Math.abs(el.w||160),h=Math.abs(el.h||90),tol=12/this.scale;
        if(p.x<x-tol||p.x>x+w+tol||p.y<y-tol||p.y>y+h+tol)return false;
        const nearBorder=Math.abs(p.x-x)<=tol||Math.abs(p.x-(x+w))<=tol||Math.abs(p.y-y)<=tol||Math.abs(p.y-(y+h))<=tol;
        const inHeader=!!el.text&&p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+Math.max(28,(el.fontSize||13)+18);
        return nearBorder||inHeader;
      }
      if(['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow'].includes(el?.type)){
        this.ctx.save();this.ctx.setTransform(1,0,0,1,0,0);this.geometryPath(this.ctx,el);const fillHit=el.fill&&el.fill!=='none'&&this.ctx.isPointInPath(p.x,p.y);if(fillHit){this.ctx.restore();return true;}
        if(el.stroke!=='none'&&this.ctx.isPointInStroke){this.ctx.lineWidth=Math.max(10,(el.size||2)*2)/this.scale;const hit=this.ctx.isPointInStroke(p.x,p.y);this.ctx.restore();return hit;}this.ctx.restore();return false;
      }
      const b=this.getRawElementBBox(el); return !!b && p.x>=b.x-8/this.scale&&p.x<=b.x+b.w+8/this.scale&&p.y>=b.y-8/this.scale&&p.y<=b.y+b.h+8/this.scale;
    }
    rectFromPoints(a,b) { return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}; }
    rectIntersects(a,b) { return a.x<=b.x+b.w && a.x+a.w>=b.x && a.y<=b.y+b.h && a.y+a.h>=b.y; }
    selectInRect(rect) { return this.elements.filter(el=>this.isElementVisible(el)&&!this.isElementLocked(el)&&(()=>{const b=this.getElementBBox(el);return b&&this.rectIntersects(rect,b);})()); }

    selectionHandlesForBBox(b) {
      if(!b)return [];
      return [['nw',b.x,b.y],['n',b.x+b.w/2,b.y],['ne',b.x+b.w,b.y],['e',b.x+b.w,b.y+b.h/2],['se',b.x+b.w,b.y+b.h],['s',b.x+b.w/2,b.y+b.h],['sw',b.x,b.y+b.h],['w',b.x,b.y+b.h/2]].map(([name,x,y])=>({name,x,y}));
    }

    hitHandle(p) {
      const items=this.getSelectedElements();if(items.length===1&&['mindedge','arrow'].includes(items[0].type))return null;
      const r=8/this.scale; for(const h of this.selectionFrameHandles(this.getSelectionFrame(items),items)) if(Math.hypot(p.x-h.x,p.y-h.y)<=r)return h.name; return null;
    }

    drawCurrentSelection(ctx) {
      const items=this.getSelectedElements(); if(!items.length)return;
      if(items.length===1){
        const el=items[0];
        if(el.type==='mindedge'){this.drawMindEdge(ctx,el,true);if(el.objectLink)this.drawObjectLinkHandles(ctx,el);return;}
        if(el.type==='arrow'){ctx.save();if(el.transform)ctx.transform(...el.transform);this.drawArrowSelection(ctx,el);ctx.restore();this.drawSelectionFrame(ctx,this.getSelectionFrame([el]),false);return;}
        this.drawSelectionFrame(ctx,this.getSelectionFrame([el]),true);
        if(el.type==='mindnode'){this.drawMindAnchors(ctx,el);this.drawMindQuickAdd?.(ctx,el);}
        return;
      }
      for(const el of items){if(el.type==='mindedge')this.drawMindEdge(ctx,el,true);else this.drawSelectionFrame(ctx,this.getSelectionFrame([el]),false,.35);}
      this.drawSelectionFrame(ctx,this.getSelectionFrame(),true,1);
    }

    drawMarquee(ctx,rect) {
      ctx.save();const c=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';ctx.strokeStyle=c;ctx.fillStyle=c;ctx.globalAlpha=.11;ctx.fillRect(rect.x,rect.y,rect.w,rect.h);ctx.globalAlpha=.9;ctx.lineWidth=1.2/this.scale;ctx.setLineDash([6/this.scale,4/this.scale]);ctx.strokeRect(rect.x,rect.y,rect.w,rect.h);ctx.restore();
    }

    drawCropOverlay(ctx){
      const image=this.cropTarget;if(!image||!this.elements.includes(image))return;const bounds=this.getRawElementBBox(image),crop=this.cropRect;
      ctx.save();if(image.transform)ctx.transform(...image.transform);ctx.fillStyle='rgba(15,18,24,.34)';
      if(crop&&crop.w>0&&crop.h>0){const right=bounds.x+bounds.w,bottom=bounds.y+bounds.h,cropRight=crop.x+crop.w,cropBottom=crop.y+crop.h;ctx.fillRect(bounds.x,bounds.y,bounds.w,Math.max(0,crop.y-bounds.y));ctx.fillRect(bounds.x,cropBottom,bounds.w,Math.max(0,bottom-cropBottom));ctx.fillRect(bounds.x,crop.y,Math.max(0,crop.x-bounds.x),crop.h);ctx.fillRect(cropRight,crop.y,Math.max(0,right-cropRight),crop.h);const color=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';ctx.strokeStyle='#fff';ctx.lineWidth=3/this.scale;ctx.strokeRect(crop.x,crop.y,crop.w,crop.h);ctx.strokeStyle=color;ctx.lineWidth=1.4/this.scale;ctx.strokeRect(crop.x,crop.y,crop.w,crop.h);ctx.globalAlpha=.48;ctx.strokeStyle='#fff';ctx.lineWidth=.8/this.scale;for(const ratio of [1/3,2/3]){ctx.beginPath();ctx.moveTo(crop.x+crop.w*ratio,crop.y);ctx.lineTo(crop.x+crop.w*ratio,cropBottom);ctx.moveTo(crop.x,crop.y+crop.h*ratio);ctx.lineTo(cropRight,crop.y+crop.h*ratio);ctx.stroke();}}
      else{ctx.globalAlpha=.15;ctx.fillRect(bounds.x,bounds.y,bounds.w,bounds.h);}
      ctx.restore();
      if(crop&&crop.w>0&&crop.h>0){ctx.save();ctx.fillStyle='#fff';ctx.strokeStyle='#2f6fed';ctx.lineWidth=1/this.scale;const size=7/this.scale;for(const h of this.cropHandles()){ctx.fillRect(h.x-size/2,h.y-size/2,size,size);ctx.strokeRect(h.x-size/2,h.y-size/2,size,size);}ctx.restore();}
    }

    drawWatermarkOverlay(ctx){
      const image=this.watermarkTarget;if(!image||!this.elements.includes(image))return;const bounds=this.getRawElementBBox(image),region=this.watermarkRect;
      ctx.save();if(image.transform)ctx.transform(...image.transform);ctx.fillStyle='rgba(239,51,56,.12)';ctx.strokeStyle='#ef3338';ctx.lineWidth=1.5/this.scale;ctx.setLineDash([6/this.scale,4/this.scale]);
      if(region&&region.w>0&&region.h>0){ctx.fillRect(region.x,region.y,region.w,region.h);ctx.strokeRect(region.x,region.y,region.w,region.h);}
      else{ctx.globalAlpha=.75;ctx.strokeRect(bounds.x,bounds.y,bounds.w,bounds.h);}
      ctx.restore();
    }

    rebuildSpatialIndex(){this.spatialIndex.clear();const cell=256;for(const el of this.elements){if(!this.isElementVisible(el))continue;const b=this.getElementBBox(el);if(!b)continue;const x0=Math.floor(b.x/cell),x1=Math.floor((b.x+b.w)/cell),y0=Math.floor(b.y/cell),y1=Math.floor((b.y+b.h)/cell);for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const key=`${x}:${y}`;if(!this.spatialIndex.has(key))this.spatialIndex.set(key,[]);this.spatialIndex.get(key).push(el);}}this.spatialDirty=false;}
    selectAt(p) { if(this.spatialDirty)this.rebuildSpatialIndex();const candidates=this.spatialIndex.get(`${Math.floor(p.x/256)}:${Math.floor(p.y/256)}`)||[];return [...candidates].reverse().find(el=>!this.isElementLocked(el)&&this.pointInElement(p,el))||null; }
    moveElement(el,dx,dy) { if(el.type==='mindedge')return;if(el.transform||el.type==='path'){el.transform=QDVector.multiply([1,0,0,1,dx,dy],QDVector.matrix(el));return;}if(el.points) for(const p of el.points){p.x+=dx;p.y+=dy;} else {el.x+=dx;el.y+=dy;} }
    moveSelected(dx,dy) { for(const el of this.getSelectedElements())this.moveElement(el,dx,dy); }

    alignmentAnchors(box) { return {left:box.x,center:box.x+box.w/2,right:box.x+box.w,top:box.y,middle:box.y+box.h/2,bottom:box.y+box.h}; }

    calculateGridDrag(origins,dx,dy) {
      const originalBox=this.getElementsBBox(origins);
      this.smartGuides=null;
      if(!originalBox)return{dx,dy};
      const proposed={x:originalBox.x+dx,y:originalBox.y+dy,w:originalBox.w,h:originalBox.h};
      const threshold=5/this.scale,selected=new Set(origins.map(el=>el.id));
      const anchors=this.alignmentAnchors(proposed),margin=120/this.scale;
      const viewport={x:-this.offsetX/this.scale-margin,y:-this.offsetY/this.scale-margin,w:this.width/this.scale+2*margin,h:this.height/this.scale+2*margin};
      let bestX=null,bestY=null;
      const matches=(first,second,axis)=>{
        const delta=second.value-first.value,abs=Math.abs(delta);
        if(abs>threshold)return;
        const result={delta,line:second.value,priority:abs,axis};
        if(axis==='x'&&(!bestX||result.priority<bestX.priority))bestX=result;
        if(axis==='y'&&(!bestY||result.priority<bestY.priority))bestY=result;
      };
      const xKeys=['left','center','right'],yKeys=['top','middle','bottom'];
      const others=[];
      for(const el of this.elements){
        if(selected.has(el.id)||!this.isElementVisible(el)||el.type==='mindedge')continue;
        const box=this.getElementBBox(el);
        if(!box||!this.rectIntersects(box,viewport))continue;
        others.push(box);
        const a=this.alignmentAnchors(box);
        for(const key of xKeys)matches({value:anchors[key]},{value:a[key]},'x');
        for(const key of yKeys)matches({value:anchors[key]},{value:a[key]},'y');
      }
      if(bestX)dx+=bestX.delta;
      else if(this.snapToGrid){
        const delta=Math.round(proposed.x/24)*24-proposed.x;
        if(Math.abs(delta)<=4/this.scale)dx+=delta;
      }
      if(bestY)dy+=bestY.delta;
      else if(this.snapToGrid){
        const delta=Math.round(proposed.y/24)*24-proposed.y;
        if(Math.abs(delta)<=4/this.scale)dy+=delta;
      }
      if(bestX||bestY){
        const moved={...proposed,x:originalBox.x+dx,y:originalBox.y+dy};
        const left=others.filter(box=>box.x+box.w<=moved.x).sort((a,b)=>b.x+b.w-(a.x+a.w))[0];
        const right=others.filter(box=>box.x>=moved.x+moved.w).sort((a,b)=>a.x-b.x)[0];
        const top=others.filter(box=>box.y+box.h<=moved.y).sort((a,b)=>b.y+b.h-(a.y+a.h))[0];
        const bottom=others.filter(box=>box.y>=moved.y+moved.h).sort((a,b)=>a.y-b.y)[0];
        let equalX=null,equalY=null;
        if(left&&right){
          const a=moved.x-(left.x+left.w),b=right.x-(moved.x+moved.w);
          if(a>0&&b>0&&Math.abs(a-b)<=threshold)equalX={a,b,y:moved.y+moved.h/2};
        }
        if(top&&bottom){
          const a=moved.y-(top.y+top.h),b=bottom.y-(moved.y+moved.h);
          if(a>0&&b>0&&Math.abs(a-b)<=threshold)equalY={a,b,x:moved.x+moved.w/2};
        }
        this.smartGuides={x:bestX?.line??null,y:bestY?.line??null,equalX,equalY,box:moved};
      }
      return{dx,dy};
    }

    drawSmartGuides(ctx){
      const g=this.smartGuides;if(!g)return;
      const left=-this.offsetX/this.scale,right=left+this.width/this.scale,top=-this.offsetY/this.scale,bottom=top+this.height/this.scale;
      ctx.save();ctx.strokeStyle='#d122b8';ctx.fillStyle='#d122b8';ctx.lineWidth=1/this.scale;ctx.setLineDash([4/this.scale,3/this.scale]);
      if(g.x!=null){ctx.beginPath();ctx.moveTo(g.x,top);ctx.lineTo(g.x,bottom);ctx.stroke();}
      if(g.y!=null){ctx.beginPath();ctx.moveTo(left,g.y);ctx.lineTo(right,g.y);ctx.stroke();}
      ctx.setLineDash([]);ctx.font=`${11/this.scale}px ui-sans-serif,system-ui,sans-serif`;
      if(g.equalX){ctx.fillText(`↔ ${Math.round((g.equalX.a+g.equalX.b)/2)}`,g.box.x+g.box.w/2,g.equalX.y);}
      if(g.equalY){ctx.fillText(`↕ ${Math.round((g.equalY.a+g.equalY.b)/2)}`,g.equalY.x,g.box.y+g.box.h/2);}
      ctx.restore();
    }

    snapWorldPoint(p){return this.snapToGrid?{...p,x:Math.round(p.x/24)*24,y:Math.round(p.y/24)*24}:p;}

    alignSelected(mode){
      const units=globalThis.QDGroups.selectionUnits(this.getSelectedElements().filter(el=>el.type!=='mindedge'),this.groups,this.elements);
      if(units.length<2){this.toast('至少选择两个对象或群组才能对齐。');return;}
      const outer=this.getElementsBBox(units.flatMap(unit=>unit.members)),target=this.alignmentAnchors(outer);
      for(const unit of units){const box=this.getElementsBBox(unit.members),a=this.alignmentAnchors(box);let dx=0,dy=0;if(mode==='left')dx=target.left-a.left;if(mode==='right')dx=target.right-a.right;if(mode==='hcenter')dx=target.center-a.center;if(mode==='top')dy=target.top-a.top;if(mode==='bottom')dy=target.bottom-a.bottom;if(mode==='vcenter')dy=target.middle-a.middle;for(const el of unit.members)this.moveElement(el,dx,dy);}this.commit();this.render();
    }

    centerSelectedBoth(){
      const units=globalThis.QDGroups.selectionUnits(this.getSelectedElements().filter(el=>el.type!=='mindedge'),this.groups,this.elements);
      if(units.length<2){this.toast('至少选择两个对象或群组才能中心对齐。');return;}
      const outer=this.getElementsBBox(units.flatMap(unit=>unit.members));if(!outer)return;const target=this.alignmentAnchors(outer);
      for(const unit of units){const box=this.getElementsBBox(unit.members);if(!box)continue;const a=this.alignmentAnchors(box),dx=target.center-a.center,dy=target.middle-a.middle;for(const el of unit.members)this.moveElement(el,dx,dy);}
      this.commit();this.render();
    }

    distributeSelected(axis){
      const units=globalThis.QDGroups.selectionUnits(this.getSelectedElements().filter(el=>el.type!=='mindedge'),this.groups,this.elements);if(units.length<3){this.toast('至少选择三个对象或群组才能等间距分布。');return;}const data=units.map(unit=>({unit,box:this.getElementsBBox(unit.members)})).filter(item=>item.box).sort((a,b)=>axis==='x'?a.box.x-b.box.x:a.box.y-b.box.y),first=data[0].box,last=data.at(-1).box,total=data.reduce((sum,item)=>sum+(axis==='x'?item.box.w:item.box.h),0),span=axis==='x'?last.x+last.w-first.x:last.y+last.h-first.y,gap=(span-total)/(data.length-1);let cursor=axis==='x'?first.x:first.y;for(const item of data){const current=axis==='x'?item.box.x:item.box.y,dx=axis==='x'?cursor-current:0,dy=axis==='y'?cursor-current:0;for(const el of item.unit.members)this.moveElement(el,dx,dy);cursor+=(axis==='x'?item.box.w:item.box.h)+gap;}this.commit();this.render();
    }

    // Unified scaling standard:
    // - Corner handles (nw/ne/sw/se): proportional by default; Shift unlocks free resize.
    // - Side handles (n/s/e/w): single-axis width/height by default; Shift scales proportionally.
    // - Alt/Option: resize symmetrically around selection center.
    // - Text: corner handles scale fontSize proportionally (never matrix-squashing glyphs!);
    //   e/w side handles adjust line-wrap width (converting art text to paragraph text).
    resizeSelection(handle,p,shiftKey=false,fromCenter=false) {
      const st=this.resizeStart;if(!st?.bbox)return;
      const isCorner=handle.length===2;
      const singleText=st.elements.length===1&&st.elements[0].type==='text';
      const keepAspect=isCorner?(singleText?true:!shiftKey):!!shiftKey;
      const frameMatrix=st.frame?.matrix||[1,0,0,1,0,0];
      const frameRotated=!!st.frame&&(Math.abs(frameMatrix[1])>1e-8||Math.abs(frameMatrix[2])>1e-8);
      const invFrame=QDVector.inverse(frameMatrix);
      if(st.frame)p=QDVector.point(invFrame,p);
      if(!frameRotated&&this.snapToGrid){
        const snap=v=>Math.abs(Math.round(v/24)*24-v)<=4/this.scale?Math.round(v/24)*24:v;
        p={...p,x:snap(p.x),y:snap(p.y)};
      }
      const ob=st.bbox,minSize=2/this.scale,cx=ob.x+ob.w/2,cy=ob.y+ob.h/2;
      let left=ob.x,top=ob.y,right=ob.x+ob.w,bottom=ob.y+ob.h;
      if(fromCenter){
        const halfW=handle==='n'||handle==='s'?ob.w/2:Math.max(minSize/2,Math.abs(p.x-cx));
        const halfH=handle==='e'||handle==='w'?ob.h/2:Math.max(minSize/2,Math.abs(p.y-cy));
        left=cx-halfW;right=cx+halfW;top=cy-halfH;bottom=cy+halfH;
        if(keepAspect&&ob.w>0&&ob.h>0){
          const aspect=ob.w/ob.h;
          let width=right-left,height=bottom-top;
          if(handle==='e'||handle==='w')height=width/aspect;
          else if(handle==='n'||handle==='s')width=height*aspect;
          else if(width/ob.w>=height/ob.h)height=width/aspect;
          else width=height*aspect;
          left=cx-width/2;right=cx+width/2;top=cy-height/2;bottom=cy+height/2;
        }
      }else{
        if(handle.includes('w'))left=p.x;if(handle.includes('e'))right=p.x;if(handle.includes('n'))top=p.y;if(handle.includes('s'))bottom=p.y;
        if(handle==='n'||handle==='s'){left=ob.x;right=ob.x+ob.w;}if(handle==='e'||handle==='w'){top=ob.y;bottom=ob.y+ob.h;}
        if(keepAspect&&ob.w>0&&ob.h>0){
          const aspect=ob.w/ob.h;
          if(isCorner){const anchorX=handle.includes('w')?ob.x+ob.w:ob.x,anchorY=handle.includes('n')?ob.y+ob.h:ob.y;let width=Math.max(minSize,Math.abs(p.x-anchorX)),height=Math.max(minSize,Math.abs(p.y-anchorY));if(width/ob.w>=height/ob.h)height=width/aspect;else width=height*aspect;if(handle.includes('w')){left=anchorX-width;right=anchorX;}else{left=anchorX;right=anchorX+width;}if(handle.includes('n')){top=anchorY-height;bottom=anchorY;}else{top=anchorY;bottom=anchorY+height;}}
          else if(handle==='e'||handle==='w'){const width=Math.max(minSize,Math.abs((handle==='e'?right:left)-(handle==='e'?ob.x:ob.x+ob.w))),height=width/aspect;top=cy-height/2;bottom=cy+height/2;if(handle==='e'){left=ob.x;right=ob.x+width;}else{left=ob.x+ob.w-width;right=ob.x+ob.w;}}
          else{const height=Math.max(minSize,Math.abs((handle==='s'?bottom:top)-(handle==='s'?ob.y:ob.y+ob.h))),width=height*aspect;left=cx-width/2;right=cx+width/2;if(handle==='s'){top=ob.y;bottom=ob.y+height;}else{top=ob.y+ob.h-height;bottom=ob.y+ob.h;}}
        }
      }
      const nb={x:Math.min(left,right),y:Math.min(top,bottom),w:Math.max(minSize,Math.abs(right-left)),h:Math.max(minSize,Math.abs(bottom-top))};
      const sx=nb.w/Math.max(1e-6,ob.w),sy=nb.h/Math.max(1e-6,ob.h),uniform=Math.sqrt(Math.max(1e-6,sx*sy));
      const tx=(x,y)=>({x:nb.x+(x-ob.x)*sx,y:nb.y+(y-ob.y)*sy});
      const local=[sx,0,0,sy,nb.x-ob.x*sx,nb.y-ob.y*sy];
      const world=st.frame?QDVector.multiply(frameMatrix,QDVector.multiply(local,invFrame)):local;

      for(const src of st.elements){
        const el=this.elements.find(e=>e.id===src.id);if(!el)continue;
        if(src.type==='mindedge'&&st.elements.some(node=>node.id===src.fromId||node.id===src.toId))continue;

        if(src.type==='text'){
          const srcMat=QDVector.matrix(src);
          const angle=Math.atan2(srcMat[1],srcMat[0]);
          const oldScale=Math.hypot(srcMat[0],srcMat[1])||1;
          const baseFs=(src.fontSize||18)*oldScale;
          const localOrigin=QDVector.point(invFrame,QDVector.point(srcMat,{x:src.x||0,y:src.y||0}));
          const nextOriginWorld=QDVector.point(frameMatrix,tx(localOrigin.x,localOrigin.y));
          if(!isCorner&&(handle==='e'||handle==='w')&&!keepAspect){
            // Dragging left/right edge adjusts wrapping box width without distorting font size.
            el.textMode='paragraph';
            el.fontSize=clamp(Math.round(baseFs*10)/10,8,288);
            el.w=Math.max(32,Math.abs((src.w||80)*oldScale*sx));
            el.h=Math.max(el.fontSize*1.2,Math.abs((src.h||el.fontSize*1.3)*oldScale));
          }else if(!isCorner&&(handle==='n'||handle==='s')&&!keepAspect){
            el.textMode='paragraph';
            el.fontSize=clamp(Math.round(baseFs*10)/10,8,288);
            el.w=Math.max(32,Math.abs((src.w||80)*oldScale));
            el.h=Math.max(el.fontSize*1.2,Math.abs((src.h||el.fontSize*1.3)*oldScale*sy));
          }else{
            // Corner handle (or proportional resize): scale real fontSize cleanly!
            const factor=keepAspect?sx:uniform;
            el.fontSize=clamp(Math.round(baseFs*factor*10)/10,8,288);
            if(src.textMode==='paragraph'){
              el.w=Math.max(32,Math.abs((src.w||80)*oldScale*sx));
              el.h=Math.max(el.fontSize*1.2,Math.abs((src.h||el.fontSize*1.3)*oldScale*sy));
            }
          }
          if(Math.abs(angle)>1e-6){
            el.x=0;el.y=0;
            const c=Math.cos(angle),s=Math.sin(angle);
            el.transform=[c,s,-s,c,nextOriginWorld.x,nextOriginWorld.y];
          }else{
            delete el.transform;
            el.x=nextOriginWorld.x;el.y=nextOriginWorld.y;
          }
          this.updateTextMetrics(el);
          if(st.elements.length===1){
            this.currentTextSize=Math.round(el.fontSize);
            if(typeof document!=='undefined'&&!$('#text-size-control')?.hidden)this.updateTextSizeUI?.(this.currentTextSize,true,'text');
          }
          continue;
        }

        if(src.type==='note'||src.type==='mindnode'){
          const srcMat=QDVector.matrix(src);
          const angle=Math.atan2(srcMat[1],srcMat[0]);
          const oldScaleX=Math.hypot(srcMat[0],srcMat[1])||1,oldScaleY=Math.hypot(srcMat[2],srcMat[3])||1;
          const localOrigin=QDVector.point(invFrame,QDVector.point(srcMat,{x:src.x||0,y:src.y||0}));
          const nextOriginWorld=QDVector.point(frameMatrix,tx(localOrigin.x,localOrigin.y));
          const minW=src.type==='note'?80:64,minH=src.type==='note'?56:30;
          el.w=Math.max(minW,Math.abs((src.w||120)*oldScaleX*sx));
          el.h=Math.max(minH,Math.abs((src.h||44)*oldScaleY*sy));
          if(src.type==='mindnode'&&src.imageAssetId){
            el.imageHeight=clamp(Math.round((src.imageHeight||92)*oldScaleY*sy),40,Math.max(40,Math.round(el.h-32)));
          }
          if(isCorner&&keepAspect){
            el.fontSize=clamp(Math.round((src.fontSize||(src.type==='note'?16:15))*oldScaleX*sx*10)/10,8,144);
          }
          if(Math.abs(angle)>1e-6){
            el.x=0;el.y=0;
            const c=Math.cos(angle),s=Math.sin(angle);
            el.transform=[c,s,-s,c,nextOriginWorld.x,nextOriginWorld.y];
          }else{
            delete el.transform;
            el.x=nextOriginWorld.x;el.y=nextOriginWorld.y;
          }
          continue;
        }

        // Single non-path/non-freehand element (including rotated/flipped image or shape):
        // nb is already in src's own frameMatrix space, so keep src.transform untouched
        // and update local x/y/w/h directly — 100% shear-free even on Shift non-uniform resize!
        if(st.elements.length===1&&!src.points&&src.type!=='path'){
          const pad=['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow'].includes(src.type)&&src.stroke!=='none'?Math.max(0,(src.size||2)/2):0;
          if(src.transform)el.transform=[...src.transform];else delete el.transform;
          if(src.type==='line'||src.type==='arrow'){
            const a=tx(src.x||0,src.y||0),z=tx((src.x||0)+(src.w||0),(src.y||0)+(src.h||0));
            el.x=a.x;el.y=a.y;el.w=z.x-a.x;el.h=z.y-a.y;
          }else{
            el.x=nb.x+pad;el.y=nb.y+pad;
            el.w=Math.max(minSize,nb.w-pad*2);el.h=Math.max(minSize,nb.h-pad*2);
          }
          continue;
        }

        const srcRotated=!!src.transform&&(Math.abs(src.transform[1])>1e-8||Math.abs(src.transform[2])>1e-8);
        if(srcRotated||frameRotated||(st.elements.length>1&&src.transform)){
          el.transform=QDVector.multiply(world,QDVector.matrix(src));
          continue;
        }

        if(src.type==='path'&&Array.isArray(src.paths)){el.paths=src.paths.map(path=>({...path,nodes:path.nodes.map(node=>{const anchor=tx(node.x,node.y),next={...node,...anchor};for(const key of ['in','out'])if(node[key])next[key]=tx(node[key].x,node[key].y);return next;})}));continue;}
        if(src.points){el.points=src.points.map(q=>({...q,...tx(q.x,q.y)}));continue;}
        const a=tx(src.x||0,src.y||0),z=tx((src.x||0)+(src.w||0),(src.y||0)+(src.h||0));
        el.x=Math.min(a.x,z.x);el.y=Math.min(a.y,z.y);
        el.w=Math.abs(z.x-a.x);el.h=Math.abs(z.y-a.y);
      }
      this.spatialDirty=true;
    }

    cloneElements(items) {
      const source=[...(items||[])],sourceIds=new Set(source.map(el=>el.id));
      for(const edge of this.elements.filter(el=>el.type==='mindedge'))if(!sourceIds.has(edge.id)&&((sourceIds.has(edge.fromId)&&sourceIds.has(edge.toId))||(sourceIds.has(edge.toId)&&this.elements.find(node=>node.id===edge.toId)?.parentId===edge.fromId))){source.push(edge);sourceIds.add(edge.id);}
      const idMap=new Map(source.map(src=>[src.id,newId()]));
      const groupCopies=globalThis.QDGroups.cloneGroupsForElements(source,this.groups,()=>`g${newId()}`);this.groups.push(...groupCopies.copies);
      return source.map(src=>{
        const dup=clone(src);dup.id=idMap.get(src.id);
        if(src.groupId&&groupCopies.idMap.has(src.groupId))dup.groupId=groupCopies.idMap.get(src.groupId);
        if(src.parentId&&idMap.has(src.parentId))dup.parentId=idMap.get(src.parentId);
        if(src.fromId&&idMap.has(src.fromId))dup.fromId=idMap.get(src.fromId);
        if(src.toId&&idMap.has(src.toId))dup.toId=idMap.get(src.toId);
        return dup;
      });
    }

    duplicateSelected() {
      const items=this.getSelectedElements();if(!items.length)return;const d=18/this.scale,dups=this.cloneElements(items);for(const dup of dups)this.moveElement(dup,d,d);this.elements.push(...dups);this.setSelection(dups);this.commit();this.render();
    }

    cloneSelectionForDrag() {
      const items=this.getSelectedElements();if(!items.length)return;
      const dups=this.cloneElements(items);
      this.elements.push(...dups);
      this.setSelection(dups);
      this.dragOrigin=dups.map(clone);
      this.altDuplicatePending=false;
    }

    groupSelected() {
      const items=this.getSelectedElements();
      if(items.length<2){this.toast('至少选择两个对象才能打组。');return;}
      const units=globalThis.QDGroups.selectionUnits(items,this.groups,this.elements);if(units.length<2){this.toast('所选对象已在同一群组中。');return;}
      const groupId=`g${newId()}`;this.groups.push({id:groupId,parentGroupId:null,rotation:0});
      const memberSet=new Set();
      for(const unit of units){
        if(unit.groupId){const group=this.groups.find(item=>item.id===unit.groupId);if(group)group.parentGroupId=groupId;}
        else for(const el of unit.members)el.groupId=groupId;
        for(const el of unit.members)memberSet.add(el);
      }
      // Group members must be a contiguous z-order block. Preserve member order
      // and anchor it at the former topmost member.
      const anchor=this.elements.findLastIndex(el=>memberSet.has(el));
      if(anchor>=0){
        const before=this.elements.slice(0,anchor+1).filter(el=>!memberSet.has(el));
        const grouped=this.elements.filter(el=>memberSet.has(el));
        const after=this.elements.slice(anchor+1).filter(el=>!memberSet.has(el));
        this.elements=[...before,...grouped,...after];
      }
      this.setSelection(items);this.commit();this.render();this.toast('已打组 · Ctrl/⌘+Shift+G 可取消分组');
    }

    ungroupSelected() {
      const groupIds=new Set(this.getSelectedElements().map(el=>globalThis.QDGroups.rootGroupId(el.groupId,this.groups)).filter(Boolean));
      if(!groupIds.size){this.toast('所选对象没有分组。');return;}
      const affected=[];
      for(const groupId of groupIds){affected.push(...globalThis.QDGroups.leafMembers(groupId,this.groups,this.elements));for(const child of this.groups.filter(group=>group.parentGroupId===groupId))child.parentGroupId=null;for(const el of this.elements)if(el.groupId===groupId)delete el.groupId;}
      this.groups=this.groups.filter(group=>!groupIds.has(group.id));
      this.setSelection(affected,false);this.commit();this.render();
    }

    deleteSelected() {
      const selected=this.getSelectedElements(),ids=new Set(selected.map(e=>e.id));if(!ids.size)return;
      for(const edge of selected.filter(e=>e.type==='mindedge')){const child=this.elements.find(e=>e.id===edge.toId&&e.type==='mindnode');if(child?.parentId===edge.fromId)child.parentId=null;}
      let grew=true;while(grew){grew=false;for(const el of this.elements){if(el.type==='mindnode'&&el.parentId&&ids.has(el.parentId)&&!ids.has(el.id)){ids.add(el.id);grew=true;}}}
      this.elements=this.elements.filter(e=>!ids.has(e.id)&&!(e.type==='mindedge'&&(ids.has(e.fromId)||ids.has(e.toId))));this.clearSelection();this.commit();this.render();
    }

    toggleLayersPanel(forceOpen=null){
      const panel=$('#layers-panel');
      if(!panel)return;
      const open=forceOpen==null?panel.hidden:!!forceOpen;
      panel.hidden=!open;
      const toggle=$('#btn-layers-toggle');
      if(toggle){
        toggle.setAttribute('aria-expanded',String(open));
        toggle.setAttribute('aria-pressed',String(open));
      }
      this.closePopovers();
      if(open)this.renderLayersPanel();
    }

    moveSelectedLayer(direction,toEdge=false) {
      const selected=new Set(this.expandGroupedItems(this.getSelectedElements()).map(el=>el.id));
      if(!selected.size)return;
      // Each root group is an indivisible layer; ungrouped objects stay atomic.
      const blocks=[],seen=new Set(),groups=globalThis.QDGroups;
      for(const el of this.elements){
        const root=el.groupId?groups.rootGroupId(el.groupId,this.groups):null;
        const key=root?`g:${root}`:`e:${el.id}`;
        if(seen.has(key))continue;
        seen.add(key);
        const members=root?this.elements.filter(item=>item.groupId&&groups.rootGroupId(item.groupId,this.groups)===root):[el];
        blocks.push({members,selected:members.some(item=>selected.has(item.id))});
      }
      if(toEdge){
        const moving=blocks.filter(b=>b.selected),rest=blocks.filter(b=>!b.selected),next=(direction>0?[...rest,...moving]:[...moving,...rest]).flatMap(b=>b.members);
        if(next.some((el,i)=>el!==this.elements[i])){this.elements=next;this.commit();this.render();}return;
      }
      let changed=false;
      if(direction>0){
        for(let i=blocks.length-2;i>=0;i--){
          if(blocks[i].selected&&!blocks[i+1].selected){[blocks[i],blocks[i+1]]=[blocks[i+1],blocks[i]];changed=true;}
        }
      }else{
        for(let i=1;i<blocks.length;i++){
          if(blocks[i].selected&&!blocks[i-1].selected){[blocks[i-1],blocks[i]]=[blocks[i],blocks[i-1]];changed=true;}
        }
      }
      if(changed){this.elements=blocks.flatMap(b=>b.members);this.commit();this.render();}
    }

    layerEntries(parentId=null){
      const order=new Map(this.elements.map((el,i)=>[el.id,i])),units=[];
      for(const group of this.groups){
        if((group.parentGroupId||null)!==parentId)continue;
        const leaves=globalThis.QDGroups.leafMembers(group.id,this.groups,this.elements);
        if(leaves.length)units.push({key:`g:${group.id}`,item:group,group:true,parentId,elements:leaves});
      }
      for(const el of this.elements){
        const parent=el.groupId&&this.groups.some(g=>g.id===el.groupId)?el.groupId:null;
        if(parent===parentId)units.push({key:`e:${el.id}`,item:el,group:false,parentId,elements:[el]});
      }
      return units.sort((a,b)=>Math.max(...a.elements.map(e=>order.get(e.id)??-1))-Math.max(...b.elements.map(e=>order.get(e.id)??-1)));
    }

    reorderLayer(sourceKey,destKey){
      const entries=new Map([...this.groups.map(g=>[`g:${g.id}`,g]),...this.elements.map(e=>[`e:${e.id}`,e])]);
      const source=entries.get(sourceKey),dest=entries.get(destKey);
      if(!source||!dest||sourceKey===destKey)return false;
      const srcParent=sourceKey.startsWith('g:')?(source.parentGroupId||null):(source.groupId||null);
      const dstParent=destKey.startsWith('g:')?(dest.parentGroupId||null):(dest.groupId||null);
      if(srcParent!==dstParent){this.toast('只能在同一级群组内调整图层顺序。');return false;}
      const units=this.layerEntries(srcParent),moving=units.find(unit=>unit.key===sourceKey),target=units.find(unit=>unit.key===destKey);
      if(!moving||!target)return false;
      const original=units.map(unit=>unit.key),rest=units.filter(unit=>unit!==moving),index=rest.indexOf(target);
      rest.splice(index,0,moving);
      if(rest.every((unit,i)=>unit.key===original[i]))return false;
      const selected=new Set(units.flatMap(unit=>unit.elements)),slots=[];
      this.elements.forEach((el,i)=>{if(selected.has(el))slots.push(i);});
      const ordered=rest.flatMap(unit=>unit.elements);
      if(ordered.length!==slots.length)return false;
      slots.forEach((slot,i)=>{this.elements[slot]=ordered[i];});
      this.spatialDirty=true;this.commit();this.render();this.renderLayersPanel();return true;
    }

    renderLayersPanel(){
      const panel=$('#layers-panel'),tree=$('#layers-tree');
      if(!panel||panel.hidden||!tree)return;
      tree.replaceChildren();
      const selected=new Set(this.getSelectedElements().map(el=>el.id));
      const renderUnit=(unit,parent,depth)=>{
        const row=document.createElement('div');row.className='layer-row';row.draggable=true;
        row.dataset.layer=unit.key;row.setAttribute('role','treeitem');row.setAttribute('aria-level',String(depth+1));
        row.style.paddingLeft=`${Math.min(10,depth*3)}px`;
        if(unit.elements.some(el=>selected.has(el.id)))row.classList.add('selected');
        if(unit.item.locked)row.setAttribute('aria-disabled','true');
        const type=document.createElement('span');type.textContent=unit.group?'▣':unit.item.type==='image'?'▧':unit.item.type==='text'?'T':'◇';type.setAttribute('aria-hidden','true');row.append(type);
        const name=document.createElement('span');name.className='layer-name';
        const defaultName=unit.group?'组合':({image:'图片',note:'便签',text:'文字',path:'矢量',draw:'画笔',mindnode:'节点',mindedge:'连线',boundary:'分界外框',speechbubble:'对话气泡',downarrow:'向下粗箭头'})[unit.item.type]||unit.item.type;
        name.textContent=unit.item.name||defaultName;name.title='双击重命名';
        name.addEventListener('dblclick',e=>{
          e.stopPropagation();const input=document.createElement('input');input.className='layer-name-input';
          input.maxLength=80;input.value=unit.item.name||defaultName;row.draggable=false;name.replaceWith(input);input.focus();input.select();
          const finish=save=>{if(!input.isConnected)return;if(save){unit.item.name=input.value.trim().slice(0,80)||defaultName;this.commit();}this.renderLayersPanel();};
          input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();finish(true);}else if(event.key==='Escape'){event.preventDefault();finish(false);}});
          input.addEventListener('blur',()=>finish(true));
        });row.append(name);
        const button=(text,title,handler)=>{
          const control=document.createElement('button');control.type='button';control.className='layer-btn';control.textContent=text;control.title=title;
          control.addEventListener('click',event=>{event.stopPropagation();handler();});row.append(control);
        };
        button(unit.item.hidden?'○':'◉',unit.item.hidden?'显示图层':'隐藏图层',()=>{
          unit.item.hidden=!unit.item.hidden;this.spatialDirty=true;
          if(unit.item.hidden&&unit.elements.some(el=>selected.has(el.id)))this.clearSelection();
          this.commit();this.render();this.renderLayersPanel();
        });
        button(unit.item.locked?'锁':'◇',unit.item.locked?'解锁图层':'锁定图层',()=>{
          unit.item.locked=!unit.item.locked;
          if(unit.item.locked&&unit.elements.some(el=>selected.has(el.id)))this.clearSelection();
          this.commit();this.renderLayersPanel();this.render();
        });
        row.addEventListener('click',()=>{
          if(unit.item.locked||unit.item.hidden||!unit.elements.some(el=>this.isElementVisible(el)&&!this.isElementLocked(el)))return;
          this.setSelection(unit.elements,false);this.render();
        });
        row.addEventListener('dragstart',event=>{this.layersDragKey=unit.key;event.dataTransfer?.setData('text/plain',unit.key);});
        row.addEventListener('dragover',event=>{event.preventDefault();row.classList.add('layer-drop-target');});
        row.addEventListener('dragleave',()=>row.classList.remove('layer-drop-target'));
        row.addEventListener('drop',event=>{event.preventDefault();row.classList.remove('layer-drop-target');const key=this.layersDragKey||event.dataTransfer?.getData('text/plain');this.layersDragKey=null;if(key)this.reorderLayer(key,unit.key);});
        parent.append(row);
        if(unit.group){
          const children=document.createElement('div');children.className='layer-children';
          for(const child of this.layerEntries(unit.item.id).reverse())renderUnit(child,children,depth+1);
          parent.append(children);
        }
      };
      for(const unit of this.layerEntries(null).reverse())renderUnit(unit,tree,0);
      if(!tree.childElementCount){const empty=document.createElement('div');empty.className='layers-hint';empty.textContent='画板暂无内容';tree.append(empty);}
    }

    // ---------- interaction ----------
    setupEvents() {
      window.addEventListener('resize',()=>this.resizeCanvas());
      document.addEventListener('pointerdown',event=>{
        if(event.button!==0||!this.isTextEditingTarget(event.target))return;
        // A side panel may retain an activeElement while browser chrome owns
        // keyboard focus. Reclaim its window only during a direct input click.
        this.focusTextInput(event.target.closest('input,textarea,[contenteditable],[role="textbox"]'));
      },true);
      this.container.addEventListener('pointerdown',e=>{if(e.button===0&&!this.isTextEditingTarget(e.target))this.container.focus({preventScroll:true});this.onPointerDown(e);},{passive:false});
      this.container.addEventListener('pointermove',e=>this.onPointerMove(e),{passive:false});
      window.addEventListener('pointerup',e=>this.onPointerUp(e));
      window.addEventListener('pointercancel',e=>this.onPointerUp(e));
      this.container.addEventListener('lostpointercapture',e=>{if(this.isPanning&&e.pointerId===this.panPointerId)this.finishPan(e.pointerId);});
      this.container.addEventListener('mousedown',e=>{if(e.button===1)e.preventDefault();},{passive:false});
      this.container.addEventListener('wheel',e=>{e.preventDefault();if(this.wheelZoomLocked)return;this.zoom(e.deltaY<0?1.10:.90,e.clientX,e.clientY);},{passive:false});
      this.container.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
      this.container.addEventListener('contextmenu',e=>this.onContextMenu(e));
      this.container.addEventListener('dblclick',e=>{ const p=this.eventPos(e);if(e.altKey&&this.currentTool==='select'&&this.rotationHandleAt?.(p)){e.preventDefault();this.resetSelectionRotation?.();return;}if(this.cropTarget){e.preventDefault();const q=this.imageLocalPoint(this.cropTarget,p),r=this.cropRect;if(r&&r.w>0&&r.h>0&&q.x>=r.x&&q.x<=r.x+r.w&&q.y>=r.y&&q.y<=r.y+r.h)this.applyImageCrop({...r});return;}const hit=this.selectAt(p);if(!hit){if(this.currentTool==='select'){e.preventDefault();const q=this.snapWorldPoint(p);this.setTool('text');this.createTextEditor(q.x,q.y,false,null,{textMode:'art'});}return;}if(hit.type==='mindedge'){e.preventDefault();this.setSelection([hit]);this.editMindEdgeLabel?.(hit);return;}if(hit.type==='boundary'){e.preventDefault();this.setSelection([hit]);this.editBoundaryLabel?.(hit);return;}if(this.currentTool==='select'&&hit.groupId){const chain=globalThis.QDGroups.ancestors(hit.groupId,this.groups),current=this.isolationGroupId;if(!current||(chain.includes(current)&&hit.groupId!==current)){this.isolationGroupId=current?hit.groupId:globalThis.QDGroups.rootGroupId(hit.groupId,this.groups);this.setSelection([hit]);this.toast('已进入组内编辑，单击空白处或 Esc 退出。');this.render();return;}}if(['text','note','mindnode'].includes(hit.type)){this.setSelection([hit]);this.editTextElement(hit);} });

      window.addEventListener('keydown',e=>this.onKeyDown(e));
      window.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&this.backgroundRemovalController){e.preventDefault();e.stopImmediatePropagation();this.backgroundRemovalController.abort();}
      },true);
      window.addEventListener('keyup',e=>{if(e.code==='Space')this.spaceDown=false;});
    }

    finishPan(pointerId=null) {
      if(pointerId!=null&&this.panPointerId!=null&&pointerId!==this.panPointerId)return;
      const captured=this.panPointerId;
      this.isPanning=false;this.pointerDown=false;this.panPointerId=null;
      this.container.classList.remove('dragging');
      if(captured!=null){try{if(this.container.hasPointerCapture?.(captured))this.container.releasePointerCapture(captured);}catch{}}
      this.scheduleSave();
    }

    captureInteractionPointer(pointerId){this.interactionPointerId=pointerId;try{this.container.setPointerCapture?.(pointerId);}catch{}}
    releaseInteractionPointer(pointerId=null){const captured=this.interactionPointerId;if(pointerId!=null&&captured!=null&&pointerId!==captured)return;this.interactionPointerId=null;try{if(captured!=null&&this.container.hasPointerCapture?.(captured))this.container.releasePointerCapture(captured);}catch{}}

    onPointerDown(e) {
      if(this.editingPointerDown(e))return;
      if(e.button!==0&&e.button!==1)return;this.container.focus({preventScroll:true});const p=this.eventPos(e);this.pointerDown=true;
      if(e.button===1||this.currentTool==='hand'||this.spaceDown){e.preventDefault();this.isPanning=true;this.panPointerId=e.pointerId;this.panStart={x:e.clientX-this.offsetX,y:e.clientY-this.offsetY};this.container.classList.add('dragging');try{this.container.setPointerCapture?.(e.pointerId);}catch{}return;}
      if(this.watermarkTarget){const bounds=this.getRawElementBBox(this.watermarkTarget),p=this.imageLocalPoint(this.watermarkTarget,this.eventPos(e));if(p.x<bounds.x||p.x>bounds.x+bounds.w||p.y<bounds.y||p.y>bounds.y+bounds.h){this.pointerDown=false;this.toast('请在图片内部框选水印区域。');return;}this.captureInteractionPointer(e.pointerId);this.watermarkStart={x:clamp(p.x,bounds.x,bounds.x+bounds.w),y:clamp(p.y,bounds.y,bounds.y+bounds.h)};this.watermarkRect={x:this.watermarkStart.x,y:this.watermarkStart.y,w:0,h:0};this.render();return;}
      if(this.cropTarget){this.beginCropDrag(e);return;}
      if(this.currentTool==='select'){
        const quickAdd=this.hitMindQuickAdd?.(p);if(quickAdd){this.pointerDown=false;this.createMindRelative(quickAdd.node,'child');return;}
        const mindEdgeHandle=this.hitObjectLinkHandle(p);if(mindEdgeHandle){this.captureInteractionPointer(e.pointerId);this.startObjectLinkReconnect(mindEdgeHandle.edge,mindEdgeHandle.kind);return;}
        const mindAnchor=this.hitMindAnchor(p);if(mindAnchor){this.startMindLink(mindAnchor.node,mindAnchor.side,p);return;}
        const arrowControl=this.hitArrowControl(p);if(arrowControl){const el=arrowControl.el,g=this.arrowGeometry(el);if(arrowControl.kind==='curve')this.arrowCurveDrag={id:el.id};else this.arrowPointDrag={id:el.id,kind:arrowControl.kind,fixed:arrowControl.kind==='start'?{x:g.ex,y:g.ey}:{x:g.sx,y:g.sy}};return;}
        const handle=this.hitHandle(p);if(handle){this.captureInteractionPointer(e.pointerId);this.isResizing=true;this.resizeHandle=handle;const frame=this.getSelectionFrame(),elements=this.getSelectedElements().map(clone);this.resizeStart={bbox:frame.box,frame,elements};return;}
        const hit=this.selectAt(p);
        if(hit){
          if(this.isolationGroupId&&!globalThis.QDGroups.ancestors(hit.groupId,this.groups).includes(this.isolationGroupId))this.isolationGroupId=null;
          const selected=this.getSelectedElements();const hitSet=this.expandGroupedItems([hit]);
          if(e.shiftKey){const hitIds=new Set(hitSet.map(x=>x.id));const allSelected=hitSet.every(x=>selected.includes(x));const next=allSelected?selected.filter(x=>!hitIds.has(x.id)):[...selected,...hitSet];this.setSelection(next,false);this.pointerDown=false;this.render();return;}
          if(!selected.includes(hit))this.setSelection([hit]);
          const activeSel=this.getSelectedElements();
          const dragSet=[...activeSel];
          if(!e.altKey){
            const seen=new Set(dragSet.map(el=>el.id));
            for(const bnd of activeSel.filter(el=>el.type==='boundary'&&Array.isArray(el.memberIds))){
              for(const mid of bnd.memberIds){
                if(seen.has(mid))continue;
                const member=this.elements.find(el=>el.id===mid&&!this.isElementLocked(el));
                if(member){seen.add(mid);dragSet.push(member);}
              }
            }
          }
          this.captureInteractionPointer(e.pointerId);this.isDragging=true;this.dragStart={x:p.x,y:p.y};this.dragTargets=dragSet;this.dragOrigin=dragSet.map(clone);this.altDuplicatePending=!!e.altKey;this.dragHasMoved=false;this.render();return;
        }
        this.isolationGroupId=null;this.marqueeBase=e.shiftKey?[...this.getSelectedElements()]:[];if(!e.shiftKey)this.clearSelection();this.isMarqueeSelecting=true;this.marqueeAdditive=e.shiftKey;this.marqueeStart={x:p.x,y:p.y};this.marqueeRect={x:p.x,y:p.y,w:0,h:0};this.render();return;
      }
      if(this.currentTool==='mindmap'){
        const quickAdd=this.hitMindQuickAdd?.(p);if(quickAdd){this.pointerDown=false;this.createMindRelative(quickAdd.node,'child');return;}
        const mindAnchor=this.hitMindAnchor(p);if(mindAnchor){this.startMindLink(mindAnchor.node,mindAnchor.side,p);return;}
        const hit=this.selectAt(p);
        if(hit?.type==='mindnode'||hit?.type==='mindedge'||hit?.type==='boundary'){this.setSelection([hit]);this.pointerDown=false;this.render();return;}
        const q=this.snapWorldPoint(p),node=this.createMindNode(q.x,q.y,null);this.pointerDown=false;this.editMindNode(node,true);return;
      }
      if(this.currentTool==='eraser'){this.eraserChanged=false;this.eraseAt(p);return;}
      if(this.currentTool==='text'){const q=this.snapWorldPoint(p);this.textDraft={start:q,current:q,pointerId:e.pointerId};this.captureInteractionPointer(e.pointerId);return;}
      if(this.currentTool==='note'){const q=this.snapWorldPoint(p);this.createTextEditor(q.x,q.y,true);this.pointerDown=false;return;}
      const base={id:newId(),color:this.currentColor,fillColor:this.currentFillColor||this.currentColor,strokeColor:this.currentStrokeColor||this.currentColor,size:this.currentSize,dash:this.currentDash,fill:this.currentFill,stroke:this.currentStroke},q=['draw','highlight'].includes(this.currentTool)?p:this.snapWorldPoint(p);
      if(this.currentTool==='draw')this.currentElement={...base,type:'draw',points:[{x:q.x,y:q.y,pressure:e.pressure||.5}]};
      else if(this.currentTool==='highlight')this.currentElement={...base,type:'highlight',points:[{x:q.x,y:q.y}]};
      else if(this.currentTool==='geo'){
        const preset=SHAPE_PRESETS[this.currentShapePreset];
        this.currentElement={
          ...base,type:this.currentShape,x:q.x,y:q.y,w:0,h:0,
          ...(this.currentShape==='roundrect'?{cornerSize:preset?.cornerSize||this.currentCornerSize}:{}),
          ...(preset?{fill:'solid',stroke:preset.stroke||'solid',fillColor:preset.color,strokeColor:preset.color,color:preset.color,fillOpacity:preset.fillOpacity??.24,strokeOpacity:1,size:2}:{}),
        };
      }else this.currentElement={...base,type:this.currentTool,x:q.x,y:q.y,w:0,h:0,...(this.currentTool==='arrow'?{bend:0,arrowHeadSize:this.currentArrowHeadSize}:{})};
    }

    onPointerMove(e) {
      if(this.editingPointerMove(e))return;
      const p=this.eventPos(e);
      if(this.watermarkTarget&&this.watermarkStart){const bounds=this.getRawElementBBox(this.watermarkTarget),p=this.imageLocalPoint(this.watermarkTarget,this.eventPos(e)),end={x:clamp(p.x,bounds.x,bounds.x+bounds.w),y:clamp(p.y,bounds.y,bounds.y+bounds.h)};this.watermarkRect=this.rectFromPoints(this.watermarkStart,end);this.render();return;}
      if(this.cropTarget&&!this.isPanning){this.moveCropDrag(e);return;}
      if(this.mindEdgePointDrag){this.mindEdgePointDrag.pointer={x:p.x,y:p.y};this.render();return;}
      if(this.mindLinkDraft){this.mindLinkDraft.to={x:p.x,y:p.y};this.render();return;}
      if(this.arrowPointDrag){const d=this.arrowPointDrag,el=this.elements.find(x=>x.id===d.id);if(el){const q=this.snapWorldPoint(this.imageLocalPoint(el,p));if(d.kind==='start'){el.x=q.x;el.y=q.y;el.w=d.fixed.x-q.x;el.h=d.fixed.y-q.y;}else{el.w=q.x-el.x;el.h=q.y-el.y;}this.render();}return;}
      if(this.arrowCurveDrag){const el=this.elements.find(x=>x.id===this.arrowCurveDrag.id);if(el){const q=this.imageLocalPoint(el,p),mx=el.x+(el.w||0)/2,my=el.y+(el.h||0)/2,dx=el.w||0,dy=el.h||0,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;el.bend=2*((q.x-mx)*nx+(q.y-my)*ny);this.render();}return;}
      if(this.isPanning){if(this.panPointerId!=null&&e.pointerId!==this.panPointerId)return;if(e.pointerType==='mouse'&&(e.buttons&4)===0&&this.currentTool!=='hand'&&!this.spaceDown){this.finishPan(e.pointerId);return;}e.preventDefault();this.offsetX=e.clientX-this.panStart.x;this.offsetY=e.clientY-this.panStart.y;this.updateZoomUI();this.render();return;}if(!this.pointerDown)return;
      if(this.currentTool==='select'&&this.isDragging&&this.getSelectedElements().length){
        let dx=p.x-this.dragStart.x,dy=p.y-this.dragStart.y;
        if(!this.dragHasMoved&&Math.hypot(dx,dy)>1/this.scale){if(this.altDuplicatePending){this.cloneSelectionForDrag();this.dragTargets=this.getSelectedElements();}this.dragHasMoved=true;}
        if(this.dragHasMoved){
          const selected=this.dragTargets?.length?this.dragTargets:this.getSelectedElements();const origins=this.dragOrigin||selected.map(clone),snapped=this.calculateGridDrag(origins,dx,dy);dx=snapped.dx;dy=snapped.dy;
          // A first drag may create a transform absent from the starting snapshot.
          // Remove it before restoring, so every frame uses the same starting position.
          for(let i=0;i<selected.length;i++){const el=selected[i],src=origins[i];if(!src)continue;delete el.transform;Object.assign(el,clone(src));this.moveElement(el,dx,dy);}
          this.render();
        }
        return;
      }
      if(this.currentTool==='select'&&this.isResizing&&this.getSelectedElements().length){this.resizeSelection(this.resizeHandle,p,e.shiftKey,e.altKey);this.render();return;}
      if(this.currentTool==='text'&&this.textDraft){this.textDraft.current=this.snapWorldPoint(p);this.render();return;}
      if(this.currentTool==='select'&&this.isMarqueeSelecting){this.marqueeRect=this.rectFromPoints(this.marqueeStart,p);this.render();return;}
      if(this.currentTool==='eraser'){this.eraseAt(p);return;}if(!this.currentElement)return;
      if(this.currentElement.points){const pts=this.currentElement.points,last=pts[pts.length-1];if(!last||Math.hypot(p.x-last.x,p.y-last.y)>1/this.scale){const point={x:p.x,y:p.y};if(this.currentElement.type==='draw')point.pressure=e.pressure||.5;pts.push(point);}}else{const q=this.snapWorldPoint(p);const origin=this.createOrigin||(this.createOrigin={x:this.currentElement.x,y:this.currentElement.y});let w=q.x-origin.x,h=q.y-origin.y;if(e.shiftKey){const t=this.currentElement.type;if(t==='line'||t==='arrow'){const len=Math.hypot(w,h);if(len>1e-6){const ang=Math.round(Math.atan2(h,w)/(Math.PI/4))*(Math.PI/4);w=Math.cos(ang)*len;h=Math.sin(ang)*len;}}else{const len=Math.max(Math.abs(w),Math.abs(h));w=(w<0?-1:1)*len;h=(h<0?-1:1)*len;}}if(e.altKey&&!['line','arrow'].includes(this.currentElement.type)){this.currentElement.x=origin.x-w;this.currentElement.y=origin.y-h;this.currentElement.w=w*2;this.currentElement.h=h*2;}else{this.currentElement.x=origin.x;this.currentElement.y=origin.y;this.currentElement.w=w;this.currentElement.h=h;}}this.render();
    }

    onPointerUp(e) {
      if(this.editingPointerUp(e))return;
      if(!this.isPanning)this.releaseInteractionPointer(e?.pointerId);
      if(this.watermarkTarget&&this.watermarkStart){const rect=this.watermarkRect;this.watermarkStart=null;this.pointerDown=false;if(e?.type==='pointercancel'){this.watermarkRect=null;this.render();return;}if(rect&&rect.w>=8/this.scale&&rect.h>=8/this.scale)this.applyWatermarkRemoval(rect);else{this.watermarkRect=null;this.toast('水印区域太小，请重新框选。');this.render();}return;}
      if(this.cropTarget&&this.cropDrag){this.endCropDrag(e);return;}
      if(this.mindEdgePointDrag){const p=e?this.eventPos(e):this.mindEdgePointDrag.pointer;this.finishObjectLinkReconnect(p,e?.type==='pointercancel');this.pointerDown=false;return;}
      if(this.mindLinkDraft){const p=e?this.eventPos(e):this.mindLinkDraft.to;this.finishMindLink(p);this.pointerDown=false;return;}
      if(this.arrowPointDrag){this.arrowPointDrag=null;this.pointerDown=false;this.commit();this.render();return;}
      if(this.arrowCurveDrag){this.arrowCurveDrag=null;this.pointerDown=false;this.commit();this.render();return;}
      if(this.isPanning){this.finishPan(e?.pointerId);return;}
      if(this.currentTool==='select'&&this.isMarqueeSelecting){const rect=this.marqueeRect,moved=rect&&(rect.w>3/this.scale||rect.h>3/this.scale);if(moved){const hits=this.selectInRect(rect),merged=this.marqueeAdditive?[...this.marqueeBase,...hits]:hits;this.setSelection(merged);}else if(!this.marqueeAdditive)this.clearSelection();this.isMarqueeSelecting=false;this.marqueeStart=null;this.marqueeRect=null;this.marqueeBase=[];this.pointerDown=false;this.render();return;}
      if(this.currentTool==='select'&&(this.isDragging||this.isResizing)){this.smartGuides=null;this.isDragging=false;this.isResizing=false;this.resizeHandle=null;this.resizeStart=null;this.dragOrigin=null;this.dragTargets=null;this.altDuplicatePending=false;this.dragHasMoved=false;this.pointerDown=false;this.commit();this.render();return;}
      if(this.currentTool==='text'&&this.textDraft){const draft=this.textDraft;this.textDraft=null;this.pointerDown=false;const rect=this.rectFromPoints(draft.start,draft.current),paragraph=rect.w>6/this.scale||rect.h>6/this.scale;this.createTextEditor(paragraph?rect.x:draft.start.x,paragraph?rect.y:draft.start.y,false,null,paragraph?{textMode:'paragraph',width:Math.max(48,rect.w),height:Math.max(28,rect.h)}:{textMode:'art'});return;}
      if(this.currentTool==='eraser'){this.pointerDown=false;if(this.eraserChanged)this.commit();return;}
      if(this.currentElement){this.createOrigin=null;const created=this.currentElement;const tool=this.currentTool;const b=this.getElementBBox(created);const valid=(created.points?.length>1)||(!created.points&&b&&(b.w>1||b.h>1));this.currentElement=null;if(valid){this.elements.push(created);const oneShot=['line','arrow','geo'].includes(tool);if(oneShot){this.setSelection([created]);this.commit();this.setTool('select');}else{this.clearSelection();this.commit();this.render();}}else this.render();}this.pointerDown=false;
    }

    eraseAt(p) {
      const ids=new Set(this.elements.filter(el=>this.pointInElement(p,el)).map(el=>el.id));
      let grew=true;while(grew){grew=false;for(const el of this.elements)if(el.type==='mindnode'&&el.parentId&&ids.has(el.parentId)&&!ids.has(el.id)){ids.add(el.id);grew=true;}}
      if(!ids.size)return;
      this.elements=this.elements.filter(el=>!ids.has(el.id)&&!(el.type==='mindedge'&&(ids.has(el.fromId)||ids.has(el.toId))));this.eraserChanged=true;this.spatialDirty=true;this.setSelection(this.getSelectedElements().filter(el=>this.elements.includes(el)));this.render();
    }

    isTextEditingTarget(target){
      return !!(target?.isContentEditable||target?.closest?.('input,textarea,select,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],[role="textbox"]'));
    }

    focusTextInput(input){
      if(!input||input.disabled||!input.isConnected||!input.getClientRects().length)return;
      if(!document.hasFocus())window.focus();
      if(document.activeElement!==input)input.focus({preventScroll:true});
    }

    keepTextEditorOpenForToolbar(editor,finish){
      const toolbar=$('#text-size-control');
      const onEditorBlur=event=>{
        // Moving from the canvas textarea into its font-size input is still
        // part of the same text-editing session.
        if(toolbar?.contains(event.relatedTarget))return;
        finish(false);
      };
      const onToolbarFocusOut=event=>{
        if(!editor.isConnected||toolbar.contains(event.relatedTarget)||event.relatedTarget===editor)return;
        finish(false);
      };
      editor.addEventListener('blur',onEditorBlur);
      toolbar?.addEventListener('focusout',onToolbarFocusOut);
      return ()=>toolbar?.removeEventListener('focusout',onToolbarFocusOut);
    }

    onKeyDown(e) {
      if(this.isTextEditingTarget(e.target)||e.isComposing)return;const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
      if(this.editingKeyDown(e))return;
      if(this.watermarkTarget){if(key==='escape'){e.preventDefault();this.cancelWatermarkRemoval(true);}return;}
      if(this.cropTarget){if(key==='escape'){e.preventDefault();this.cancelImageCrop(true);}return;}
      if(this.mindEdgePointDrag&&key==='escape'){e.preventDefault();this.releaseInteractionPointer();this.finishObjectLinkReconnect(this.mindEdgePointDrag.pointer,true);this.pointerDown=false;return;}
      if(mod&&key==='c'){e.preventDefault();const selected=this.getSelectedElements();if(selected.length)this.copyPNG(selected);else this.toast('请先选择要复制的对象。');return;}
      if(e.altKey&&!mod&&key==='c'){e.preventDefault();this.centerSelectedBoth();return;}
      if(e.altKey&&!mod&&['t','l','r','b'].includes(key)){e.preventDefault();this.alignSelected(({t:'top',l:'left',r:'right',b:'bottom'})[key]);return;}
      if(mod&&key==='f'){e.preventDefault();this.openSearchDialog();return;}
      if(!$('#storage-dialog').hidden&&key==='escape'){e.preventDefault();this.closeStorageDialog();return;}if(!$('#clear-dialog').hidden&&key==='escape'){e.preventDefault();this.closeClearDialog();return;}if(e.code==='Space'){this.spaceDown=true;e.preventDefault();return;}if(mod&&key==='z'){e.preventDefault();e.shiftKey?this.redo():this.undo();return;}if(mod&&key==='y'){e.preventDefault();this.redo();return;}if(mod&&key==='d'){e.preventDefault();this.duplicateSelected();return;}if(mod&&key==='g'){e.preventDefault();e.shiftKey?this.ungroupSelected():this.groupSelected();return;}if(key==='tab'&&this.getMindFocus()){e.preventDefault();const node=this.getMindFocus();this.createMindRelative(node,e.shiftKey?'sibling':'child');return;}if(mod&&(e.code==='BracketLeft'||key==='[')){e.preventDefault();this.moveSelectedLayer(-1,e.shiftKey);return;}if(mod&&(e.code==='BracketRight'||key===']')){e.preventDefault();this.moveSelectedLayer(1,e.shiftKey);return;}if(key==='delete'||key==='backspace'){e.preventDefault();this.deleteSelected();return;}if(key==='escape'){this.isolationGroupId=null;this.closePopovers();this.clearSelection();this.render();return;}if(key==='f'){this.fitSelection();return;}
      if(mod&&key==='e'){e.preventDefault();this.exportSelection('jpg');return;}if(!mod&&key==='m'){e.preventDefault();this.connectSelectedAsMindmap();return;}const map={v:'select','1':'select',h:'hand','2':'hand',d:'draw','3':'draw',i:'highlight','4':'highlight',e:'eraser','5':'eraser',k:'pen','6':'pen',l:'line','7':'line',a:'arrow','8':'arrow',g:'geo','9':'geo',t:'text',n:'note'};if(map[key]){this.setTool(map[key]);return;}
      if(this.getSelectedElements().length&&['arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();const d=e.shiftKey?10:1,dx=key==='arrowleft'?-d:key==='arrowright'?d:0,dy=key==='arrowup'?-d:key==='arrowdown'?d:0;this.moveSelected(dx/this.scale,dy/this.scale);this.commit();this.render();}
    }

    updateCornerSizeUI(){
      const selected=this.getSelectedElements().find(el=>el.type==='roundrect');
      const value=selected?.cornerSize||this.currentCornerSize;
      $$('#shape-popover [data-corner-size]').forEach(b=>b.classList.toggle('active',b.dataset.cornerSize===value));
    }

    setCornerSize(value){
      if(!['S','M','L','XL'].includes(value))return;
      this.currentCornerSize=value;
      const selected=this.getSelectedElements().filter(el=>el.type==='roundrect');
      if(selected.length){
        for(const el of selected)el.cornerSize=value;
        this.commit();
        this.render();
      }
      this.updateCornerSizeUI();
    }

    setTool(tool) {
      if(tool==='mindmap'){
        const connectable=this.getSelectedElements().filter(el=>el.type!=='mindedge'&&this.isElementVisible(el));
        if(connectable.length>=2){this.connectSelectedAsMindmap();return;}
      }
      if(this.penDraft&&tool!=='pen')this.finishPen();
      this.penEdit=null;this.currentTool=tool;
      $$('.tool-btn[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===tool));
      this.container.className=`canvas-container tool-${tool}`;
      if(tool!=='select'&&tool!=='pen'&&tool!=='text'&&tool!=='mindmap')this.clearSelection();
      this.updateMindStyleUI();
      const arrow=this.getSelectedElements().length===1&&this.getSelectedElements()[0].type==='arrow'?this.getSelectedElements()[0]:null;
      if(tool==='arrow')this.updateTextSizeUI?.(this.currentArrowHeadSize,true,'arrow');
      else if(tool==='text')this.updateTextSizeUI?.(this.currentTextSize,true,'text');
      else if(tool==='select'&&arrow)this.updateTextSizeUI?.(arrow.arrowHeadSize||'M',true,'arrow');
      else this.updateTextSizeUI?.(this.currentTextSize,false,'text');
      this.render();
    }

    updateTextSizeUI(size=this.currentTextSize,show=this.currentTool==='text',mode='text'){
      const control=$('#text-size-control');if(!control)return;this.sizeControlMode=mode;control.hidden=!show;control.setAttribute('aria-label',mode==='arrow'?'箭头大小':'文字格式');const noteControls=$('#note-text-controls');if(noteControls)noteControls.hidden=!['note','text'].includes(mode);
      const fontInput=$('#text-font-number');if(fontInput){if(document.activeElement!==fontInput)fontInput.value=String(Number(size)||28);fontInput.parentElement.hidden=mode==='arrow';}
      $$('[data-note-valign]',control).forEach(b=>b.hidden=mode!=='note');
      const buttons=$$('[data-text-size]',control);
      if(mode==='arrow'){const level=['S','M','L','XL'].includes(String(size))?String(size):'M';buttons.forEach(b=>b.classList.toggle('active',b.textContent.trim()===level));return;}
      const exact=buttons.find(b=>Number(b.dataset.textSize)===Number(size)),nearest=exact||buttons.reduce((best,b)=>!best||Math.abs(Number(b.dataset.textSize)-size)<Math.abs(Number(best.dataset.textSize)-size)?b:best,null);buttons.forEach(b=>b.classList.toggle('active',b===nearest));
      if(mode==='note'||mode==='text'){const item=this.getSelectedElements().find(el=>el.type===mode);const align=item?.textAlign||'left',valign=item?.verticalAlign||'top';$$('[data-note-align]',control).forEach(b=>b.classList.toggle('active',b.dataset.noteAlign===align));$$('[data-note-valign]',control).forEach(b=>b.classList.toggle('active',b.dataset.noteValign===valign));}
    }

    setArrowHeadSize(level){
      level=String(level||'M').toUpperCase();if(!['S','M','L','XL'].includes(level))level='M';this.currentArrowHeadSize=level;
      const arrows=this.getSelectedElements().filter(el=>el.type==='arrow');for(const el of arrows)el.arrowHeadSize=level;
      if(arrows.length)this.commit();this.updateTextSizeUI(level,true,'arrow');this.render();
    }

    setTextSize(size){
      size=clamp(Number(size)||28,8,144);this.currentTextSize=size;const noteEditor=$('.note-text-editor'),notes=this.getSelectedElements().filter(el=>el.type==='note');
      if(noteEditor&&notes.length){for(const note of notes)note.fontSize=size;noteEditor.style.fontSize=`${size*this.scale}px`;noteEditor.dispatchEvent(new Event('input'));this.updateTextSizeUI(size,true,'note');this.render();return;}
      const items=this.getSelectedElements().filter(el=>el.type==='text');for(const el of items){el.fontSize=size;this.updateTextMetrics(el);}const editor=$('.inline-text-editor');if(editor){editor.style.fontSize=`${size*this.scale}px`;editor.dispatchEvent(new Event('input'));}else if(items.length)this.commit();this.updateTextSizeUI(size,true,'text');this.render();
    }

    setNoteAlignment(axis,value){
      const items=this.getSelectedElements().filter(el=>el.type==='note'||axis==='horizontal'&&el.type==='text');
      if(!items.length)return;
      for(const item of items){if(axis==='horizontal')item.textAlign=value;else if(item.type==='note')item.verticalAlign=value;}
      const editor=$('.note-text-editor,.inline-text-editor');
      if(editor){editor.style.textAlign=items[0].textAlign||'left';editor.dispatchEvent(new Event('input'));}
      else this.commit();
      this.updateTextSizeUI(items[0].fontSize||16,true,items[0].type);this.render();
    }
    // ---------- mind map ----------
    getMindFocus() {
      const items=this.getSelectedElements();
      return items.length===1&&items[0].type==='mindnode'?items[0]:null;
    }

    getMindNodeLines(ctx,text,maxWidth) {
      const out=[];
      const paragraphs=String(text||'').split('\n');
      for(const para of paragraphs){
        if(!para){out.push('');continue;}
        let line='';
        for(const ch of [...para]){
          const test=line+ch;
          if(line&&ctx.measureText(test).width>maxWidth){out.push(line);line=ch;}else line=test;
        }
        out.push(line);
      }
      return out.length?out:[''];
    }

    updateMindNodeMetrics(el) {
      const fs=el.fontSize||15;
      const badgeExtra=el.badge?26:0;
      const hasImg=!!el.imageAssetId,imgExtra=hasImg?(el.imageHeight||92)+12:0;
      this.ctx.save();
      this.ctx.font=`${el.parentId?500:600} ${fs}px ui-sans-serif,system-ui,sans-serif`;
      const raw=String(el.text||'');
      const natural=Math.max(70,...raw.split('\n').map(line=>this.ctx.measureText(line||' ').width+24+badgeExtra));
      el.w=clamp(natural,hasImg?128:(110+badgeExtra),280);
      const lines=this.getMindNodeLines(this.ctx,raw,Math.max(40,el.w-20-badgeExtra));
      el.h=Math.max(40+imgExtra,lines.length*fs*1.3+20+imgExtra);
      this.ctx.restore();
    }

    createMindNode(x,y,parentId=null) {
      const parent=parentId?this.elements.find(el=>el.id===parentId):null;
      const isRoot=!parent;
      const node={
        id:newId(),type:'mindnode',plainMind:false,x,y,w:isRoot?136:112,h:isRoot?46:40,text:'',parentId:parentId||null,fontSize:isRoot?16:15,
        layoutMode:parent?.layoutMode||this.currentMindLayout||'logic-right',
        bgColor:this.theme==='dark'?(isRoot?'#2c3831':'#25272b'):(isRoot?'#dcefd9':'#ffffff'),
        bgOpacity:1,
        color:this.theme==='dark'?(isRoot?'#7ab38e':'#8e95a2'):(isRoot?'#6fa37b':'#3d434d'),
        textColor:this.theme==='dark'?'#f3f4f6':'#1f2937'
      };
      let fromSide='right',toSide='left';
      if(parent){
        const childSide=globalThis.QDMindmap?.inferChildSide?.(parent,this.elements)||'right';
        const siblings=this.elements.filter(el=>el.type==='mindnode'&&el.parentId===parent.id);
        if(childSide==='bottom'){
          fromSide='bottom';toSide='top';
          node.x=parent.x+(siblings.length?(siblings.length*142):0);
          node.y=parent.y+(parent.h||44)+64;
        }else if(childSide==='left'){
          fromSide='left';toSide='right';
          node.x=parent.x-(node.w||112)-76;
          node.y=parent.y+(siblings.length?siblings.length*56:0);
        }else{
          fromSide='right';toSide='left';
          node.x=parent.x+(parent.w||150)+76;
          node.y=parent.y+(siblings.length?siblings.length*56:0);
        }
      }
      this.elements.push(node);
      if(parent)this.createMindEdge(parent,node,fromSide,toSide,this.currentMindStyle,false);
      this.setSelection([node],false);
      this.render();
      return node;
    }

    createMindRelative(node,relation='child') {
      if(!node||node.type!=='mindnode')return null;
      let parentId;
      let x=node.x,y=node.y;
      if(relation==='child'){
        parentId=node.id;
      }else{
        parentId=node.parentId||null;
        if(parentId){
          const parent=this.elements.find(el=>el.id===parentId);
          if(parent){x=parent.x+(parent.w||150)+82;y=node.y+58;}
        }else y=node.y+(node.h||44)+18;
      }
      const next=this.createMindNode(x,y,parentId);
      if(relation==='sibling'&&!parentId){next.x=node.x;next.y=y;}
      this.editMindNode(next,true);
      return next;
    }

    rawMindAnchorPoint(node,side) {
      const w=node.w||150,h=node.h||44;
      if(side==='top')return{x:node.x+w/2,y:node.y};
      if(side==='bottom')return{x:node.x+w/2,y:node.y+h};
      if(side==='left')return{x:node.x,y:node.y+h/2};
      return{x:node.x+w,y:node.y+h/2};
    }

    nearestMindSide(node,p) {
      const sides=['top','right','bottom','left'];let best='left',dist=Infinity;
      for(const side of sides){const q=this.mindAnchorPoint(node,side),d=Math.hypot(p.x-q.x,p.y-q.y);if(d<dist){dist=d;best=side;}}
      return best;
    }

    migrateMindEdges() {
      const objects=this.elements.filter(el=>el.type!=='mindedge'),objectIds=new Set(objects.map(el=>el.id)),nodes=objects.filter(el=>el.type==='mindnode'),nodeIds=new Set(nodes.map(n=>n.id));
      this.elements=this.elements.filter(el=>el.type!=='mindedge'||(objectIds.has(el.fromId)&&objectIds.has(el.toId)&&(el.objectLink||(nodeIds.has(el.fromId)&&nodeIds.has(el.toId)))));
      const edges=this.elements.filter(el=>el.type==='mindedge');
      for(const edge of edges){edge.style=edge.style||'rounded';edge.color=edge.color||(this.theme==='dark'?'#b9b4ac':'#77736c');}
      const pair=new Set(edges.map(e=>`${e.fromId}>${e.toId}`));
      const add=[];
      for(const child of nodes){
        if(!child.parentId||!nodeIds.has(child.parentId)||pair.has(`${child.parentId}>${child.id}`))continue;
        const parent=nodes.find(n=>n.id===child.parentId);if(!parent)continue;
        const right=child.x>=parent.x;
        add.push({id:newId(),type:'mindedge',fromId:parent.id,toId:child.id,fromSide:right?'right':'left',toSide:right?'left':'right',style:'rounded',color:this.theme==='dark'?'#b9b4ac':'#77736c',size:1.5});
      }
      if(add.length)this.elements.unshift(...add);
    }

    objectLinkSides(from,to){
      const a=this.getElementBBox(from),b=this.getElementBBox(to);if(!a||!b)return{fromSide:'right',toSide:'left'};
      const ac={x:a.x+a.w/2,y:a.y+a.h/2},bc={x:b.x+b.w/2,y:b.y+b.h/2},dx=bc.x-ac.x,dy=bc.y-ac.y;
      if(Math.abs(dx)>=Math.abs(dy))return dx>=0?{fromSide:'right',toSide:'left'}:{fromSide:'left',toSide:'right'};
      return dy>=0?{fromSide:'bottom',toSide:'top'}:{fromSide:'top',toSide:'bottom'};
    }

    objectLinkAnchor(el,side){
      const b=this.getElementBBox(el);if(!b)return null;
      if(side==='top')return{x:b.x+b.w/2,y:b.y};if(side==='bottom')return{x:b.x+b.w/2,y:b.y+b.h};if(side==='left')return{x:b.x,y:b.y+b.h/2};return{x:b.x+b.w,y:b.y+b.h/2};
    }

    objectLinkSidesForPoints(a,b){
      const dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>=Math.abs(dy))return dx>=0?{fromSide:'right',toSide:'left'}:{fromSide:'left',toSide:'right'};return dy>=0?{fromSide:'bottom',toSide:'top'}:{fromSide:'top',toSide:'bottom'};
    }

    objectConnectionTargetAt(p,excludeId=null){
      return [...this.elements].reverse().find(el=>el.type!=='mindedge'&&el.id!==excludeId&&this.isElementVisible(el)&&this.pointInElement(p,el))||null;
    }

    drawObjectLinkHandles(ctx,edge){
      const g=this.mindEdgeGeometry(edge);if(!g)return;const sel=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed',r=5/this.scale;ctx.save();ctx.fillStyle=this.themePaperColor();ctx.strokeStyle=sel;ctx.lineWidth=1.8/this.scale;for(const q of [g.a,g.b]){ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();
    }

    hitObjectLinkHandle(p){
      const items=this.getSelectedElements();if(items.length!==1)return null;const edge=items[0];if(edge.type!=='mindedge'||!edge.objectLink)return null;const g=this.mindEdgeGeometry(edge);if(!g)return null;const r=11/this.scale,fromDist=Math.hypot(p.x-g.a.x,p.y-g.a.y),toDist=Math.hypot(p.x-g.b.x,p.y-g.b.y);if(fromDist>r&&toDist>r)return null;return{edge,kind:fromDist<=toDist?'from':'to'};
    }

    startObjectLinkReconnect(edge,kind){
      if(!edge?.objectLink||!['from','to'].includes(kind))return false;const g=this.mindEdgeGeometry(edge);if(!g)return false;this.mindEdgePointDrag={id:edge.id,kind,original:{fromId:edge.fromId,toId:edge.toId,fromSide:edge.fromSide,toSide:edge.toSide},pointer:{...(kind==='from'?g.a:g.b)}};this.pointerDown=true;this.render();return true;
    }

    finishObjectLinkReconnect(p,cancel=false){
      const drag=this.mindEdgePointDrag;if(!drag)return false;this.mindEdgePointDrag=null;const edge=this.elements.find(el=>el.id===drag.id&&el.type==='mindedge'&&el.objectLink);if(!edge)return false;
      const restore=()=>{edge.fromId=drag.original.fromId;edge.toId=drag.original.toId;edge.fromSide=drag.original.fromSide;edge.toSide=drag.original.toSide;};
      if(cancel){restore();this.spatialDirty=true;this.render();return false;}
      const otherId=drag.kind==='from'?edge.toId:edge.fromId,target=this.objectConnectionTargetAt(p,otherId);if(!target){restore();this.spatialDirty=true;this.toast('把端点拖到另一个对象上才能重新连接。');this.render();return false;}
      if(drag.kind==='from')edge.fromId=target.id;else edge.toId=target.id;const from=this.elements.find(el=>el.id===edge.fromId),to=this.elements.find(el=>el.id===edge.toId);if(!from||!to||from.id===to.id){restore();this.spatialDirty=true;this.render();return false;}Object.assign(edge,this.objectLinkSides(from,to));this.spatialDirty=true;this.setSelection([edge],false);this.commit();this.render();return true;
    }

    connectSelectedAsMindmap(){
      const selected=this.getSelectedElements().filter(el=>el.type!=='mindedge'&&this.isElementVisible(el));
      if(selected.length<2){this.toast('至少选择两个对象再连接。');return false;}
      const data=selected.map(el=>{const box=this.getElementBBox(el);return{el,box,center:box?{x:box.x+box.w/2,y:box.y+box.h/2}:null};}).filter(item=>item.center);
      if(data.length<2){this.toast('所选对象无法建立连线。');return false;}
      const visited=new Set([0]),pairs=[];
      while(visited.size<data.length){let best=null;for(const i of visited)for(let j=0;j<data.length;j++){if(visited.has(j))continue;const a=data[i].center,b=data[j].center,d=(a.x-b.x)**2+(a.y-b.y)**2;if(!best||d<best.d)best={i,j,d};}if(!best)break;pairs.push(best);visited.add(best.j);}
      const selectedIds=new Set(data.map(item=>item.el.id));
      this.elements=this.elements.filter(edge=>!(edge.type==='mindedge'&&edge.objectLink&&selectedIds.has(edge.fromId)&&selectedIds.has(edge.toId)));
      const created=[];
      for(const pair of pairs){const from=data[pair.i].el,to=data[pair.j].el,{fromSide,toSide}=this.objectLinkSides(from,to);created.push({id:newId(),type:'mindedge',objectLink:true,fromId:from.id,toId:to.id,fromSide,toSide,style:'rounded',color:this.theme==='dark'?'#9aa3ad':'#7d8794',size:1.6,arrow:false});}
      if(!created.length){this.render();return false;}
      this.elements.unshift(...created);this.spatialDirty=true;this.commit();this.render();this.toast(`已连接 ${created.length} 条关系线。`);return true;
    }

    createMindEdge(from,to,fromSide='right',toSide='left',style=this.currentMindStyle,commit=true) {
      if(!from||!to||from.id===to.id)return null;
      const edge={id:newId(),type:'mindedge',fromId:from.id,toId:to.id,fromSide,toSide,style:style||'rounded',color:this.theme==='dark'?'#777c86':'#7d8794',size:1.6};
      this.elements.unshift(edge);
      if(commit)this.commit();
      return edge;
    }

    mindEdgeGeometry(edge) {
      const from=this.elements.find(el=>el.id===edge.fromId),to=this.elements.find(el=>el.id===edge.toId);if(!from||!to)return null;
      if(edge.objectLink){let a=this.objectLinkAnchor(from,edge.fromSide||'right'),b=this.objectLinkAnchor(to,edge.toSide||'left');const drag=this.mindEdgePointDrag?.id===edge.id?this.mindEdgePointDrag:null;if(drag?.pointer){if(drag.kind==='from')a=drag.pointer;else b=drag.pointer;}return a&&b?{from,to,a,b}:null;}
      if(from.type!=='mindnode'||to.type!=='mindnode')return null;
      return{from,to,a:this.mindAnchorPoint(from,edge.fromSide||'right'),b:this.mindAnchorPoint(to,edge.toSide||'left')};
    }

    rawMindEdgeSamplePoints(edge) {
      const g=this.mindEdgeGeometry(edge);if(!g)return[];const {a,b}=g;let fromSide=edge.fromSide||'right',toSide=edge.toSide||'left';if(edge.objectLink&&this.mindEdgePointDrag?.id===edge.id)({fromSide,toSide}=this.objectLinkSidesForPoints(a,b));
      if(edge.style==='orthogonal'){
        const gap=18;
        const out=(p,side)=>({x:p.x+(side==='left'?-gap:side==='right'?gap:0),y:p.y+(side==='top'?-gap:side==='bottom'?gap:0)});
        const a1=out(a,fromSide),b1=out(b,toSide);
        const fromH=['left','right'].includes(fromSide),toH=['left','right'].includes(toSide);
        let pts=[a,a1];
        if(fromH&&toH){const mx=(a1.x+b1.x)/2;pts.push({x:mx,y:a1.y},{x:mx,y:b1.y});}
        else if(!fromH&&!toH){const my=(a1.y+b1.y)/2;pts.push({x:a1.x,y:my},{x:b1.x,y:my});}
        else if(fromH)pts.push({x:b1.x,y:a1.y});
        else pts.push({x:a1.x,y:b1.y});
        pts.push(b1,b);
        const clean=[];
        for(const p of pts){const q=clean[clean.length-1];if(!q||Math.abs(q.x-p.x)>.001||Math.abs(q.y-p.y)>.001)clean.push(p);}
        for(let i=clean.length-2;i>0;i--){const p0=clean[i-1],p1=clean[i],p2=clean[i+1];if((Math.abs(p0.x-p1.x)<.001&&Math.abs(p1.x-p2.x)<.001)||(Math.abs(p0.y-p1.y)<.001&&Math.abs(p1.y-p2.y)<.001))clean.splice(i,1);}
        return clean;
      }
      if(edge.style==='curved'&&globalThis.QDMindmap?.curvedEdgeSamplePoints){
        return globalThis.QDMindmap.curvedEdgeSamplePoints(a,b,fromSide,toSide);
      }
      const dx=b.x-a.x,dy=b.y-a.y;
      const horizontal=(fromSide==='left'||fromSide==='right');
      let c1,c2;
      if(horizontal){const dir=fromSide==='left'?-1:1,dist=Math.max(26,Math.abs(dx)*.48);c1={x:a.x+dir*dist,y:a.y};const dir2=toSide==='left'?-1:1;c2={x:b.x+dir2*dist,y:b.y};}
      else{const dir=fromSide==='top'?-1:1,dist=Math.max(26,Math.abs(dy)*.48);c1={x:a.x,y:a.y+dir*dist};const dir2=toSide==='top'?-1:1;c2={x:b.x,y:b.y+dir2*dist};}
      const pts=[];for(let i=0;i<=24;i++){const t=i/24,u=1-t;pts.push({x:u*u*u*a.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*b.y});}return pts;
    }

    mindEdgeLabelPoint(edge,pts=null){const list=pts||this.mindEdgeSamplePoints(edge);if(!list.length)return null;let total=0;const lens=[];for(let i=1;i<list.length;i++){const l=Math.hypot(list[i].x-list[i-1].x,list[i].y-list[i-1].y);lens.push(l);total+=l;}let target=total/2;for(let i=1;i<list.length;i++){const l=lens[i-1];if(target<=l||i===list.length-1){const t=l?target/l:0;return{x:list[i-1].x+(list[i].x-list[i-1].x)*t,y:list[i-1].y+(list[i].y-list[i-1].y)*t};}target-=l;}return list[Math.floor(list.length/2)];}

    drawMindEdge(ctx,edge,selected=false) {
      const pts=this.mindEdgeSamplePoints(edge);if(pts.length<2)return;
      const stroke=selected?(getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed'):(edge.color||(this.theme==='dark'?'#9aa3ad':'#7d8794'));
      const unit=this.exporting?1:1/this.scale;ctx.save();ctx.strokeStyle=stroke;ctx.fillStyle=stroke;ctx.lineWidth=(selected?3.2:(edge.size||1.6))*unit;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(edge.dashed?[6*unit,5*unit]:[]);ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke();
      if(edge.arrow){let i=pts.length-2;while(i>0&&Math.hypot(pts.at(-1).x-pts[i].x,pts.at(-1).y-pts[i].y)<.01)i--;const a=pts[i],b=pts.at(-1),ang=Math.atan2(b.y-a.y,b.x-a.x),len=10*unit;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(ang-.55),b.y-len*Math.sin(ang-.55));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-len*Math.cos(ang+.55),b.y-len*Math.sin(ang+.55));ctx.stroke();}
      if(edge.label){const q=this.mindEdgeLabelPoint(edge,pts),text=String(edge.label);ctx.font=`500 ${12*unit}px ui-sans-serif,system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText(text).width+10*unit,h=18*unit;ctx.fillStyle=this.themePaperColor();if(ctx.roundRect){ctx.beginPath();ctx.roundRect(q.x-w/2,q.y-h/2,w,h,4*unit);ctx.fill();}else ctx.fillRect(q.x-w/2,q.y-h/2,w,h);ctx.fillStyle=selected?(getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed'):(this.theme==='dark'?'#e5e7eb':'#4b5563');ctx.fillText(text,q.x,q.y);}
      ctx.restore();
    }

    drawMindMapConnections(ctx) { for(const edge of this.elements)if(edge.type==='mindedge'&&this.isElementVisible(edge))this.drawMindEdge(ctx,edge,false); }

    drawMindAnchors(ctx,node) {
      ctx.save();const sel=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';const r=5/this.scale,off=10/this.scale;ctx.fillStyle=this.themePaperColor();ctx.strokeStyle=sel;ctx.lineWidth=1.7/this.scale;
      for(const side of ['top','right','bottom','left']){const q=this.mindAnchorPoint(node,side),x=q.x+(side==='left'?-off:side==='right'?off:0),y=q.y+(side==='top'?-off:side==='bottom'?off:0);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();}
      ctx.restore();
    }

    hitMindAnchor(p) {
      const node=this.getMindFocus();if(!node)return null;const r=10/this.scale,off=10/this.scale;
      for(const side of ['top','right','bottom','left']){const q=this.mindAnchorPoint(node,side),x=q.x+(side==='left'?-off:side==='right'?off:0),y=q.y+(side==='top'?-off:side==='bottom'?off:0);if(Math.hypot(p.x-x,p.y-y)<=r)return{node,side};}
      return null;
    }

    startMindLink(node,side,p) { const a=this.mindAnchorPoint(node,side);this.mindLinkDraft={fromId:node.id,fromSide:side,from:a,to:{x:p.x,y:p.y}};this.pointerDown=true; }
    drawMindLinkDraft(ctx) { const d=this.mindLinkDraft;if(!d)return;ctx.save();ctx.strokeStyle=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';ctx.lineWidth=1.8/this.scale;ctx.setLineDash([5/this.scale,4/this.scale]);ctx.beginPath();ctx.moveTo(d.from.x,d.from.y);ctx.lineTo(d.to.x,d.to.y);ctx.stroke();ctx.restore(); }
    finishMindLink(p) { const d=this.mindLinkDraft;this.mindLinkDraft=null;if(!d)return;const from=this.elements.find(el=>el.id===d.fromId&&el.type==='mindnode');const to=[...this.elements].reverse().find(el=>el.type==='mindnode'&&el.id!==d.fromId&&this.pointInElement(p,el));if(!from||!to){this.render();return;}const side=this.nearestMindSide(to,p);const edge=this.createMindEdge(from,to,d.fromSide,side,this.currentMindStyle,false);this.setSelection([edge],false);this.commit();this.render(); }

    pointSegmentDistance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return Math.hypot(p.x-a.x,p.y-a.y);const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/l2,0,1),x=a.x+t*dx,y=a.y+t*dy;return Math.hypot(p.x-x,p.y-y);}
    pointNearMindEdge(p,edge,tol){const pts=this.mindEdgeSamplePoints(edge);for(let i=1;i<pts.length;i++)if(this.pointSegmentDistance(p,pts[i-1],pts[i])<=tol)return true;return false;}

    arrowHeadLength(el){
      const level=String(el?.arrowHeadSize||'M').toUpperCase();
      return ({S:12,M:16.5,L:22,XL:28})[level]||16.5;
    }
    arrowHeadPoints(el){
      const g=this.arrowGeometry(el),ex=el.x+(el.w||0),ey=el.y+(el.h||0),ang=Math.atan2(ey-g.cy,ex-g.cx),len=this.arrowHeadLength(el);
      return [{x:ex-len*Math.cos(ang-.55),y:ey-len*Math.sin(ang-.55)},{x:ex-len*Math.cos(ang+.55),y:ey-len*Math.sin(ang+.55)}];
    }
    arrowGeometry(el){const sx=el.x,sy=el.y,ex=el.x+(el.w||0),ey=el.y+(el.h||0),dx=ex-sx,dy=ey-sy,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len,mx=(sx+ex)/2,my=(sy+ey)/2,b=el.bend||0;return{sx,sy,ex,ey,cx:mx+nx*b,cy:my+ny*b,mx,my,nx,ny};}
    arrowSamplePoints(el){const g=this.arrowGeometry(el),pts=[];for(let i=0;i<=28;i++){const t=i/28,u=1-t;pts.push({x:u*u*g.sx+2*u*t*g.cx+t*t*g.ex,y:u*u*g.sy+2*u*t*g.cy+t*t*g.ey});}return pts;}
    pointNearArrow(p,el,tol){const pts=this.arrowSamplePoints(el);for(let i=1;i<pts.length;i++)if(this.pointSegmentDistance(p,pts[i-1],pts[i])<=tol)return true;const end={x:el.x+(el.w||0),y:el.y+(el.h||0)};for(const q of this.arrowHeadPoints(el))if(this.pointSegmentDistance(p,end,q)<=tol)return true;return false;}
    drawArrowSelection(ctx,el){const g=this.arrowGeometry(el),pts=this.arrowSamplePoints(el),mid={x:g.mx+g.nx*(el.bend||0)/2,y:g.my+g.ny*(el.bend||0)/2};ctx.save();const sel=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';ctx.strokeStyle=sel;ctx.lineWidth=2.4/this.scale;ctx.lineCap='round';ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke();ctx.fillStyle=this.themePaperColor();ctx.lineWidth=1.8/this.scale;for(const q of [{x:g.sx,y:g.sy},mid,{x:g.ex,y:g.ey}]){ctx.beginPath();ctx.arc(q.x,q.y,5/this.scale,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();}
    hitArrowControl(p){const items=this.getSelectedElements();if(items.length!==1||items[0].type!=='arrow')return null;const el=items[0];p=this.imageLocalPoint(el,p);const g=this.arrowGeometry(el),mid={x:g.mx+g.nx*(el.bend||0)/2,y:g.my+g.ny*(el.bend||0)/2},r=10/this.scale;if(Math.hypot(p.x-mid.x,p.y-mid.y)<=r)return{el,kind:'curve'};if(Math.hypot(p.x-g.sx,p.y-g.sy)<=r)return{el,kind:'start'};if(Math.hypot(p.x-g.ex,p.y-g.ey)<=r)return{el,kind:'end'};return null;}

    onContextMenu(e){ /* Right-click is no longer used for node text color. */ }
    showMindTextColorMenu(x,y){const menu=$('#mind-text-color-menu');if(!menu)return;menu.hidden=false;const w=168,h=132;menu.style.left=`${clamp(x,8,window.innerWidth-w-8)}px`;menu.style.top=`${clamp(y,8,window.innerHeight-h-8)}px`;}
    setMindTextColor(color){const targets=this.getSelectedElements().filter(el=>el.type==='mindnode');const nodes=targets.length?targets:(this.getMindFocus()?[this.getMindFocus()]:[]);if(!nodes.length)return;for(const node of nodes)node.textColor=color;this.commit();this.render();const menu=$('#mind-text-color-menu');if(menu)menu.hidden=true;}
    setMindFillColor(color){
      const targets=this.getSelectedElements().filter(el=>el.type==='mindnode');
      if(!targets.length)return;
      for(const node of targets){node.bgColor=color;node.bgOpacity=.18;}
      this.commit();this.render();
    }

    mindFontSizeForLevel(level){return ({2:12,4:15,8:20,14:28})[Number(level)]||15;}
    mindLevelForFontSize(fontSize){const levels=[2,4,8,14],fs=Number(fontSize)||15;return levels.reduce((best,l)=>Math.abs(this.mindFontSizeForLevel(l)-fs)<Math.abs(this.mindFontSizeForLevel(best)-fs)?l:best,4);}
    setMindFontSizeLevel(level,button=null){
      const targets=this.getSelectedElements().filter(el=>el.type==='mindnode');if(!targets.length)return false;const fs=this.mindFontSizeForLevel(level);
      for(const node of targets){node.fontSize=fs;this.updateMindNodeMetrics(node);}this.syncSizeLevelUI(level);this.commit();this.render();return true;
    }
    syncSizeLevelUI(forceLevel=null){
      const nodes=this.getSelectedElements().filter(el=>el.type==='mindnode');let level=forceLevel;
      if(level==null)level=nodes.length?this.mindLevelForFontSize(nodes[nodes.length-1].fontSize):this.currentSize;
      const slider=$('#size-slider'),num=$('#size-number');if(slider)slider.value=level;if(num)num.value=level;
    }
    syncShapeStyleUI(selected=this.getSelectedElements()){
      const shapeTypes=new Set(['path','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']);
      const shape=[...selected].reverse().find(el=>shapeTypes.has(el.type));
      const fill=shape?.fill??this.currentFill,stroke=shape?.stroke??this.currentStroke;
      $$('.fill-option').forEach(b=>b.classList.toggle('active',b.dataset.fill===fill));
      $$('.stroke-option').forEach(b=>b.classList.toggle('active',b.dataset.stroke===stroke));
    }
    setMindStyle(style){
      this.currentMindStyle=style;
      const selected=this.getSelectedElements(),nodeIds=new Set(selected.filter(el=>el.type==='mindnode').map(el=>el.id));
      const targets=this.elements.filter(el=>el.type==='mindedge'&&(selected.includes(el)||nodeIds.has(el.fromId)||nodeIds.has(el.toId)));
      for(const edge of targets)edge.style=style;
      this.savePreferences();
      if(targets.length)this.commit();this.updateMindStyleUI();this.render();
    }
    updateMindStyleUI(){
      const card=$('#mind-style-card');if(!card)return;
      const selected=this.getSelectedElements(),show=this.currentTool==='mindmap'||selected.some(el=>el.type==='mindnode'||el.type==='mindedge');
      card.hidden=!show;
      const selectedEdge=[...selected].reverse().find(el=>el.type==='mindedge');
      const displayedStyle=selectedEdge?.style||this.currentMindStyle;
      $$('#mind-style-control button').forEach(b=>b.classList.toggle('active',b.dataset.mindStyle===displayedStyle));
    }

    editMindNode(node,isNew=false) {
      if(!node||node.type!=='mindnode')return;
      const before=clone(node);
      const ta=document.createElement('textarea');
      ta.className='mind-node-editor';
      ta.value=node.text||'';
      ta.placeholder=node.parentId?'节点':'主题';
      ta.spellcheck=false;
      document.body.append(ta);

      const syncPosition=()=>{
        const screen=this.worldToScreen(node.x,node.y),rect=this.container.getBoundingClientRect();
        ta.style.left=`${rect.left+screen.x}px`;
        ta.style.top=`${rect.top+screen.y}px`;
        ta.style.width=`${Math.max(110,(node.w||110)*this.scale)}px`;
        ta.style.height=`${Math.max(40,(node.h||40)*this.scale)}px`;
        ta.style.fontSize=`${(node.fontSize||15)*this.scale}px`;
        ta.style.padding=`${10*this.scale}px`;
        this.transformTextEditor(ta,node);
      };
      const sync=()=>{node.text=ta.value;this.updateMindNodeMetrics(node);syncPosition();this.render();};
      let done=false;
      const finish=(cancel=false,relation=null)=>{
        if(done)return;done=true;
        const value=ta.value.trim();
        if(cancel){
          if(isNew)this.elements=this.elements.filter(el=>el!==node&&!(el.type==='mindedge'&&(el.fromId===node.id||el.toId===node.id)));else Object.assign(node,before);
        }else if(!value){
          if(isNew)this.elements=this.elements.filter(el=>el!==node&&!(el.type==='mindedge'&&(el.fromId===node.id||el.toId===node.id)));else Object.assign(node,before);
        }else{
          node.text=value;this.updateMindNodeMetrics(node);this.setSelection([node],false);this.commit();
        }
        ta.remove();this.render();
        if(!cancel&&value&&relation)this.createMindRelative(node,relation);
        else if(!cancel&&value)this.setTool('select');
      };
      ta.addEventListener('input',sync);
      ta.addEventListener('blur',()=>finish(false));
      ta.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();finish(true);}
        else if(e.key==='Tab'){e.preventDefault();finish(false,e.shiftKey?'sibling':'child');}
        else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();finish(false);}
      });
      this.updateMindNodeMetrics(node);syncPosition();this.render();
      setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);},0);
    }

    // ---------- Mermaid flowchart import ----------
    cleanMermaidLabel(value){
      let s=String(value??'').trim();
      if((s.startsWith('"')&&s.endsWith('"'))||(s.startsWith("'")&&s.endsWith("'")))s=s.slice(1,-1);
      return s.replace(/<br\s*\/?>/gi,'\n').replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
    }

    parseMermaidNodeToken(token){
      const raw=String(token||'').trim().replace(/;\s*$/,'');
      const m=raw.match(/^([A-Za-z_][\w-]*)([\s\S]*)$/);if(!m)return null;
      const id=m[1],tail=m[2].trim();let text=id,shape='rect';
      let q;
      if((q=tail.match(/^\(\[([\s\S]*)\]\)$/))){text=q[1];shape='pill';}
      else if((q=tail.match(/^\{([\s\S]*)\}$/))){text=q[1];shape='diamond';}
      else if((q=tail.match(/^\(\(([\s\S]*)\)\)$/))){text=q[1];shape='ellipse';}
      else if((q=tail.match(/^\[([\s\S]*)\]$/))){text=q[1];shape='rect';}
      else if((q=tail.match(/^\(([\s\S]*)\)$/))){text=q[1];shape='rounded';}
      else if(tail)return null;
      return{id,text:this.cleanMermaidLabel(text),shape};
    }

    parseMermaidFlowchart(source){
      const lines=String(source||'').replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean);
      let direction='TD',start=0;
      if(lines[0]){const h=lines[0].match(/^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/i);if(h){direction=h[1].toUpperCase();start=1;}}
      const nodes=new Map(),edges=[];
      const upsert=(token)=>{const parsed=this.parseMermaidNodeToken(token);if(!parsed)return null;const prev=nodes.get(parsed.id);if(prev){if(parsed.text!==parsed.id||parsed.shape!=='rect')Object.assign(prev,parsed);return prev;}nodes.set(parsed.id,parsed);return parsed;};
      for(let i=start;i<lines.length;i++){
        let line=lines[i].replace(/%%.*$/,'').trim();if(!line)continue;
        if(/^(subgraph|end\b|classDef\b|class\b|style\b|linkStyle\b|click\b)/i.test(line))continue;
        const edge=line.match(/^([\s\S]*?)\s*-->\s*(?:\|([^|]*)\|\s*)?([\s\S]*?)\s*;?$/);
        if(edge){const a=upsert(edge[1]),b=upsert(edge[3]);if(a&&b)edges.push({from:a.id,to:b.id,label:this.cleanMermaidLabel(edge[2]||'')});continue;}
        upsert(line);
      }
      return{direction,nodes:[...nodes.values()],edges};
    }

    layoutMermaidFlowchart(parsed){
      const defs=parsed.nodes||[],links=parsed.edges||[];if(!defs.length)return null;
      const byId=new Map(defs.map(n=>[n.id,n])),adj=new Map(defs.map(n=>[n.id,[]])),indegree=new Map(defs.map(n=>[n.id,0]));
      for(const e of links){if(!byId.has(e.from)||!byId.has(e.to))continue;adj.get(e.from).push(e.to);indegree.set(e.to,(indegree.get(e.to)||0)+1);}
      let roots=defs.filter(n=>(indegree.get(n.id)||0)===0).map(n=>n.id);if(!roots.length)roots=[defs[0].id];
      const level=new Map(),queue=[];for(const id of roots){level.set(id,0);queue.push(id);}for(let qi=0;qi<queue.length;qi++){const id=queue[qi],lv=level.get(id)||0;for(const to of adj.get(id)||[]){if(!level.has(to)){level.set(to,lv+1);queue.push(to);}}}
      let fallback=Math.max(0,...level.values());for(const d of defs)if(!level.has(d.id))level.set(d.id,++fallback);
      const maxLevel=Math.max(0,...level.values()),dir=parsed.direction||'TD',reverse=dir==='BT'||dir==='RL',horizontal=dir==='LR'||dir==='RL';
      const groups=new Map();for(const d of defs){let lv=level.get(d.id)||0;if(reverse)lv=maxLevel-lv;if(!groups.has(lv))groups.set(lv,[]);groups.get(lv).push(d);}
      const cx=(this.width/2-this.offsetX)/this.scale,cy=(this.height/2-this.offsetY)/this.scale;
      const nodeMap=new Map(),created=[];
      for(const d of defs){
        const node={id:newId(),type:'mindnode',mermaid:true,mermaidType:parsed.type||'flowchart',mermaidRole:d.role||'',mermaidId:d.id,nodeShape:d.shape||'rect',x:0,y:0,w:90,h:36,text:d.text||d.id,parentId:null,fontSize:15,color:this.theme==='dark'?'#d8d3ca':'#5d5952',textColor:this.theme==='dark'?'#ffffff':'#1f1f1f',bgColor:this.theme==='dark'?'#24211d':'#ffffff'};
        if(node.mermaidRole==='state-start'||node.mermaidRole==='state-end'){
          node.w=28;node.h=28;node.text='';node.nodeShape='ellipse';
        }else{
          this.updateMindNodeMetrics(node);
          if(node.nodeShape==='diamond'){node.w=Math.max(160,node.w+26);node.h=Math.max(76,node.h+22);}
          else if(node.nodeShape==='ellipse'||node.nodeShape==='pill')node.h=Math.max(48,node.h);
          if((parsed.type||'flowchart')==='class'){
            const rawLines=String(node.text||'').split('\n');
            this.ctx.save();this.ctx.font=`500 ${node.fontSize||15}px ui-sans-serif,system-ui,sans-serif`;
            const measured=Math.max(180,...rawLines.map(line=>this.ctx.measureText(line||' ').width+38));this.ctx.restore();
            node.w=Math.max(220,Math.min(340,measured));
            node.h=Math.max(72,48+Math.max(0,rawLines.length-1)*23+16);
          }
        }
        nodeMap.set(d.id,node);created.push(node);
      }
      if(horizontal){
        const levelGap=220,rowGap=34,baseX=cx-maxLevel*levelGap/2;
        for(const [lv,items] of [...groups].sort((a,b)=>a[0]-b[0])){const nodes=items.map(d=>nodeMap.get(d.id)),total=nodes.reduce((a,n)=>a+n.h,0)+rowGap*Math.max(0,nodes.length-1);let y=cy-total/2;for(const n of nodes){n.x=baseX+lv*levelGap-n.w/2;n.y=y;y+=n.h+rowGap;}}
      }else{
        const levelGap=120,colGap=42,baseY=cy-maxLevel*levelGap/2;
        for(const [lv,items] of [...groups].sort((a,b)=>a[0]-b[0])){const nodes=items.map(d=>nodeMap.get(d.id)),total=nodes.reduce((a,n)=>a+n.w,0)+colGap*Math.max(0,nodes.length-1);let x=cx-total/2;for(const n of nodes){n.x=x;n.y=baseY+lv*levelGap-n.h/2;x+=n.w+colGap;}}
      }
      const edgeEls=[];for(const e of links){const from=nodeMap.get(e.from),to=nodeMap.get(e.to);if(!from||!to)continue;let fromSide='bottom',toSide='top';if(dir==='BT'){fromSide='top';toSide='bottom';}else if(dir==='LR'){fromSide='right';toSide='left';}else if(dir==='RL'){fromSide='left';toSide='right';}edgeEls.push({id:newId(),type:'mindedge',fromId:from.id,toId:to.id,fromSide,toSide,style:this.currentMindStyle,color:this.theme==='dark'?'#9aa3ad':'#7d8794',size:1.6,arrow:true,label:e.label||''});}
      return{nodes:created,edges:edgeEls};
    }

    layoutMermaidDiagram(parsed){
      if(!parsed)return null;
      if(parsed.type==='sequence')return this.layoutMermaidSequence(parsed);
      if(parsed.type==='state')return this.layoutMermaidState(parsed);
      if(parsed.type==='gantt')return this.layoutMermaidGantt(parsed);
      if(parsed.type==='class')return this.layoutMermaidClass(parsed);
      return this.layoutMermaidFlowchart(parsed);
    }

    layoutMermaidState(parsed){
      const layout=this.layoutMermaidFlowchart(parsed);if(!layout)return null;
      for(const node of layout.nodes||[]){
        if(node.mermaidRole==='state-start'){
          node.w=28;node.h=28;node.text='';node.nodeShape='ellipse';node.bgColor=this.theme==='dark'?'#e5e7eb':'#252525';node.color=node.bgColor;
        }else if(node.mermaidRole==='state-end'){
          node.w=30;node.h=30;node.text='';node.nodeShape='ellipse';node.bgColor=this.themePaperColor();node.color=this.theme==='dark'?'#e5e7eb':'#252525';
        }else{
          node.nodeShape='rounded';node.w=Math.max(150,node.w);node.h=Math.max(48,node.h);
        }
      }
      for(const edge of layout.edges||[])edge.style='orthogonal';
      return layout;
    }

    layoutMermaidClass(parsed){
      const layout=this.layoutMermaidFlowchart({...parsed,direction:parsed.direction||'LR'});if(!layout)return null;
      for(const node of layout.nodes||[]){node.nodeShape='rect';node.w=Math.max(220,node.w);node.h=Math.max(72,node.h);}
      for(const edge of layout.edges||[]){
        edge.style='orthogonal';
        const relation=String(edge.label||'').match(/^(<\|--|--\|>|\*--|--\*|o--|--o|\.\.>|<\.\.|-->|<--|--|\.\.)/)?.[1]||'';
        if(relation.includes('.'))edge.dashed=true;
        if(relation==='--'||relation==='..')edge.arrow=false;
      }
      return layout;
    }

    layoutMermaidSequence(parsed){
      const participants=parsed.participants||[],messages=parsed.messages||[];if(!participants.length)return null;
      const cx=(this.width/2-this.offsetX)/this.scale,cy=(this.height/2-this.offsetY)/this.scale;
      const stroke=this.theme==='dark'?'#d8d3ca':'#5d5952',textColor=this.theme==='dark'?'#ffffff':'#1f1f1f',bg=this.theme==='dark'?'#24211d':'#ffffff',edgeColor=this.theme==='dark'?'#9aa3ad':'#7d8794';
      const colGap=210,rowGap=70,topY=cy-(Math.max(1,messages.length)*rowGap+120)/2;
      const left=cx-(participants.length-1)*colGap/2;
      const created=[],edges=[],column=new Map();
      const makeNode=(id,text,x,y,w=150,h=44,hidden=false)=>{
        const node={id:newId(),type:'mindnode',mermaid:true,mermaidType:'sequence',mermaidRole:hidden?'sequence-anchor':'sequence-participant',mermaidId:id,nodeShape:hidden?'ellipse':'rounded',x,y,w,h,text:hidden?'':text,parentId:null,fontSize:15,color:hidden?'rgba(0,0,0,0)':stroke,textColor:hidden?'rgba(0,0,0,0)':textColor,bgColor:bg,bgOpacity:hidden?0:1};
        if(!hidden){const centerX=x+w/2;this.updateMindNodeMetrics(node);node.w=Math.max(138,node.w);node.h=Math.max(44,node.h);node.x=centerX-node.w/2;}
        created.push(node);return node;
      };
      participants.forEach((part,index)=>{
        const x=left+index*colGap;column.set(part.id,x);
        const header=makeNode(part.id,part.text||part.id,x-75,topY,150,44,false);
        const bottom=makeNode(`${part.id}_life_end`,'',x-5,topY+90+Math.max(1,messages.length)*rowGap,10,10,true);
        edges.push({id:newId(),type:'mindedge',fromId:header.id,toId:bottom.id,fromSide:'bottom',toSide:'top',style:'orthogonal',color:edgeColor,size:1.1,arrow:false,dashed:true,label:'',mermaidType:'sequence',mermaidRole:'sequence-lifeline'});
      });
      messages.forEach((msg,index)=>{
        const y=topY+90+index*rowGap,fromX=column.get(msg.from),toX=column.get(msg.to);
        if(fromX==null||toX==null)return;
        const a=makeNode(`msg_${index+1}_from`,'',fromX-5,y-5,10,10,true);
        let targetX=toX;
        if(msg.from===msg.to)targetX=toX+Math.min(110,colGap*.55);
        const b=makeNode(`msg_${index+1}_to`,'',targetX-5,y-5,10,10,true);
        const toRight=targetX>=fromX;
        const label=`${parsed.autonumber?`${index+1}. `:''}${msg.label||''}`;
        edges.push({id:newId(),type:'mindedge',fromId:a.id,toId:b.id,fromSide:toRight?'right':'left',toSide:toRight?'left':'right',style:'orthogonal',color:edgeColor,size:1.6,arrow:true,dashed:!!msg.dashed,label,mermaidType:'sequence',mermaidRole:'sequence-message'});
      });
      return{nodes:created,edges};
    }

    layoutMermaidGantt(parsed){
      const tasks=(parsed.tasks||[]).map(task=>({...task}));if(!tasks.length)return null;
      const toDay=value=>{const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;return Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]))/86400000;};
      const byId=new Map(tasks.map(task=>[task.id,task]));
      for(const task of tasks){const absolute=toDay(task.startRaw);if(absolute!=null)task.startDay=absolute;}
      for(let pass=0;pass<tasks.length+2;pass++){
        let changed=false;
        for(const task of tasks){
          if(task.startDay!=null||!task.after)continue;
          const parent=byId.get(task.after);
          if(parent?.startDay!=null){task.startDay=parent.startDay+Number(parent.durationDays||1);changed=true;}
        }
        if(!changed)break;
      }
      let fallback=Math.min(...tasks.map(task=>task.startDay).filter(Number.isFinite));
      if(!Number.isFinite(fallback))fallback=Math.floor(Date.now()/86400000);
      let cursor=fallback;
      for(const task of tasks){
        if(task.startDay==null)task.startDay=cursor;
        task.endDay=task.startDay+Number(task.durationDays||1);
        cursor=Math.max(cursor,task.endDay);
      }
      const minDay=Math.floor(Math.min(...tasks.map(task=>task.startDay)));
      const maxDay=Math.ceil(Math.max(...tasks.map(task=>task.endDay)));
      const span=Math.max(1,maxDay-minDay);
      const dayPx=Math.max(64,Math.min(118,900/span));
      const timelineWidth=span*dayPx;
      const sections=[];const sectionTasks=new Map();
      for(const task of tasks){if(!sectionTasks.has(task.section)){sectionTasks.set(task.section,[]);sections.push(task.section);}sectionTasks.get(task.section).push(task);}
      const sectionGap=14,taskH=28,laneGap=8,sectionPad=14;
      const sectionHeights=new Map();
      let chartH=0;
      for(const section of sections){const count=Math.max(1,sectionTasks.get(section).length);const h=sectionPad*2+count*taskH+Math.max(0,count-1)*laneGap;sectionHeights.set(section,h);chartH+=h+sectionGap;}
      chartH=Math.max(100,chartH-sectionGap);
      const cx=(this.width/2-this.offsetX)/this.scale,cy=(this.height/2-this.offsetY)/this.scale;
      const labelW=118,left=cx-(timelineWidth+labelW)/2+labelW,top=cy-chartH/2+20;
      const axisY=top-42,titleY=axisY-58;
      const dark=this.theme==='dark',stroke=dark?'#d8d3ca':'#5d5952',textColor=dark?'#ffffff':'#1f1f1f';
      const gridColor=dark?'#4a4d52':'#d9dde3',separatorColor=dark?'#3e4146':'#e6e8eb';
      const taskStroke=dark?'#7aa7ff':'#5f95f5',taskBg=dark?'#243247':'#edf4ff';
      const doneBg=dark?'#30343a':'#eef0f2',doneStroke=dark?'#7b8189':'#aeb5bd';
      const critBg=dark?'#4a2929':'#fff0f0',critStroke=dark?'#e07a7a':'#dc6666';
      const created=[],edges=[];
      const makeDecor=(id,text,x,y,w,h,opts={})=>{
        const node={id:newId(),type:'mindnode',mermaid:true,mermaidType:'gantt',mermaidRole:opts.role||'gantt-decor',mermaidDecorative:true,mermaidId:id,nodeShape:opts.shape||'rect',x,y,w,h,text:text||'',parentId:null,fontSize:opts.fontSize||12,color:opts.color??'rgba(0,0,0,0)',textColor:opts.textColor||textColor,bgColor:opts.bgColor||'transparent',bgOpacity:opts.bgOpacity??0};
        created.push(node);return node;
      };
      const makeAnchor=(id,x,y)=>{
        const node=makeDecor(id,'',x-2,y-2,4,4,{role:'gantt-anchor',shape:'ellipse',color:'rgba(0,0,0,0)',bgOpacity:0});
        return node;
      };
      const fmt=day=>{const d=new Date(Math.round(day)*86400000);return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;};

      makeDecor('__gantt_title',parsed.title||'甘特图',left, titleY, Math.max(260,timelineWidth),36,{role:'gantt-title',fontSize:16});
      const tickStep=Math.max(1,Math.ceil(span/10));
      const tickDays=[];
      for(let d=0;d<=span;d+=tickStep)tickDays.push(d);
      if(tickDays.at(-1)!==span)tickDays.push(span);
      for(const offset of tickDays){
        const x=left+offset*dayPx;
        makeDecor(`tick_${offset}`,fmt(minDay+offset),x-52,axisY-25,104,24,{role:'gantt-tick',fontSize:11});
        const a=makeAnchor(`grid_${offset}_a`,x,axisY+4),b=makeAnchor(`grid_${offset}_b`,x,top+chartH);
        edges.push({id:newId(),type:'mindedge',fromId:a.id,toId:b.id,fromSide:'bottom',toSide:'top',style:'orthogonal',color:gridColor,size:1,arrow:false,label:'',mermaidType:'gantt',mermaidRole:'gantt-grid'});
      }

      let y=top;
      for(let si=0;si<sections.length;si++){
        const section=sections[si],items=sectionTasks.get(section)||[],sectionH=sectionHeights.get(section)||70;
        makeDecor(`band_${si}`,'',left,y,timelineWidth,sectionH,{role:'gantt-band',bgColor:dark?(si%2?'#202226':'#1c1e22'):(si%2?'#f8fafc':'#fffdf7'),bgOpacity:.72});
        makeDecor(`section_${si}`,section,left-labelW-10,y+sectionH/2-18,labelW,36,{role:'gantt-section',fontSize:12});
        items.forEach((task,lane)=>{
          const x=left+(task.startDay-minDay)*dayPx;
          const naturalW=Math.max(20,Number(task.durationDays||1)*dayPx);
          const width=Math.max(28,naturalW-6);
          const flags=new Set(task.flags||[]);
          const isMilestone=flags.has('milestone');
          const node={id:newId(),type:'mindnode',mermaid:true,mermaidType:'gantt',mermaidRole:isMilestone?'gantt-milestone':'gantt-task',mermaidId:task.id,nodeShape:isMilestone?'diamond':'rounded',x:x+3,y:y+sectionPad+lane*(taskH+laneGap),w:isMilestone?28:width,h:taskH,text:isMilestone?'':task.label,parentId:null,fontSize:12,color:flags.has('crit')?critStroke:flags.has('done')?doneStroke:taskStroke,textColor,bgColor:flags.has('crit')?critBg:flags.has('done')?doneBg:taskBg,bgOpacity:1};
          if(isMilestone){node.y+=0;node.x=x+Math.max(0,naturalW/2-14);}
          created.push(node);
        });
        if(si<sections.length-1){
          const lineY=y+sectionH+sectionGap/2,a=makeAnchor(`sep_${si}_a`,left-labelW,lineY),b=makeAnchor(`sep_${si}_b`,left+timelineWidth,lineY);
          edges.push({id:newId(),type:'mindedge',fromId:a.id,toId:b.id,fromSide:'right',toSide:'left',style:'orthogonal',color:separatorColor,size:1,arrow:false,label:'',mermaidType:'gantt',mermaidRole:'gantt-separator'});
        }
        y+=sectionH+sectionGap;
      }
      return{nodes:created,edges};
    }

    mermaidNodeToken(node,index){const id=node.mermaidId&&/^[A-Za-z_]\w*$/.test(node.mermaidId)?node.mermaidId:`node_${index+1}`,label=String(node.text||id).replace(/"/g,'&quot;').replace(/\n/g,'<br/>');if(node.nodeShape==='pill')return`${id}(["${label}"])`;if(node.nodeShape==='diamond')return`${id}{"${label}"}`;if(node.nodeShape==='ellipse')return`${id}(("${label}"))`;if(node.nodeShape==='rounded')return`${id}("${label}")`;return`${id}["${label}"]`;}

    serializeMermaidFlowchart(){
      const nodes=this.elements.filter(el=>el.type==='mindnode'&&el.mermaid),idByNode=new Map();if(!nodes.length)return'';nodes.forEach((node,index)=>{const token=this.mermaidNodeToken(node,index);idByNode.set(node.id,token.match(/^[A-Za-z_]\w*/)[0]);});const lines=['flowchart LR'];nodes.forEach((node,index)=>lines.push(`    ${this.mermaidNodeToken(node,index)}`));for(const edge of this.elements.filter(el=>el.type==='mindedge'&&idByNode.has(el.fromId)&&idByNode.has(el.toId))){const label=edge.label?`|${String(edge.label).replace(/\|/g,'/')}|`:'';lines.push(`    ${idByNode.get(edge.fromId)} -->${label} ${idByNode.get(edge.toId)}`);}return lines.join('\n');
    }

    async copyMermaid(){const source=this.serializeMermaidFlowchart();if(!source){this.toast('当前画板没有 Mermaid 流程图。');return;}try{await navigator.clipboard.writeText(source);this.toast('Mermaid 源码已复制。');}catch{this.toast('无法写入剪贴板。');}}

    openMermaidDialog(edit=false){
      this.closePopovers();const dialog=$('#mermaid-dialog'),ta=$('#mermaid-input');if(!dialog||!ta)return;this.mermaidEditMode=!!edit;const source=edit?this.serializeMermaidFlowchart():'';if(edit&&!source){this.toast('当前画板没有 Mermaid 流程图。');return;}if(edit)ta.value=source;dialog.hidden=false;setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);},0);
    }
    closeMermaidDialog(){const dialog=$('#mermaid-dialog');if(dialog)dialog.hidden=true;this.container.focus({preventScroll:true});}
    generateMermaidFromInput(){
      const ta=$('#mermaid-input'),text=ta?.value||'';
      const checked=globalThis.QuickdrawAI?.validateMermaid?.(text);
      if(!checked?.ok){this.toast(`Mermaid 文本无法解析：${checked?.error||'格式无效'}`);return;}
      if(this.mermaidEditMode&&checked.type!=='flowchart'){this.toast('编辑模式目前只支持 Flowchart；其他图表请作为新图导入。');return;}
      const parsed=checked.parsed;
      if(!parsed?.nodes?.length){this.toast('没有识别到可导入节点。');return;}
      const layout=this.layoutMermaidDiagram(parsed);if(!layout?.nodes?.length){this.toast('Mermaid 图表生成失败。');return;}
      if(this.mermaidEditMode){
        const ids=new Set(this.elements.filter(el=>el.type==='mindnode'&&el.mermaid&&(!el.mermaidType||el.mermaidType==='flowchart')).map(el=>el.id));
        this.elements=this.elements.filter(el=>!ids.has(el.id)&&!(el.type==='mindedge'&&(ids.has(el.fromId)||ids.has(el.toId))));
      }
      this.elements.push(...layout.nodes);this.elements.unshift(...layout.edges);this.setSelection(layout.nodes,false);this.commit();this.render();this.closeMermaidDialog();
      const names={flowchart:'Flowchart',sequence:'Sequence Diagram',state:'State Diagram',gantt:'Gantt',class:'Class Diagram'};
      this.toast(`${this.mermaidEditMode?'已更新':'已生成'} ${names[checked.type]||'Mermaid'}：${layout.nodes.length} 个节点、${layout.edges.length} 条连线。`);this.mermaidEditMode=false;
    }

    // ---------- text ----------
    textLetterSpacing(el){return (el.fontSize||18)*.04;}

    textAdvance(context,text,letterSpacing=0){
      const value=String(text||''),chars=[...value];
      if(!chars.length)return 0;
      return Math.max(0,context.measureText(value).width+letterSpacing*Math.max(0,chars.length-1));
    }

    drawTrackedText(context,text,x,y,letterSpacing=0){
      const value=String(text||'');if(!value)return;
      if('letterSpacing' in context){
        const previous=context.letterSpacing;
        try{context.letterSpacing=`${letterSpacing}px`;context.fillText(value,x,y);}finally{context.letterSpacing=previous;}
        return;
      }
      let xx=x;for(const ch of [...value]){context.fillText(ch,xx,y);xx+=context.measureText(ch).width+letterSpacing;}
    }

    measureTextLayout(el,context=this.ctx) {
      const fs=el.fontSize||18;
      const font=`${fs}px ui-sans-serif,system-ui,sans-serif`;
      const lineHeight=fs*1.3,letterSpacing=this.textLetterSpacing(el);
      context.save();
      context.font=font;
      context.textAlign='left';
      context.textBaseline='alphabetic';
      const maxWidth=el.textMode==='paragraph'?Math.max(24,Math.abs(el.w||160)):Infinity;
      const lines=[];
      for(const paragraph of String(el.text||'').split('\n')){
        if(!Number.isFinite(maxWidth)){lines.push(paragraph);continue;}
        if(!paragraph){lines.push('');continue;}
        let line='';
        for(const ch of [...paragraph]){const next=line+ch;if(line&&this.textAdvance(context,next,letterSpacing)>maxWidth){lines.push(line);line=ch;}else line=next;}
        lines.push(line);
      }
      const rows=lines.map(text=>{
        const metrics=context.measureText(text||' ');
        const measuredLeft=Number(metrics.actualBoundingBoxLeft);
        const measuredAscent=Number(metrics.actualBoundingBoxAscent);
        const measuredDescent=Number(metrics.actualBoundingBoxDescent);
        const left=Number.isFinite(measuredLeft)?measuredLeft:0;
        const width=text?this.textAdvance(context,text,letterSpacing):Math.max(2,metrics.width||0);
        const ascent=Number.isFinite(measuredAscent)&&measuredAscent>0?measuredAscent:fs*.8;
        const descent=Number.isFinite(measuredDescent)&&measuredDescent>=0?measuredDescent:fs*.2;
        return{text,left,width,ascent,descent};
      });
      context.restore();
      const measuredWidth=Math.max(2,...rows.map(row=>row.width));
      const width=el.textMode==='paragraph'?maxWidth:measuredWidth;
      const last=rows.at(-1);
      const contentHeight=Math.max(2,(rows.length-1)*lineHeight+(last?.ascent||fs*.8)+(last?.descent||fs*.2));
      const height=el.textMode==='paragraph'?Math.max(contentHeight,Math.abs(Number(el.h)||0),lineHeight):contentHeight;
      return{font,lineHeight,letterSpacing,rows,width,height,contentHeight};
    }
    updateTextMetrics(el) {
      const layout=this.measureTextLayout(el);
      if(el.textMode!=='paragraph')el.w=layout.width;
      el.h=layout.height;
    }

    createTextEditor(wx,wy,note=false,existing=null,options={}) {
      if(note)return this.createNoteEditor(wx,wy,existing);

      const isNew=!existing;
      const before=existing?clone(existing):null;
      const el=existing||{id:newId(),type:'text',textMode:options.textMode==='paragraph'?'paragraph':'art',x:wx,y:wy,text:'',color:this.currentColor,fontSize:this.currentTextSize||18,w:options.width||2,h:options.height||24};this.currentTextSize=el.fontSize||18;this.updateTextSizeUI?.(this.currentTextSize,true);
      if(isNew)this.elements.push(el);
      this.setSelection([el]);

      const ta=document.createElement('textarea');
      ta.className=`text-editor inline-text-editor${el.textMode==='paragraph'?' paragraph-text-editor':''}`;
      ta.value=el.text||'';
      ta.setAttribute('aria-label','编辑文字');
      ta.spellcheck=false;
      document.body.append(ta);
      this.editingElementId=el.id;

      const syncEditorPosition=()=>{
        const screen=this.worldToScreen(el.x,el.y),rect=this.container.getBoundingClientRect();
        const fs=(el.fontSize||18)*this.scale;
        ta.style.left=`${rect.left+screen.x}px`;
        ta.style.top=`${rect.top+screen.y}px`;
        this.transformTextEditor(ta,el);
        ta.style.fontSize=`${fs}px`;
        ta.style.lineHeight='1.3';
        ta.style.letterSpacing=`${fs*.04}px`;
        ta.style.color=el.color||this.currentColor;
        ta.style.caretColor=el.color||this.currentColor;
        ta.style.textAlign=el.textAlign||'left';
        ta.style.width=`${Math.max(80,(el.w||80)*this.scale+(el.textMode==='paragraph'?0:24))}px`;
        ta.style.height=`${Math.max(fs*1.5,(el.h||fs*1.35)*this.scale+8)}px`;
      };

      const syncText=()=>{
        el.text=ta.value;
        this.updateTextMetrics(el);
        syncEditorPosition();
        this.render();
      };

      let done=false;
      let unbindToolbarFocus=()=>{};
      const finish=(cancel=false)=>{
        if(done)return;done=true;
        unbindToolbarFocus();
        const text=ta.value.replace(/\s+$/,'');
        if(cancel){
          if(isNew)this.elements=this.elements.filter(x=>x!==el);
          else Object.assign(el,before);
        }else if(!text.trim()){
          if(isNew)this.elements=this.elements.filter(x=>x!==el);
          else Object.assign(el,before);
        }else{
          el.text=text;
          this.updateTextMetrics(el);
          this.setSelection([el]);
          this.commit();
        }
        ta.remove();if(this.editingElementId===el.id)this.editingElementId=null;
        this.setTool('select');
        this.render();
      };

      ta.addEventListener('input',syncText);
      unbindToolbarFocus=this.keepTextEditorOpenForToolbar(ta,finish);
      ta.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();finish(true);}
        else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();finish(false);}
      });
      syncEditorPosition();
      this.render();
      setTimeout(()=>{ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);},0);
    }

    createNoteEditor(wx,wy,existing=null) {
      const isNew=!existing,el=existing||{id:newId(),type:'note',x:wx,y:wy,w:180,h:130,text:'',color:this.currentColor,bgColor:this.theme==='dark'?'#6f5b20':'#fff0a6',fontSize:16,textAlign:'left',verticalAlign:'top'};
      el.textAlign=el.textAlign||'left';el.verticalAlign=el.verticalAlign||'top';this.currentTextSize=el.fontSize||16;if(isNew){this.elements.push(el);this.spatialDirty=true;}this.setSelection([el],false);this.updateTextSizeUI(this.currentTextSize,true,'note');this.render();
      const screen=this.worldToScreen(el.x,el.y),rect=this.container.getBoundingClientRect();screen.x+=rect.left;screen.y+=rect.top;
      const ta=document.createElement('textarea');ta.className='text-editor note-text-editor';ta.value=el.text||'';ta.setAttribute('aria-label','编辑便签');ta.spellcheck=false;ta.style.left=`${screen.x}px`;ta.style.top=`${screen.y}px`;ta.style.width=`${(el.w||180)*this.scale}px`;ta.style.height=`${(el.h||130)*this.scale}px`;ta.style.background=el.bgColor||(this.theme==='dark'?'#6f5b20':'#fff0a6');ta.style.color=el.color||(this.theme==='dark'?'#fff8dc':'#2b261d');ta.style.fontSize=`${(el.fontSize||16)*this.scale}px`;ta.style.textAlign=el.textAlign;this.transformTextEditor(ta,el);
      document.body.append(ta);let done=false,resizeObserver=null;
      const syncVertical=()=>{ta.style.paddingTop='12px';ta.style.paddingBottom='12px';const content=Math.max((el.fontSize||16)*1.35,ta.scrollHeight-24),available=Math.max(0,ta.clientHeight-24-content),extra=el.verticalAlign==='bottom'?available:el.verticalAlign==='middle'?available/2:0;ta.style.paddingTop=`${12+extra}px`;};
      const syncEditor=()=>{el.text=ta.value;el.w=Math.max(120,ta.offsetWidth/this.scale);el.h=Math.max(80,ta.offsetHeight/this.scale);syncVertical();this.spatialDirty=true;this.render();};
      ta.addEventListener('input',syncEditor);if(globalThis.ResizeObserver){resizeObserver=new ResizeObserver(syncEditor);resizeObserver.observe(ta,{box:'border-box'});}setTimeout(()=>{syncVertical();ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);},0);
      ta.addEventListener('keydown',e=>{
        if(e.key!=='Enter'||e.shiftKey||e.ctrlKey||e.metaKey||e.isComposing||ta.selectionStart!==ta.selectionEnd)return;
        const cursor=ta.selectionStart,start=ta.value.lastIndexOf('\n',cursor-1)+1,line=ta.value.slice(start,cursor);
        if(cursor<ta.value.length&&ta.value[cursor]!=='\n')return;
        const m=/^(\s*)([-*]|\d+\.)\s+(\[[ xX]\]\s+)?(.*)$/.exec(line);
        if(!m)return;
        e.preventDefault();
        if(!m[4].trim()){
          ta.setRangeText('',start,cursor,'end');
          syncEditor();
          return;
        }
        const marker=/^\d+\.$/.test(m[2])?`${Number(m[2].slice(0,-1))+1}.`:m[2];
        const next=`${m[1]}${marker} ${m[3]?'[ ] ':''}`;
        ta.setRangeText('\n'+next,cursor,cursor,'end');syncEditor();
      });
      let unbindToolbarFocus=()=>{};
      const finish=(cancel=false)=>{if(done)return;done=true;unbindToolbarFocus();resizeObserver?.disconnect();if(!cancel)syncEditor();ta.remove();if(isNew||!cancel)this.commit();this.setTool('select');this.render();};
      unbindToolbarFocus=this.keepTextEditorOpenForToolbar(ta,finish);
      ta.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();finish(true);}});
    }
    editTextElement(el){if(el.type==='mindnode')return this.editMindNode(el,false);this.createTextEditor(el.x,el.y,el.type==='note',el);}

    // ---------- image ----------
    async initWindowContext() {
      if (!globalThis.chrome?.windows?.getCurrent) return;
      try { this.windowId=(await chrome.windows.getCurrent()).id ?? null; } catch { this.windowId=null; }
    }

    pendingCaptureKey() { return `quickdraw_pending_capture:${this.windowId ?? 'default'}`; }

    setupImageHandlers() {
      $('#btn-upload-img').addEventListener('click',()=>$('#file-input').click());
      $('#file-input').addEventListener('change',e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)this.insertImages(files).catch(error=>this.handleImageError(error));});
      window.addEventListener('paste',e=>{
        if(e.defaultPrevented||this.isTextEditingTarget(e.target)||this.isTextEditingTarget(document.activeElement)||$$('[role="dialog"]').some(dialog=>!dialog.hidden)||$$('.popover').some(popover=>!popover.hidden))return;
        const svgText=String(e.clipboardData?.getData('image/svg+xml')||e.clipboardData?.getData('text/plain')||'').trim();
        if(/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svgText)){e.preventDefault();try{this.insertPastedSVG(svgText);}catch(error){console.error('Quickdraw SVG paste',error);this.toast(error?.message||'SVG 导入失败。');}return;}
        for(const item of e.clipboardData?.items||[]){if(item.type.startsWith('image/')){const f=item.getAsFile();if(f){e.preventDefault();this.insertImage(f).catch(error=>this.handleImageError(error));return;}}}
      });
      this.container.addEventListener('dragover',e=>{e.preventDefault();});
      this.container.addEventListener('drop',e=>{e.preventDefault();const p=this.eventPos(e);const files=Array.from(e.dataTransfer?.files||[]);if(files.length)this.insertImages(files,p.x,p.y).catch(error=>this.handleImageError(error));else{const u=(e.dataTransfer?.getData('text/uri-list')||e.dataTransfer?.getData('text/plain')||'').trim();if(u)this.insertRemoteImage(u,p.x,p.y);}});
      if(globalThis.chrome?.storage?.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{
        const key=this.pendingCaptureKey();
        if(area==='session'&&changes[key]?.newValue)this.consumePendingCapture(changes[key].newValue);
        if(area==='local'&&changes.pending_image?.newValue)this.consumePendingCapture({kind:'image-url',url:changes.pending_image.newValue});
      });
    }

    fileToDataUrl(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file);});}

    insertPastedSVG(text){
      const parsed=globalThis.QuickdrawSVGImport.parse(text,{newId});const items=parsed.elements;if(!items.length)throw new Error('SVG 中没有可导入的矢量形状。');
      const sourceBounds=this.getElementsBBox(items);if(!sourceBounds)throw new Error('SVG 尺寸无效。');
      const viewport={w:Math.max(80,this.width/this.scale*.7),h:Math.max(80,this.height/this.scale*.7)},fit=Math.min(1,viewport.w/Math.max(sourceBounds.w,1e-6),viewport.h/Math.max(sourceBounds.h,1e-6)),center=this.screenToWorld(this.width/2,this.height/2),dx=center.x-(sourceBounds.x+sourceBounds.w/2)*fit,dy=center.y-(sourceBounds.y+sourceBounds.h/2)*fit,matrix=[fit,0,0,fit,dx,dy];
      for(const el of items)el.transform=matrix;
      if(items.length>1){const groupId=`g${newId()}`;this.groups.push({id:groupId,parentGroupId:null,rotation:0});for(const el of items)el.groupId=groupId;}
      this.elements.push(...items);this.setSelection(items,false);this.spatialDirty=true;this.commit();this.render();this.toast(parsed.degradedGradients?`已粘贴 ${items.length} 个可编辑 SVG 形状；渐变已转为近似纯色。`:`已粘贴 ${items.length} 个可编辑 SVG 形状。`);
    }

    async ensureHostPermission(url) {
      if(!globalThis.chrome?.permissions||!/^https?:/i.test(url))return true;
      const origin=`${new URL(url).origin}/*`;
      return chrome.permissions.request({origins:[origin]});
    }

    async insertRemoteImage(url,x,y,sourceUrl=url,permissionGranted=false){
      try{if(url.startsWith('data:image'))return this.insertImage(url,x,y,{sourceUrl});if(!permissionGranted&&!await this.ensureHostPermission(url))throw new Error('permission-denied');const r=await fetch(url);if(!r.ok)throw new Error(`HTTP ${r.status}`);return this.insertImage(await r.blob(),x,y,{sourceUrl});}catch(error){this.handleImageError(error);}
    }

    async checkPendingCapture(){
      const key=this.pendingCaptureKey();
      if(globalThis.chrome?.storage?.session){const r=await this.store.get([key],'session');if(r[key])await this.consumePendingCapture(r[key]);}
      if(globalThis.chrome?.storage?.local){const legacy=await this.storageGet(['pending_image']);if(legacy.pending_image){await this.storageRemove(['pending_image']);await this.consumePendingCapture({kind:'image-url',url:legacy.pending_image});}}
    }

    async consumePendingCapture(payload){
      if(!payload)return;const key=this.pendingCaptureKey();
      if(globalThis.chrome?.storage?.session)await this.store.remove([key],'session').catch(()=>{});
      if(payload.kind==='error'){this.toast(payload.message||'网页内容采集失败。');return;}
      if(payload.kind==='selection'){const text=String(payload.text||'').trim();if(!text)return;this.insertNoteAtCenter(`${text}${payload.sourceUrl?`\n\n[来源](${payload.sourceUrl})`:''}`,{sourceUrl:payload.sourceUrl});return;}
      if(payload.kind==='asset')return this.insertStoredImage(payload.assetId,null,null,{sourceUrl:payload.sourceUrl}).catch(error=>this.handleImageError(error));
      if(payload.kind==='screenshot'||payload.kind==='image-data')return this.insertImage(payload.data,null,null,{sourceUrl:payload.sourceUrl}).catch(error=>this.handleImageError(error));
      if(payload.kind==='image-url')return this.insertRemoteImage(payload.url,null,null,payload.sourceUrl||payload.url,!!payload.permissionGranted);
    }

    insertNoteAtCenter(text,meta={}){
      const x=(this.width/2-this.offsetX)/this.scale-90,y=(this.height/2-this.offsetY)/this.scale-65;
      const el={id:newId(),type:'note',x,y,w:220,h:150,text,color:this.currentColor,bgColor:this.theme==='dark'?'#6f5b20':'#fff0a6',fontSize:15,...meta};
      this.elements.push(el);this.setSelection([el]);this.setTool('select');this.commit();this.render();
    }

    handleImageError(error){const message=String(error?.message||error||'');if(message.includes('permission'))this.toast('未获得该网站的图片读取权限。');else if(message.includes('large'))this.toast('图片过大：请选择 25 MB、5000 万像素以内的图片。');else if(message.includes('type'))this.toast('文件不是可识别的图片。');else this.toast('图片读取失败，可尝试复制图片后粘贴。');}

    backgroundRemovalProgress(update,prefix=''){
      const messages={signature:'正在获取匿名上传凭证…',uploading:'正在上传图片…',creating:'正在创建抠图任务…',downloading:'正在获取透明图片…'};
      if(messages[update?.state]){this.toast(`${prefix}${messages[update.state]}`);return;}
      if(update?.state==='processing'){
        const queue=Number(update.position)||0,progress=Number(update.progress)||0;
        this.toast(`${prefix}${queue>0?`抠图排队中：前面 ${queue} 个任务…`:progress>0?`AI 抠图处理中 ${Math.min(100,Math.round(progress))}%…`:'AI 抠图处理中…'}`);
      }
    }

    async imageBlobToPng(blob){
      if(blob.type==='image/png')return blob;
      let source;
      try{
        source=await this.loadCropDrawable(blob);const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;const context=canvas.getContext('2d');if(!context)throw new Error('canvas-unavailable');context.drawImage(source.drawable,0,0);return await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('png-encode-failed')),'image/png'));
      }finally{source?.dispose?.();}
    }

    async removeSelectedImageBackground(){
      const selected=this.getSelectedElements(),targets=selected.filter(element=>element.type==='image');
      if(!targets.length||targets.length!==selected.length){this.toast('请只选择一张或多张图片。');return;}
      if(this.backgroundRemovalInProgress){this.toast('已有抠图任务正在处理。');return;}
      if(this.cropTarget){this.cropSession+=1;this.cropTarget=null;this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.remove('crop-mode');}
      if(this.watermarkTarget){this.watermarkSession+=1;this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');}
      const controller=new AbortController(),signal=controller.signal;this.backgroundRemovalController=controller;
      this.backgroundRemovalInProgress=true;this.updateHistoryUI();let succeeded=0,failed=0,lastError='';
      try{
        for(let index=0;index<targets.length;index+=1){
          if(signal.aborted)break;
          const target=targets[index],prefix=targets.length>1?`[${index+1}/${targets.length}] `:'';
          try{
            if(!this.elements.includes(target))throw new Error('图片已从画布移除。');
            const record=await this.store.getAsset(target.assetId);if(!record?.blob)throw new Error('图片资源不存在。');
            const dimensions=await this.decodeImageBlob(record.blob);
            signal.throwIfAborted();
            const result=await this.koukoutuClient.removeBackground(record.blob,dimensions,update=>{if(!signal.aborted)this.backgroundRemovalProgress(update,prefix);},signal);
            const png=await this.imageBlobToPng(result);
            signal.throwIfAborted();
            if(!this.elements.includes(target))throw new Error('图片已从画布移除。');
            const oldAssetId=target.assetId,newAssetId=await this.store.putAsset(png,{sourceUrl:target.sourceUrl||'',backgroundRemovedFrom:oldAssetId,service:'koukoutu'});
            if(signal.aborted){await this.store.deleteAsset(newAssetId);break;}
            target.assetId=newAssetId;this.imageCache.delete(oldAssetId);this.getCachedImage(target);this.commit();this.render();succeeded+=1;
          }catch(error){if(signal.aborted)break;failed+=1;lastError=error?.message||'抠图失败';console.error(`Quickdraw background removal failed (${index+1}/${targets.length})`,error);this.toast(`${prefix}${lastError}，继续处理下一张…`);}
        }
      }finally{
        this.backgroundRemovalController=null;this.backgroundRemovalInProgress=false;this.setSelection(targets.filter(target=>this.elements.includes(target)),false);this.updateHistoryUI();this.render();
      }
      if(signal.aborted)this.toast(`抠图已取消${succeeded?`，已完成 ${succeeded} 张，可撤销恢复`:''}。`);
      else if(succeeded&&failed)this.toast(`批量抠图完成：成功 ${succeeded} 张，失败 ${failed} 张。`);
      else if(succeeded)this.toast(targets.length>1?`批量抠图完成，共 ${succeeded} 张。`:'背景已移除，可使用撤销恢复。');
      else this.toast(lastError||'抠图失败，请稍后重试。');
    }

    startWatermarkRemoval(){
      const selected=this.getSelectedElements(),target=selected.length===1&&selected[0].type==='image'?selected[0]:null;
      if(!target){this.toast('请先单独选择一张图片。');return;}
      if(this.backgroundRemovalInProgress||this.watermarkRemovalInProgress){this.toast('图片处理任务正在进行中。');return;}
      if(this.watermarkTarget===target){this.cancelWatermarkRemoval();return;}
      if(this.cropTarget){this.cropSession+=1;this.cropTarget=null;this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.remove('crop-mode');}
      this.closePopovers();this.watermarkSession+=1;this.watermarkTarget=target;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.add('watermark-mode');this.updateHistoryUI();this.render();this.toast('在图片内部拖拽框选水印区域 · Esc 取消');
    }

    cancelWatermarkRemoval(notify=false){
      this.watermarkSession+=1;this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');this.updateHistoryUI();this.render();if(notify)this.toast('已取消去水印。');
    }

    ensureOpenCvSandbox(){
      if(this.openCvSandbox?.contentWindow&&this.openCvSandbox.dataset.ready==='true')return Promise.resolve(this.openCvSandbox);
      if(this.openCvSandboxReadyPromise)return this.openCvSandboxReadyPromise;
      this.openCvSandbox=document.createElement('iframe');this.openCvSandbox.id='quickdraw-opencv-sandbox';this.openCvSandbox.hidden=true;this.openCvSandbox.src=globalThis.chrome?.runtime?.getURL?chrome.runtime.getURL('opencv-sandbox.html'):'opencv-sandbox.html';
      this.openCvSandboxReadyPromise=new Promise((resolve,reject)=>{
        const frame=this.openCvSandbox;let settled=false;const timeout=setTimeout(()=>finish(new Error('OpenCV 加载超时。')),45_000);
        const onMessage=event=>{if(event.source!==frame.contentWindow||event.data?.channel!=='quickdraw-opencv')return;if(event.data.type==='ready')finish();else if(event.data.type==='startup-error')finish(new Error(event.data.message||'OpenCV 初始化失败。'));};
        const finish=error=>{if(settled)return;settled=true;clearTimeout(timeout);window.removeEventListener('message',onMessage);if(error){frame.remove();this.openCvSandbox=null;this.openCvSandboxReadyPromise=null;reject(error);}else{frame.dataset.ready='true';resolve(frame);}};
        window.addEventListener('message',onMessage);document.body.append(frame);
      });
      return this.openCvSandboxReadyPromise;
    }

    async runTeleaInSandbox(imageData,region){
      const frame=await this.ensureOpenCvSandbox(),requestId=newId();
      return new Promise((resolve,reject)=>{
        let settled=false;const timeout=setTimeout(()=>finish(new Error('Telea 修复超时。')),60_000);
        const onMessage=event=>{if(event.source!==frame.contentWindow||event.data?.channel!=='quickdraw-opencv'||event.data.requestId!==requestId)return;if(event.data.type==='result')finish(null,new Uint8ClampedArray(event.data.pixels));else if(event.data.type==='error')finish(new Error(event.data.message||'Telea 修复失败。'));};
        const finish=(error,pixels)=>{if(settled)return;settled=true;clearTimeout(timeout);window.removeEventListener('message',onMessage);error?reject(error):resolve(pixels);};
        window.addEventListener('message',onMessage);const pixels=imageData.data.buffer;frame.contentWindow.postMessage({channel:'quickdraw-opencv',type:'inpaint',requestId,width:imageData.width,height:imageData.height,region,pixels},'*',[pixels]);
      });
    }

    async applyWatermarkRemoval(rect){
      const target=this.watermarkTarget,session=this.watermarkSession;if(!target||!this.elements.includes(target))return this.cancelWatermarkRemoval();
      this.watermarkRemovalInProgress=true;this.updateHistoryUI();let source;
      try{
        const record=await this.store.getAsset(target.assetId);if(!record?.blob)throw new Error('图片资源不存在。');
        source=await this.loadCropDrawable(record.blob);if(this.watermarkSession!==session||this.watermarkTarget!==target)return;
        const bounds=this.getRawElementBBox(target),scaleX=source.width/bounds.w,scaleY=source.height/bounds.h;
        let x0=Math.floor((rect.x-bounds.x)*scaleX),y0=Math.floor((rect.y-bounds.y)*scaleY),x1=Math.ceil((rect.x+rect.w-bounds.x)*scaleX),y1=Math.ceil((rect.y+rect.h-bounds.y)*scaleY);
        const maskPadding=2;x0=clamp(x0-maskPadding,0,source.width-1);y0=clamp(y0-maskPadding,0,source.height-1);x1=clamp(x1+maskPadding,x0+1,source.width);y1=clamp(y1+maskPadding,y0+1,source.height);
        const maskWidth=x1-x0,maskHeight=y1-y0,margin=Math.min(192,Math.max(32,Math.ceil(Math.max(maskWidth,maskHeight)*.35)));
        const roiX=Math.max(0,x0-margin),roiY=Math.max(0,y0-margin),roiRight=Math.min(source.width,x1+margin),roiBottom=Math.min(source.height,y1+margin),roiWidth=roiRight-roiX,roiHeight=roiBottom-roiY;
        if(source.width>16384||source.height>16384)throw new Error('图片尺寸过大，暂不支持去水印。');
        if(roiWidth*roiHeight>12_000_000)throw new Error('框选区域过大，请缩小到水印附近。');
        const roiCanvas=document.createElement('canvas');roiCanvas.width=roiWidth;roiCanvas.height=roiHeight;const roiContext=roiCanvas.getContext('2d',{willReadFrequently:true});if(!roiContext)throw new Error('无法读取图片像素。');roiContext.drawImage(source.drawable,roiX,roiY,roiWidth,roiHeight,0,0,roiWidth,roiHeight);const imageData=roiContext.getImageData(0,0,roiWidth,roiHeight);
        this.toast('正在加载 Telea 快速修复组件…');const region={x0:x0-roiX,y0:y0-roiY,x1:x1-roiX,y1:y1-roiY};const pixels=await this.runTeleaInSandbox(imageData,region);if(this.watermarkSession!==session||this.watermarkTarget!==target)return;roiContext.putImageData(new ImageData(pixels,roiWidth,roiHeight),0,0);
        const output=document.createElement('canvas');output.width=source.width;output.height=source.height;const outputContext=output.getContext('2d');if(!outputContext)throw new Error('无法生成修复图片。');outputContext.drawImage(source.drawable,0,0);outputContext.drawImage(roiCanvas,roiX,roiY);
        const blob=await new Promise((resolve,reject)=>output.toBlob(value=>value?resolve(value):reject(new Error('修复图片编码失败。')),'image/png'));if(this.watermarkSession!==session||this.watermarkTarget!==target||!this.elements.includes(target))return;
        const oldAssetId=target.assetId,newAssetId=await this.store.putAsset(blob,{sourceUrl:target.sourceUrl||'',watermarkRemovedFrom:oldAssetId,method:'opencv-telea'});if(this.watermarkSession!==session||this.watermarkTarget!==target||!this.elements.includes(target))return;target.assetId=newAssetId;this.imageCache.delete(oldAssetId);this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');this.setSelection([target],false);this.getCachedImage(target);this.commit();this.render();this.toast('水印区域已使用 Telea 修复，可撤销恢复。');
      }catch(error){console.error('Quickdraw Telea watermark removal failed',error);this.watermarkRect=null;this.toast(error?.message||'去水印失败，请重新框选。');this.render();}
      finally{source?.dispose?.();this.watermarkRemovalInProgress=false;this.updateHistoryUI();}
    }

    cropHandles(){
      if(!this.cropTarget||!this.cropRect)return [];
      return this.selectionHandlesForBBox(this.cropRect).map(h=>({...h,...QDVector.point(QDVector.matrix(this.cropTarget),h)}));
    }

    beginCropDrag(e){
      if(this.cropApplyingSession!=null&&this.cropApplyingSession===this.cropSession){this.pointerDown=false;return;}
      const target=this.cropTarget,bounds=this.getRawElementBBox(target),world=this.eventPos(e),p=this.imageLocalPoint(target,world),rect=this.cropRect;
      const handle=this.cropHandles().find(h=>Math.hypot(h.x-world.x,h.y-world.y)<=9/this.scale);
      if(!handle&&(p.x<bounds.x||p.x>bounds.x+bounds.w||p.y<bounds.y||p.y>bounds.y+bounds.h)){this.pointerDown=false;return;}
      this.captureInteractionPointer(e.pointerId);
      const inside=rect&&p.x>=rect.x&&p.x<=rect.x+rect.w&&p.y>=rect.y&&p.y<=rect.y+rect.h;
      this.cropDrag={mode:handle?'resize':inside?'move':'new',handle:handle?.name,start:p,rect:rect?{...rect}:null};
      if(this.cropDrag.mode==='new'){this.cropStart=p;this.cropRect={x:p.x,y:p.y,w:0,h:0};}
      this.render();
    }

    moveCropDrag(e){
      const world=this.eventPos(e),p=this.imageLocalPoint(this.cropTarget,world),d=this.cropDrag,b=this.getRawElementBBox(this.cropTarget);
      if(!d){const handle=this.cropHandles().find(h=>Math.hypot(h.x-world.x,h.y-world.y)<=9/this.scale),r=this.cropRect;this.container.style.cursor=handle?({n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',ne:'nesw-resize',sw:'nesw-resize',nw:'nwse-resize',se:'nwse-resize'}[handle.name]):r&&p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h?'move':'crosshair';return;}
      if(d.mode==='new')this.cropRect=QDVector.cropRect(d.start,{x:clamp(p.x,b.x,b.x+b.w),y:clamp(p.y,b.y,b.y+b.h)},b,this.cropRatio||0);
      else if(d.mode==='move'){const r=d.rect;this.cropRect={...r,x:clamp(r.x+p.x-d.start.x,b.x,b.x+b.w-r.w),y:clamp(r.y+p.y-d.start.y,b.y,b.y+b.h-r.h)};}
      else{
        const r=d.rect,h=d.handle,ratio=this.cropRatio||0,min=1e-4,dx=p.x-d.start.x,dy=p.y-d.start.y;
        let left=r.x,right=r.x+r.w,top=r.y,bottom=r.y+r.h;
        if(h.includes('w'))left=clamp(r.x+dx,b.x,right-min);if(h.includes('e'))right=clamp(r.x+r.w+dx,left+min,b.x+b.w);
        if(h.includes('n'))top=clamp(r.y+dy,b.y,bottom-min);if(h.includes('s'))bottom=clamp(r.y+r.h+dy,top+min,b.y+b.h);
        if(ratio&&h.length===2){const anchor={x:h.includes('w')?r.x+r.w:r.x,y:h.includes('n')?r.y+r.h:r.y};this.cropRect=QDVector.cropRect(anchor,{x:h.includes('w')?left:right,y:h.includes('n')?top:bottom},b,ratio);}
        else if(ratio&&['n','s'].includes(h)){const cx=r.x+r.w/2,anchor=h==='n'?r.y+r.h:r.y,available=h==='n'?anchor-b.y:b.y+b.h-anchor,height=Math.min(bottom-top,available,2*Math.min(cx-b.x,b.x+b.w-cx)/ratio);this.cropRect={x:cx-height*ratio/2,y:h==='n'?anchor-height:anchor,w:height*ratio,h:height};}
        else if(ratio){const cy=r.y+r.h/2,anchor=h==='w'?r.x+r.w:r.x,available=h==='w'?anchor-b.x:b.x+b.w-anchor,width=Math.min(right-left,available,2*Math.min(cy-b.y,b.y+b.h-cy)*ratio);this.cropRect={x:h==='w'?anchor-width:anchor,y:cy-width/ratio/2,w:width,h:width/ratio};}
        else this.cropRect={x:left,y:top,w:right-left,h:bottom-top};
      }
      this.render();
    }

    endCropDrag(e){
      const previous=this.cropDrag.rect,rect=this.cropRect;this.cropDrag=null;this.cropStart=null;this.pointerDown=false;
      if(e?.type==='pointercancel')this.cropRect=previous;
      else if(!rect||rect.w<8/this.scale||rect.h<8/this.scale){this.cropRect=previous;this.toast('请拖出有效的裁剪区域。');}
      this.render();
    }

    startImageCrop(){const selected=this.getSelectedElements();if(selected.length!==1||selected[0].type!=='image'){this.toast('请先单独选择一张图片。');return;}if(this.cropTarget===selected[0]){this.cancelImageCrop();return;}if(this.watermarkTarget){this.watermarkSession+=1;this.watermarkTarget=null;this.watermarkStart=null;this.watermarkRect=null;this.container.classList.remove('watermark-mode');}this.closePopovers();this.cropSession++;this.cropTarget=selected[0];this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.add('crop-mode');this.updateHistoryUI();this.render();this.toast('拖拽框选后可移动或调整裁剪框 · 框内双击确认 · Esc 取消');}

    cancelImageCrop(notify=false){if(this.cropDrag){this.pointerDown=false;this.releaseInteractionPointer();}this.cropSession++;this.cropTarget=null;this.cropStart=null;this.cropDrag=null;this.cropRect=null;this.container.style.cursor='';this.container.classList.remove('crop-mode');this.updateHistoryUI();this.render();if(notify)this.toast('已取消图片裁剪。');}

    async loadCropDrawable(blob){
      if(globalThis.createImageBitmap){try{const bitmap=await createImageBitmap(blob);return{drawable:bitmap,width:bitmap.width,height:bitmap.height,dispose:()=>bitmap.close?.()};}catch{}}
      const url=URL.createObjectURL(blob);try{const image=await new Promise((resolve,reject)=>{const value=new Image();value.onload=()=>resolve(value);value.onerror=()=>reject(new Error('image-decode-failed'));value.src=url;});return{drawable:image,width:image.naturalWidth,height:image.naturalHeight,dispose:()=>URL.revokeObjectURL(url)};}catch(error){URL.revokeObjectURL(url);throw error;}
    }

    async applyImageCrop(rect){
      const target=this.cropTarget,session=this.cropSession;if(!target||!this.elements.includes(target))return this.cancelImageCrop();
      if(this.cropApplyingSession!=null&&this.cropApplyingSession===session)return;this.cropApplyingSession=session;
      let source;
      try{
        const record=await this.store.getAsset(target.assetId);if(!record?.blob)throw new Error('missing-asset');source=await this.loadCropDrawable(record.blob);if(this.cropSession!==session||this.cropTarget!==target)return;const bounds=this.getRawElementBBox(target),rx=clamp((rect.x-bounds.x)/bounds.w,0,1),ry=clamp((rect.y-bounds.y)/bounds.h,0,1),rw=clamp(rect.w/bounds.w,0,1-rx),rh=clamp(rect.h/bounds.h,0,1-ry),sx=rx*source.width,sy=ry*source.height,sw=Math.max(1,rw*source.width),sh=Math.max(1,rh*source.height),outputScale=Math.min(1,16384/sw,16384/sh,Math.sqrt(50_000_000/(sw*sh))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(sw*outputScale));canvas.height=Math.max(1,Math.round(sh*outputScale));const context=canvas.getContext('2d');if(!context)throw new Error('canvas-unavailable');context.drawImage(source.drawable,sx,sy,sw,sh,0,0,canvas.width,canvas.height);const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('crop-encode-failed')),'image/png'));if(this.cropSession!==session||this.cropTarget!==target||!this.elements.includes(target))return;const oldAssetId=target.assetId,newAssetId=await this.store.putAsset(blob,{sourceUrl:target.sourceUrl||'',croppedFrom:oldAssetId});if(this.cropSession!==session||this.cropTarget!==target)return;target.assetId=newAssetId;target.x=rect.x;target.y=rect.y;target.w=rect.w;target.h=rect.h;this.imageCache.delete(oldAssetId);this.cancelImageCrop();this.setSelection([target],false);this.getCachedImage(target);this.commit();this.render();this.toast('图片已裁剪，可使用撤销恢复。');
      }catch(error){console.error(error);this.toast('图片裁剪失败，请重新选择区域。');this.render();}finally{source?.dispose?.();if(this.cropApplyingSession===session)this.cropApplyingSession=null;}
    }

    async decodeImageBlob(blob){
      if(!blob?.type?.startsWith('image/'))throw new Error('invalid-type');if(blob.size>25*1024*1024)throw new Error('image-too-large');const url=URL.createObjectURL(blob);
      try{return await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>img.naturalWidth*img.naturalHeight>50_000_000?reject(new Error('image-too-large')):resolve({width:img.naturalWidth,height:img.naturalHeight});img.onerror=()=>reject(new Error('invalid-type'));img.src=url;});}finally{URL.revokeObjectURL(url);}
    }

    async migrateImageAssets(){let changed=false;for(const el of this.elements.filter(item=>item.type==='image'&&!item.assetId&&item.src?.startsWith('data:image'))){try{const blob=await this.store.dataUrlToBlob(el.src);el.assetId=await this.store.putAsset(blob,{migrated:true});delete el.src;changed=true;}catch{}}return changed;}

    async preloadImages(){const imgTargets=this.elements.flatMap(el=>el.type==='image'?[el]:(el.imageAssetId?[{assetId:el.imageAssetId}]:[]));await Promise.all(imgTargets.map(el=>new Promise(resolve=>{const img=this.getCachedImage(el);if(img?.complete)return resolve();const done=()=>resolve();img?.addEventListener('load',done,{once:true});img?.addEventListener('error',done,{once:true});setTimeout(done,2000);})));this.render();}

    async insertStoredImage(assetId,x,y,meta={},knownDimensions=null){
      let dimensions=knownDimensions;if(!dimensions){const record=await this.store.getAsset(assetId);if(!record?.blob)throw new Error('missing-asset');dimensions=await this.decodeImageBlob(record.blob);}
      const naturalWidth=dimensions.width||300,naturalHeight=dimensions.height||200;
      let w=naturalWidth,h=naturalHeight;
      const max=clamp(Math.min(this.width,this.height)/this.scale*.68,640,960);
      if(w>max||h>max){const factor=Math.min(max/w,max/h);w*=factor;h*=factor;}
      if(x==null||y==null){x=(this.width/2-this.offsetX)/this.scale-w/2;y=(this.height/2-this.offsetY)/this.scale-h/2;}
      const el={id:newId(),type:'image',assetId,x,y,w,h,naturalWidth,naturalHeight,sourceUrl:meta.sourceUrl||''};this.elements.push(el);this.getCachedImage(el);this.setSelection([el]);this.setTool('select');this.commit();this.render();return el;
    }

    async insertStoredImages(items, x, y, meta = {}) {
      const source = Array.isArray(items) ? items : [];
      if (!source.length) throw new Error('missing-asset');
      const prepared = [];
      // Resolve and decode every asset before changing the document. This
      // keeps a missing second image from leaving a partially inserted group.
      for (const item of source) {
        const assetId = String(item?.assetId || '').trim();
        if (!assetId) throw new Error('missing-asset');
        const record = await this.store.getAsset(assetId);
        if (!record?.blob) throw new Error('missing-asset');
        let dimensions = item.imageWidth > 0 && item.imageHeight > 0 ? { width: item.imageWidth, height: item.imageHeight } : null;
        if (!dimensions) {
          dimensions = await this.decodeImageBlob(record.blob);
        }
        const naturalWidth=dimensions.width||300,naturalHeight=dimensions.height||200;
        let w=naturalWidth,h=naturalHeight;
        const max=clamp(Math.min(this.width,this.height)/this.scale*.68,640,960);
        if (w > max || h > max) { const scale = Math.min(max / w, max / h); w *= scale; h *= scale; }
        prepared.push({ item, assetId, w, h, naturalWidth, naturalHeight });
      }
      if(meta.boardId!==undefined&&(this.boardLoading||this.currentFileId!==meta.boardId||this.aiBoardEpoch!==meta.boardEpoch))throw new Error('import-context-changed');
      const gap=24,columns=meta.layout==='grid'?Math.ceil(Math.sqrt(prepared.length)):prepared.length;
      const cellW=Math.max(...prepared.map(item=>item.w)),cellH=Math.max(...prepared.map(item=>item.h));
      const totalWidth=meta.layout==='grid'?columns*cellW+gap*(columns-1):prepared.reduce((sum,item)=>sum+item.w,0)+gap*(prepared.length-1);
      const totalHeight=meta.layout==='grid'?Math.ceil(prepared.length/columns)*cellH+gap*(Math.ceil(prepared.length/columns)-1):cellH;
      const startX=x??((this.width/2-this.offsetX)/this.scale-totalWidth/2),startY=y??((this.height/2-this.offsetY)/this.scale-totalHeight/2);
      let cursorX=startX;
      const elements=prepared.map(({item,assetId,w,h,naturalWidth,naturalHeight},i)=>{
        const element={id:newId(),type:'image',assetId,x:meta.layout==='grid'?startX+(i%columns)*(cellW+gap):cursorX,y:meta.layout==='grid'?startY+Math.floor(i/columns)*(cellH+gap):startY,w,h,naturalWidth,naturalHeight,sourceUrl:String(item.imageUrl||meta.sourceUrl||''),aiTaskId:meta.aiTaskId||'',sourceAssetId:item.sourceAssetId||meta.sourceAssetId||'',sourceElementId:meta.sourceElementId||'',compositedFrom:item.compositedFrom||''};
        cursorX+=w+gap;this.elements.push(element);this.getCachedImage(element);return element;
      });
      if(elements.length>1){const groupId=`g${newId()}`;this.groups.push({id:groupId,parentGroupId:null,rotation:0});for(const element of elements)element.groupId=groupId;}
      this.setSelection(elements, false);
      this.setTool('select');
      this.commit();
      this.render();
      return elements;
    }

    async insertImages(files,x,y){
      const boardId=this.currentFileId,boardEpoch=this.aiBoardEpoch,prepared=[],failed=[];
      const current=()=>!this.boardLoading&&this.currentFileId===boardId&&this.aiBoardEpoch===boardEpoch;
      const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',avif:'image/avif',bmp:'image/bmp',ico:'image/x-icon'};
      let inserted=false;
      try{
        for(const file of files){
          if(!current())throw new Error('import-context-changed');
          try{
            const type=file.type||types[String(file.name||'').split('.').pop().toLowerCase()]||'';
            if(!type.startsWith('image/'))throw new Error('invalid-type');
            const blob=file.type?file:file.slice(0,file.size,type),dimensions=await this.decodeImageBlob(blob);
            if(!current())throw new Error('import-context-changed');
            const assetId=await this.store.putAsset(blob,{name:file.name||''});prepared.push({assetId,imageWidth:dimensions.width,imageHeight:dimensions.height});
          }catch(error){if(error.message==='import-context-changed')throw error;failed.push({name:file.name||'未命名文件',reason:String(error.message||'')});}
        }
        if(!current())throw new Error('import-context-changed');
        const elements=prepared.length?await this.insertStoredImages(prepared,x,y,{layout:'grid',boardId,boardEpoch}):[];inserted=true;
        const detail=failed.length?`；${failed.length} 个文件未导入（${failed.slice(0,3).map(f=>f.name).join('、')}${failed.length>3?'等':''}）。${failed.some(f=>f.reason.includes('large'))?'单张需在 25 MB、5000 万像素以内。':'请检查图片格式或文件是否损坏。'}`:'';
        this.toast(elements.length?`已导入 ${elements.length} 张图片，可逐张移动或一次撤销${detail}`:`没有可导入的图片${detail}`);
        return elements;
      }catch(error){if(error.message==='import-context-changed'){this.toast('导入期间画板已切换，本批图片未写入，请在目标画板重新导入。');return [];}throw error;}
      finally{if(!inserted)for(const item of prepared)if(!this.elements.some(el=>el.assetId===item.assetId))await this.store.deleteAsset(item.assetId).catch(()=>{});}
    }

    async insertImage(source,x,y,meta={}){
      const blob=source instanceof Blob?source:await this.store.dataUrlToBlob(source),dimensions=await this.decodeImageBlob(blob),assetId=await this.store.putAsset(blob,{name:source?.name||'',sourceUrl:meta.sourceUrl||''});return this.insertStoredImage(assetId,x,y,meta,dimensions);
    }

    themePaperColor(){return getComputedStyle(this.app).getPropertyValue('--paper').trim()||(this.theme==='dark'?'#181926':'#FDFDFB');}

    applyColorPalette(index,notify=false){
      const count=COLOR_PALETTES.length;if(!count)return;this.colorPaletteIndex=((Number(index)||0)%count+count)%count;
      const palette=COLOR_PALETTES[this.colorPaletteIndex],dots=$$('#color-grid .color-dot');
      dots.forEach((dot,i)=>{const color=palette.colors[i];if(!color)return;dot.dataset.color=color;dot.style.setProperty('--dot',color);dot.title=color;dot.classList.toggle('active',color.toUpperCase()===String(this.currentColor||'').toUpperCase());});
      const next=COLOR_PALETTES[(this.colorPaletteIndex+1)%count],button=$('#btn-next-palette');if(button){button.title=`下一组色卡：${next.name}`;button.setAttribute('aria-label',button.title);button.dataset.palette=palette.name;}
      const custom=$('#custom-color');if(custom)custom.value=this.currentColor;
      if(notify)this.toast(`色卡：${palette.name}`);
    }

    savePreferences(){return this.storageSet({[this.PREF_KEY]:{theme:this.theme,grid:this.gridType,mindStyle:this.currentMindStyle,snapToGrid:this.snapToGrid,aiProvider:this.aiProvider,aiDiagramType:this.aiDiagramType}});}

    toggleMindCollapse(){const node=this.getMindFocus();if(!node){this.toast('请先选择一个思维导图节点。');return;}node.collapsed=!node.collapsed;this.setSelection([node],false);this.commit();this.render();this.toast(node.collapsed?'分支已折叠。':'分支已展开。');}

    autoLayoutMind(){
      let root=this.getMindFocus();if(root)while(root.parentId){const parent=this.elements.find(node=>node.id===root.parentId&&node.type==='mindnode');if(!parent)break;root=parent;}else root=this.elements.find(node=>node.type==='mindnode'&&!node.parentId&&!node.mermaid);
      if(!root){this.toast('没有可整理的思维导图。');return;}const children=new Map();for(const node of this.elements.filter(el=>el.type==='mindnode'&&!el.mermaid)){if(!children.has(node.parentId||''))children.set(node.parentId||'',[]);children.get(node.parentId||'').push(node);}let cursor=0;const positions=new Map();
      const visit=(node,depth)=>{const list=children.get(node.id)||[];if(!list.length){positions.set(node.id,{x:depth*220,y:cursor});cursor+=(node.h||44)+24;return;}for(const child of list)visit(child,depth+1);const first=positions.get(list[0].id),last=positions.get(list.at(-1).id);positions.set(node.id,{x:depth*220,y:(first.y+last.y)/2});};visit(root,0);const anchor=positions.get(root.id),shiftY=root.y-anchor.y;for(const [id,p] of positions){const node=this.elements.find(el=>el.id===id);if(node){node.x=root.x+p.x;node.y=p.y+shiftY;}}this.commit();this.render();
    }

    openSearchDialog(){this.closePopovers();$('#search-dialog').hidden=false;const input=$('#search-input');input.value='';this.renderSearchResults('');setTimeout(()=>input.focus(),0);}
    closeSearchDialog(){$('#search-dialog').hidden=true;this.container.focus({preventScroll:true});}
    renderSearchResults(query){
      const root=$('#search-results'),needle=String(query||'').trim().toLowerCase();root.textContent='';const candidates=this.elements.filter(el=>['text','note','mindnode'].includes(el.type)&&(!needle||String(el.text||'').toLowerCase().includes(needle))).slice(0,100);
      if(!candidates.length){const empty=document.createElement('div');empty.className='utility-empty';empty.textContent=needle?'没有匹配内容。':'输入关键词，或浏览全部文字对象。';root.append(empty);return;}
      for(const el of candidates){const row=document.createElement('button');row.className='utility-row';const kind=document.createElement('span');kind.className='utility-row-kind';kind.textContent=el.type==='mindnode'?'节点':el.type==='note'?'便签':'文本';const text=document.createElement('span');text.className='utility-row-text';text.textContent=String(el.text||'').replace(/\s+/g,' ').slice(0,120)||'（空）';row.append(kind,text);row.addEventListener('click',()=>{this.focusElement(el);this.closeSearchDialog();});root.append(row);}
    }

    focusElement(el){let expanded=false,current=el;while(current?.parentId){const parent=this.elements.find(item=>item.id===current.parentId&&item.type==='mindnode');if(!parent)break;if(parent.collapsed){parent.collapsed=false;expanded=true;}current=parent;}const b=this.getElementBBox(el);if(!b)return;this.setSelection([el],false);this.offsetX=this.width/2-(b.x+b.w/2)*this.scale;this.offsetY=this.height/2-(b.y+b.h/2)*this.scale;if(expanded)this.commit();else this.scheduleSave();this.render();}

    async openVersionsDialog(){
      await this.saveFileNow();this.closePopovers();const root=$('#versions-list');root.textContent='';const versions=await this.store.listVersions(this.currentFileId);if(!versions.length){root.innerHTML='<div class="utility-empty">还没有可恢复的历史版本。</div>';}for(const version of versions){const row=document.createElement('button');row.className='utility-row';const kind=document.createElement('span');kind.className='utility-row-kind';kind.textContent='版本';const text=document.createElement('span');text.className='utility-row-text';text.textContent=new Date(version.createdAt).toLocaleString();row.append(kind,text);row.addEventListener('click',()=>this.restoreVersion(version));root.append(row);}$('#versions-dialog').hidden=false;
    }

    async restoreVersion(version){if(!version?.document||!confirm(`恢复到 ${new Date(version.createdAt).toLocaleString()}？`))return;await this.store.saveVersion(this.currentFileId,this.serializeDocument(),$('#file-name').value,true);const doc=globalThis.QuickdrawDocumentModel.normalizeDocument(version.document);this.elements=doc.elements;this.groups=doc.groups;this.aiTaskReceipts=new Map(Object.entries(doc.aiTaskReceipts||{}).map(([taskId,receipt])=>[taskId,{...receipt,taskId}]));this.scale=doc.camera?.scale||1;this.offsetX=doc.camera?.offsetX||0;this.offsetY=doc.camera?.offsetY||0;this.resetHistory();await this.saveFileNow({snapshot:false});$('#versions-dialog').hidden=true;await this.preloadImages();this.render();this.toast('历史版本已恢复。');}

    async getExportDirectory(){
      try{return await this.store.getHandle(this.EXPORT_DIRECTORY_KEY);}catch(error){console.warn('Quickdraw export directory read failed',error);return null;}
    }

    async syncExportDirectoryUI(handle){
      if(arguments.length===0)handle=await this.getExportDirectory();
      const label=$('#export-directory-label');if(!label)return;
      label.textContent=handle?.name||'浏览器默认';label.title=handle?.name||'使用浏览器默认下载位置';
    }

    async setDefaultExportDirectory(){
      if(typeof window.showDirectoryPicker!=='function'){this.toast('当前浏览器不支持选择文件夹，将继续使用浏览器默认下载位置。');this.closePopovers();return;}
      try{
        const handle=await window.showDirectoryPicker({id:'quickdraw-export-directory',mode:'readwrite',startIn:'downloads'});
        await this.store.putHandle(this.EXPORT_DIRECTORY_KEY,handle);await this.syncExportDirectoryUI(handle);this.closePopovers();this.toast(`默认导出路径：${handle.name}`);
      }catch(error){if(error?.name!=='AbortError'){console.error(error);this.toast('默认导出路径设置失败。');}}
    }

    imageExtension(blob){
      const type=String(blob?.type||'').toLowerCase();if(type.includes('jpeg'))return 'jpg';if(type.includes('webp'))return 'webp';if(type.includes('gif'))return 'gif';if(type.includes('bmp'))return 'bmp';if(type.includes('svg'))return 'svg';return 'png';
    }

    assetFilename(record,index,used){
      let name=record?.name||'';
      if(!name&&record?.sourceUrl){try{name=decodeURIComponent(new URL(record.sourceUrl).pathname.split('/').pop()||'');}catch{}}
      const extension=this.imageExtension(record?.blob),dot=name.lastIndexOf('.');let base=dot>0?name.slice(0,dot):name;
      base=QDCore.safeFilename(base||`image-${String(index+1).padStart(3,'0')}`,'image');
      if(record?.backgroundRemovedFrom&&!base.endsWith('-抠图'))base+='-抠图';
      else if(record?.watermarkRemovedFrom&&!base.endsWith('-去水印'))base+='-去水印';
      else if(record?.croppedFrom&&!base.endsWith('-裁剪'))base+='-裁剪';
      const ext=`.${extension}`;name=`${base}${ext}`;let candidate=name,count=2;
      while(used.has(candidate.toLowerCase()))candidate=`${base}-${count++}${ext}`;
      used.add(candidate.toLowerCase());return candidate;
    }

    async exportImageAssets(){
      try{
        const images=this.elements.filter(element=>element.type==='image'&&element.assetId);
        if(!images.length){this.toast('当前画布没有可下载的图片。');return;}
        this.toast('正在整理画布当前图片…');const records=[];
        for(const image of images){const record=await this.store.getAsset(image.assetId);if(record?.blob)records.push(record);}
        if(!records.length)throw new Error('missing-assets');
        const used=new Set(),entries=records.map((record,index)=>({name:this.assetFilename(record,index,used),blob:record.blob,modifiedAt:new Date(record.createdAt||Date.now())}));
        if(entries.length===1){await this.downloadBlob(entries[0].blob,entries[0].name);this.toast('已下载画布中的当前图片。');return;}
        const zip=await QDZip.createZip(entries);await this.downloadBlob(zip,`${this.exportBaseName()}-画布图片.zip`);this.toast(`已打包 ${entries.length} 张当前图片。`);
      }catch(error){console.error('Quickdraw image asset export failed',error);this.toast(error?.message==='zip-too-large'?'图片资源总量过大，无法一次打包。':'画布图片下载失败。');}
    }

    async exportProject(){
      try{await this.saveFileNow();const stored=await this.storageGet([this.INDEX_KEY,...this.fileIndex.files.map(file=>this.fileKey(file.id))]),documents={},assetIds=[];for(const file of this.fileIndex.files){const doc=stored[this.fileKey(file.id)]||this.blankDocument();documents[file.id]=doc;for(const el of doc.elements||[]){if(el.assetId)assetIds.push(el.assetId);if(el.sourceAssetId)assetIds.push(el.sourceAssetId);if(el.imageAssetId)assetIds.push(el.imageAssetId);}}const project={format:'quickdraw-project',version:1,exportedAt:new Date().toISOString(),fileIndex:this.fileIndex,documents,assets:await this.store.exportAssets(assetIds)};await this.downloadBlob(new Blob([JSON.stringify(project)],{type:'application/json'}),`${QDCore.safeFilename($('#file-name').value)}.quickdraw`);this.toast('Quickdraw 项目已导出。');}catch(error){console.error(error);this.toast('项目导出失败。');}
    }

    async importProject(file){
      try{
        if(file.size>150*1024*1024)throw new Error('project-too-large');await this.saveFileNow();const project=JSON.parse(await file.text());if(project?.format!=='quickdraw-project'||!project.fileIndex?.files||!project.documents||project.fileIndex.files.length>500)throw new Error('invalid-project');
        const assetMap=new Map();for(const asset of project.assets||[])assetMap.set(asset.id,await this.store.importAsset(asset));let firstId=null;
        await this.store.withLock('documents',async()=>{const stored=await this.storageGet([this.INDEX_KEY]);const index=stored[this.INDEX_KEY]||this.fileIndex,values={};
          for(const sourceFile of project.fileIndex.files){const source=project.documents[sourceFile.id];if(!source)continue;const oldDoc=globalThis.QuickdrawDocumentModel.normalizeDocument(source),fileId=`f${newId().slice(1)}`;firstId ||= fileId;const idMap=new Map(oldDoc.elements.map(el=>[el.id,newId()])),groupMap=new Map(oldDoc.groups.map(group=>[group.id,`g${newId()}`]));
            const elements=oldDoc.elements.map(el=>{const next=clone(el);next.id=idMap.get(el.id);if(idMap.has(el.parentId))next.parentId=idMap.get(el.parentId);if(idMap.has(el.fromId))next.fromId=idMap.get(el.fromId);if(idMap.has(el.toId))next.toId=idMap.get(el.toId);if(groupMap.has(el.groupId))next.groupId=groupMap.get(el.groupId);if(assetMap.has(el.assetId))next.assetId=assetMap.get(el.assetId);if(assetMap.has(el.sourceAssetId))next.sourceAssetId=assetMap.get(el.sourceAssetId);if(assetMap.has(el.imageAssetId))next.imageAssetId=assetMap.get(el.imageAssetId);if(idMap.has(el.sourceElementId))next.sourceElementId=idMap.get(el.sourceElementId);return next;});
            const groups=oldDoc.groups.map(group=>({...clone(group),id:groupMap.get(group.id),parentGroupId:groupMap.get(group.parentGroupId)||null}));index.files.push({id:fileId,name:`${sourceFile.name||'导入画板'}（导入）`,updatedAt:Date.now()});values[this.fileKey(fileId)]=globalThis.QuickdrawDocumentModel.encode({...oldDoc,revision:0,updatedBy:this.instanceId,elements,groups});
          }
          if(!firstId)throw new Error('empty-project');index.current=firstId;values[this.INDEX_KEY]=index;await this.storageSet(values);this.fileIndex=index;
        });this.currentFileId=null;await this.openFile(firstId,true,true);this.toast('项目已导入为新的画板。');
      }catch(error){console.error(error);this.toast(error?.message==='project-too-large'?'项目文件过大，无法安全导入。':'项目文件无效或已损坏。');}
    }

    // ---------- UI ----------
    setupUI() {
      for(const button of $$('button[title]:not([aria-label])'))button.setAttribute('aria-label',button.title);
      const toggle=(id)=>{const el=$(id);if(!el)return;const will=el.hidden;this.closePopovers();el.hidden=!will;if(!el.hidden&&id==='#menu-popover')this.positionMenuPopover();};
      $('#btn-clear-storage').addEventListener('click',()=>{this.closePopovers();this.requestClearStorage();});
      $('#btn-logo-help').addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('help.html')}));
      $('#files-btn').addEventListener('click',e=>{e.stopPropagation();this.renderFilesMenu();toggle('#files-menu');});
      $('#new-file-btn').addEventListener('click',()=>this.createFile());
      $('#btn-open-tab').addEventListener('click',()=>this.openCanvasTab());
      $('#btn-export-assets').addEventListener('click',()=>this.exportImageAssets());
      $('#file-name').addEventListener('input',()=>this.sizeFileName());
      $('#file-name').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')e.target.blur();if(e.key==='Escape'){const f=this.fileIndex.files.find(x=>x.id===this.currentFileId);e.target.value=f?.name||'Untitled';e.target.blur();}});
      $('#file-name').addEventListener('blur',async e=>{const f=this.fileIndex?.files?.find(x=>x.id===this.currentFileId);if(!f)return;const name=e.target.value.trim()||f.name;f.name=name;e.target.value=name;this.sizeFileName();await this.saveFileNow({snapshot:false}).catch(()=>{});});

      $$('.tool-btn[data-tool]').forEach(b=>b.addEventListener('click',e=>{
        e.stopPropagation();
        // Allow changing the radius of a selected rounded rectangle
        // without deselecting it just to open the shape menu.
        if(b.dataset.tool==='geo'&&this.currentTool==='select'&&this.getSelectedElements().some(el=>el.type==='roundrect')){
          this.updateCornerSizeUI();
          toggle('#shape-popover');
          return;
        }
        this.setTool(b.dataset.tool);
        if(b.dataset.tool==='geo'){this.updateCornerSizeUI();toggle('#shape-popover');}
        else this.closePopovers();
      }));
      $('#btn-mermaid').addEventListener('click',e=>{e.stopPropagation();this.openMermaidDialog();});
      $('#btn-ai-mindmap').addEventListener('click',e=>{e.stopPropagation();this.openAIMindmapDialog();});
      $('#btn-ai-edit')?.addEventListener('click',e=>{e.stopPropagation();this.openAIImageDialog();});
      $('#btn-ai-visual-edit')?.addEventListener('click',e=>{e.stopPropagation();this.openVisualImageEditor();});
      $('#qd-visual-close')?.addEventListener('click',()=>this.closeVisualImageEditor());
      $('#qd-visual-dialog')?.addEventListener('pointerdown',e=>{if(e.target===$('#qd-visual-dialog'))this.closeVisualImageEditor();});
      window.addEventListener('message',event=>this.receiveVisualEditorMessage(event));
      $('#mermaid-cancel').addEventListener('click',()=>this.closeMermaidDialog());
      $('#mermaid-generate').addEventListener('click',()=>this.generateMermaidFromInput());
      $('#mermaid-dialog').addEventListener('pointerdown',e=>{if(e.target===$('#mermaid-dialog'))this.closeMermaidDialog();});
      $('#mermaid-input').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();this.closeMermaidDialog();}else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();this.generateMermaidFromInput();}});
      $('#btn-menu').addEventListener('click',e=>{e.stopPropagation();toggle('#menu-popover');});
      $('#btn-layers-toggle')?.addEventListener('click',()=>this.toggleLayersPanel());
      $('#btn-layers-panel')?.addEventListener('click',()=>this.toggleLayersPanel());
      $('#btn-layers-close')?.addEventListener('click',()=>this.toggleLayersPanel(false));
      $('#btn-ai-compare')?.addEventListener('click',()=>this.openAICompare());
      $('#ai-compare-close')?.addEventListener('click',()=>this.closeAICompare());
      $('#ai-compare-done')?.addEventListener('click',()=>this.closeAICompare());
      $('#ai-compare-replace')?.addEventListener('click',()=>this.replaceAICompareSource());
      $('#ai-compare-slider')?.addEventListener('input',e=>this.updateAICompareSlider(e.target.value));
      $('#btn-help').addEventListener('click',()=>{this.closePopovers();chrome.tabs.create({url:chrome.runtime.getURL('help.html')});});
      $('#btn-check-update').addEventListener('click',async()=>{
        const button=$('#btn-check-update'),status=$('#update-status');
        if(this.availableUpdate){
          await chrome.tabs.create({url:this.availableUpdate.downloadUrl||this.availableUpdate.releaseUrl});
          this.toast('下载后解压覆盖原扩展目录，再在扩展管理页重新加载。更新前可导出项目备份。');return;
        }
        button.disabled=true;status.textContent='检查中…';
        try{
          const allowed=await chrome.permissions.request({origins:['https://api.github.com/*']});
          if(!allowed){status.textContent='未授予权限';return;}
          const result=await globalThis.QuickdrawUpdates.check(chrome.runtime.getManifest().version);
          if(result.available){this.availableUpdate=result;status.textContent=`下载 v${result.version} ↗`;button.title='点击下载新版，解压覆盖原目录后重新加载扩展';}
          else status.textContent='已是最新版本';
        }catch(error){status.textContent='检查失败，可重试';this.toast(error?.message||'无法连接 GitHub，请稍后重试。');}
        finally{button.disabled=false;}
      });
      $('#btn-project-github').addEventListener('click',()=>{this.closePopovers();chrome.tabs.create({url:'https://github.com/baize7815/quickdraw-sidepanel'});});
      $('#btn-opacity')?.addEventListener('click',e=>{e.stopPropagation();this.syncOpacityUI();toggle('#opacity-popover');});
      $$('.popover').forEach(p=>p.addEventListener('click',e=>e.stopPropagation()));
      document.addEventListener('pointerdown',e=>{if(!e.target.closest('.popover,.tool-btn,#files-btn'))this.closePopovers();});

      $$('.shape-option').forEach(b=>b.addEventListener('click',()=>{
        this.currentShape=b.dataset.shape;
        this.currentShapePreset=null;
        $$('.shape-option').forEach(x=>x.classList.toggle('active',x===b));
        this.setTool('geo');this.closePopovers();
      }));
      $$('#shape-popover [data-corner-size]').forEach(b=>b.addEventListener('click',()=>this.setCornerSize(b.dataset.cornerSize)));
      $$('#shape-popover [data-shape-preset]').forEach(b=>b.addEventListener('click',()=>{
        const preset=SHAPE_PRESETS[b.dataset.shapePreset];
        if(!preset)return;
        this.currentShapePreset=b.dataset.shapePreset;
        this.currentShape=preset.type;
        $$('.shape-option').forEach(item=>item.classList.toggle('active',item.dataset.shape===this.currentShape));
        this.setTool('geo');this.closePopovers();
      }));
      $$('.color-dot').forEach(b=>b.addEventListener('click',e=>{
        const selected=this.getSelectedElements(),hasMindNode=selected.some(el=>el.type==='mindnode'),hasNote=selected.some(el=>el.type==='note');
        if(e.shiftKey&&hasMindNode)this.setMindTextColor(b.dataset.color);
        else if((e.ctrlKey||e.metaKey)&&hasMindNode)this.setMindFillColor(b.dataset.color);
        else if((e.ctrlKey||e.metaKey)&&hasNote)this.setNoteBackgroundColor(b.dataset.color);
        else if(e.ctrlKey||e.metaKey)this.setStrokeColor(b.dataset.color);
        else this.setStyle('color',b.dataset.color,b,'.color-dot');
      }));
      $('#btn-next-palette')?.addEventListener('click',e=>{e.stopPropagation();this.applyColorPalette(this.colorPaletteIndex+1,true);});
      this.applyColorPalette(this.colorPaletteIndex,false);
      $$('.mind-text-color-dot').forEach(b=>b.addEventListener('click',()=>this.setMindTextColor(b.dataset.color)));
      $$('#mind-style-control button').forEach(b=>b.addEventListener('click',()=>this.setMindStyle(b.dataset.mindStyle)));
      const customColor=$('#custom-color');
      const captureCustomColorMode=e=>{this.customColorMode=e.shiftKey?'text':((e.ctrlKey||e.metaKey)?'modified':'color');};
      customColor.addEventListener('pointerdown',captureCustomColorMode);
      customColor.addEventListener('dblclick',captureCustomColorMode);
      customColor.addEventListener('input',e=>{
        const selected=this.getSelectedElements(),hasMindNode=selected.some(el=>el.type==='mindnode'),hasNote=selected.some(el=>el.type==='note');
        if(this.customColorMode==='text'&&hasMindNode)this.setMindTextColor(e.target.value);
        else if(this.customColorMode==='modified'&&hasMindNode)this.setMindFillColor(e.target.value);
        else if(this.customColorMode==='modified'&&hasNote)this.setNoteBackgroundColor(e.target.value);
        else if(this.customColorMode==='modified')this.setStrokeColor(e.target.value);
        else this.setStyle('color',e.target.value,null,'.color-dot');
      });
      customColor.addEventListener('change',()=>{this.customColorMode='color';});
      const applySizeValue=(val,commit)=>{const level=clamp(Number(val),1,20);if(!Number.isFinite(level))return;this.currentSize=level;let changed=false;for(const el of this.getSelectedElements()){if(el.type==='mindnode')continue;el.size=level;changed=true;}this.syncSizeLevelUI(level);if(commit&&changed)this.commit();this.render();};
$('#size-slider')?.addEventListener('input',e=>applySizeValue(e.target.value,false));
$('#size-slider')?.addEventListener('change',e=>applySizeValue(e.target.value,true));
$('#size-number')?.addEventListener('input',e=>applySizeValue(e.target.value,false));
$('#size-number')?.addEventListener('change',e=>applySizeValue(e.target.value,true));
      $$('.dash-option').forEach(b=>b.addEventListener('click',()=>this.setStyle('dash',b.dataset.dash,b,'.dash-option')));
      $$('.fill-option').forEach(b=>b.addEventListener('click',()=>this.setStyle('fill',b.dataset.fill,b,'.fill-option')));
      $$('.stroke-option').forEach(b=>b.addEventListener('click',()=>this.setStyle('stroke',b.dataset.stroke,b,'.stroke-option')));
      const opacityTypes=new Set(['image','path','draw','highlight','line','arrow','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']);
      const applyOpacity=(value,commit)=>{const percent=clamp(Number(value),0,100);if(!Number.isFinite(percent))return;this.currentOpacity=percent/100;let changed=false;for(const el of this.getSelectedElements())if(opacityTypes.has(el.type)){this.setElementOpacityValue(el,this.currentOpacity);changed=true;}this.syncOpacityUI();if(commit&&changed)this.commit();this.render();};
      $('#opacity-slider')?.addEventListener('input',e=>applyOpacity(e.target.value,false));$('#opacity-slider')?.addEventListener('change',e=>applyOpacity(e.target.value,true));
      $('#opacity-number')?.addEventListener('input',e=>applyOpacity(e.target.value,false));$('#opacity-number')?.addEventListener('change',e=>applyOpacity(e.target.value,true));

      $('#btn-undo').addEventListener('click',()=>this.undo());$('#btn-redo').addEventListener('click',()=>this.redo());$('#btn-duplicate').addEventListener('click',()=>this.duplicateSelected());$('#btn-clear-action').addEventListener('click',()=>this.requestClearBoard());
      $('#btn-remove-bg').addEventListener('click',()=>this.removeSelectedImageBackground());
      $('#btn-remove-watermark').addEventListener('click',()=>this.startWatermarkRemoval());
      $('#btn-crop').addEventListener('click',e=>{if(e.detail<2)this.beginRatioCrop(0);});
      $('#btn-crop').addEventListener('dblclick',e=>{e.preventDefault();this.cancelImageCrop();this.toggleEditingPopover('crop-popover');});
      $$('#text-size-control [data-text-size]').forEach(b=>{b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>this.sizeControlMode==='arrow'?this.setArrowHeadSize(b.textContent.trim()):this.setTextSize(Number(b.dataset.textSize)));});
      $('#text-font-number')?.addEventListener('change',e=>this.setTextSize(e.target.value));
      $$('#text-size-control [data-note-align]').forEach(b=>{b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>this.setNoteAlignment('horizontal',b.dataset.noteAlign));});
      $$('#text-size-control [data-note-valign]').forEach(b=>{b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>this.setNoteAlignment('vertical',b.dataset.noteValign));});      $('#btn-wheel-zoom-lock')?.addEventListener('click',e=>{this.wheelZoomLocked=!this.wheelZoomLocked;e.currentTarget.setAttribute('aria-pressed',String(this.wheelZoomLocked));e.currentTarget.title=this.wheelZoomLocked?'已锁定鼠标滚轮缩放':'锁定鼠标滚轮缩放';});
      $('#btn-zoom-in').addEventListener('click',()=>this.zoom(1.15));$('#btn-zoom-out').addEventListener('click',()=>this.zoom(.87));$('#btn-zoom-reset').addEventListener('click',()=>this.resetZoom());
      $('#btn-fit').addEventListener('click',()=>{this.fitSelection();this.closePopovers();});
      $('#btn-clear').addEventListener('click',()=>this.requestClearBoard());
      $('#clear-cancel').addEventListener('click',()=>this.closeClearDialog());
      $('#clear-confirm').addEventListener('click',()=>this.confirmClearBoard());
      $('#clear-dialog').addEventListener('pointerdown',e=>{if(e.target===$('#clear-dialog'))this.closeClearDialog();});
      $('#storage-cancel').addEventListener('click',()=>this.closeStorageDialog());
      $('#storage-confirm').addEventListener('click',()=>this.confirmClearStorage());
      $('#storage-dialog').addEventListener('pointerdown',e=>{if(e.target===$('#storage-dialog'))this.closeStorageDialog();});
      $('#btn-export-sel-jpg').addEventListener('click',()=>{this.exportSelection('jpg');this.closePopovers();});
      $('#btn-export-sel-png').addEventListener('click',()=>{this.exportSelection('png');this.closePopovers();});
      $('#btn-export-sel-svg').addEventListener('click',()=>{this.exportSelection('svg');this.closePopovers();});
      $('#btn-export-sel-pptx')?.addEventListener('click',()=>{this.exportSelection('pptx');this.closePopovers();});
      $('#btn-export-pptx')?.addEventListener('click',()=>{this.exportPPTX();this.closePopovers();});
      $('#btn-export-directory').addEventListener('click',()=>this.setDefaultExportDirectory());
      $('#btn-export-project').addEventListener('click',()=>{this.exportProject();this.closePopovers();});
      $('#btn-import-project').addEventListener('click',()=>{$('#project-input').click();this.closePopovers();});
      $('#project-input').addEventListener('change',e=>{const file=e.target.files?.[0];if(file)this.importProject(file);e.target.value='';});
      $('#btn-versions').addEventListener('click',()=>this.openVersionsDialog().catch(()=>this.toast('版本历史读取失败。')));
      $('#versions-close').addEventListener('click',()=>{$('#versions-dialog').hidden=true;});
      $('#versions-dialog').addEventListener('pointerdown',e=>{if(e.target===$('#versions-dialog')){$('#versions-dialog').hidden=true;this.container.focus({preventScroll:true});}});
      $('#btn-search').addEventListener('click',()=>this.openSearchDialog());
      $('#search-close').addEventListener('click',()=>this.closeSearchDialog());
      $('#search-dialog').addEventListener('pointerdown',e=>{if(e.target===$('#search-dialog'))this.closeSearchDialog();});
      $('#search-input').addEventListener('input',e=>this.renderSearchResults(e.target.value));
      $('#search-input').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();this.closeSearchDialog();}});
      $('#btn-edit-mermaid').addEventListener('click',()=>this.openMermaidDialog(true));
      $('#btn-copy-mermaid').addEventListener('click',()=>this.copyMermaid());
      $$('#grid-control button').forEach(b=>b.addEventListener('click',()=>{this.gridType=b.dataset.grid;this.syncGridUI();this.savePreferences();this.render();}));
      $$('#theme-control button').forEach(b=>b.addEventListener('click',()=>{this.theme=b.dataset.theme;this.applyTheme();this.savePreferences();this.render();}));
      $$('#snap-control button').forEach(b=>b.addEventListener('click',()=>{this.snapToGrid=b.dataset.enabled==='true';this.syncPreferenceUI();this.savePreferences();}));
      this.updateMindStyleUI();
      this.syncPreferenceUI();
      for(const dialog of $$('.confirm-backdrop,.mermaid-backdrop,.ai-backdrop'))dialog.addEventListener('keydown',e=>this.trapDialogFocus(dialog,e));
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&this.dirty)this.saveFileNow().catch(()=>{});});
      window.addEventListener('pagehide',()=>{if(this.dirty)this.saveFileNow().catch(()=>{});});
      window.addEventListener('beforeunload',()=>this.saveFileNow());
    }

    positionMenuPopover(){
      const menu=$('#menu-popover'),button=$('#btn-menu');if(!menu||menu.hidden||!button)return;
      const margin=8,rect=button.getBoundingClientRect(),rail=$('#style-popover')?.getBoundingClientRect();
      const usableRight=rail?Math.max(margin+160,rail.left-margin):window.innerWidth-margin;
      const availableWidth=Math.max(100,Math.min(window.innerWidth-margin*2,usableRight-margin));
      const width=Math.min(310,availableWidth),above=rect.top-margin-8;
      menu.style.width=width+'px';menu.style.maxWidth=(window.innerWidth-margin*2)+'px';
      menu.style.maxHeight=Math.max(80,above)+'px';
      menu.style.left=Math.max(margin,Math.min(rect.right-width,usableRight-width))+'px';
      menu.style.right='auto';menu.style.bottom='auto';
      menu.style.top=Math.max(margin,rect.top-Math.min(menu.scrollHeight,Math.max(80,above))-8)+'px';
    }

    setupAIUI(){
      const dialog=$('#ai-mindmap-dialog');if(!dialog)return;
      $('#ai-mindmap-cancel').addEventListener('click',()=>this.closeAIMindmapDialog());
      $('#ai-task-cancel')?.addEventListener('click',()=>this.cancelAITask());
      $('#ai-mindmap-submit').addEventListener('click',()=>this.submitAIMindmap());
      $('#ai-open-provider').addEventListener('click',()=>this.openProviderTab());
      $('#ai-task-provider')?.addEventListener('change',event=>{this.setAIProvider(event.target.value);this.syncAIModeUI();});
      $('#ai-diagram-preset')?.addEventListener('change',event=>this.setAIDiagramType(event.target.value));
      $('#ai-image-preset')?.addEventListener('change',event=>this.applyAIImagePreset(event.target.value));
      $('#ai-mindmap-input').addEventListener('input',()=>this.syncAIImagePresetSelection());
      $('#ai-mindmap-input').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();this.closeAIMindmapDialog();}else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();this.submitAIMindmap();}});
      dialog.addEventListener('pointerdown',event=>{if(event.target===dialog)this.closeAIMindmapDialog();});
      $('#ai-task-flyout-details')?.addEventListener('click',()=>this.openAIProgressDetails());
      $('#ai-task-flyout-reedit')?.addEventListener('click',()=>this.reeditAIProgressTask());
      $('#ai-task-flyout-cancel')?.addEventListener('click',()=>this.cancelAITask(this.aiProgressTask?.taskId).catch(error=>this.showAITaskError(error)));
      $('#ai-task-flyout-dismiss')?.addEventListener('click',()=>this.dismissAIProgressTask(this.aiProgressTask?.taskId));
      if(globalThis.chrome?.runtime?.onMessage)chrome.runtime.onMessage.addListener((message,sender)=>{
        if(sender?.id!==chrome.runtime.id||sender?.tab)return;
        if(message?.type==='qd-ai-task-updated'&&message.task){this.onAITaskUpdated(message.task);}
      });
      if(globalThis.chrome?.storage?.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.quickdraw_ai_tasks_v1)this.refreshAITasks();});
      window.addEventListener('resize',()=>{if(!$('#menu-popover')?.hidden)this.positionMenuPopover();});
      this.setupAIImagePresets();
      this.syncAIProviderUI();
    }

    setupAIImagePresets(){
      const select=$('#ai-image-preset');if(!select)return;
      const presets=Array.isArray(globalThis.QuickdrawAIImagePresets)?globalThis.QuickdrawAIImagePresets:[];
      select.textContent='';
      const blank=document.createElement('option');blank.value='';blank.textContent='选择预设';select.append(blank);
      for(const preset of presets){
        if(!preset?.id||!preset?.title)continue;
        const option=document.createElement('option');option.value=String(preset.id);option.textContent=String(preset.title);select.append(option);
      }
    }

    getAIImagePreset(id){
      return (Array.isArray(globalThis.QuickdrawAIImagePresets)?globalThis.QuickdrawAIImagePresets:[]).find(preset=>String(preset?.id)===String(id));
    }

    resetAIImagePresetUI(){
      const select=$('#ai-image-preset');if(select)select.value='';
    }

    syncAIImagePresetSelection(){
      if(this.aiDialogMode!=='image-edit')return;
      const select=$('#ai-image-preset'),input=$('#ai-mindmap-input');if(!select||!input)return;
      const preset=(Array.isArray(globalThis.QuickdrawAIImagePresets)?globalThis.QuickdrawAIImagePresets:[]).find(item=>String(item?.prompt||'')===String(input.value||''));
      select.value=preset?.id?String(preset.id):'';
    }

    applyAIImagePreset(id){
      const select=$('#ai-image-preset');if(!select||select.disabled||this.aiSubmitBusy||this.aiDialogMode!=='image-edit')return;
      const preset=this.getAIImagePreset(id),input=$('#ai-mindmap-input');
      if(!preset){this.resetAIImagePresetUI();return;}
      if(input){input.value=String(preset.prompt||'');this.focusTextInput(input);}
      select.value=String(preset.id);
    }

    setAIProvider(value){
      const selected=globalThis.QuickdrawAI?.provider(value);
      if(!selected?.enabled){this.aiProvider='gpt';this.toast('当前平台未接入，请选择 GPT、豆包、Grok 或 Gemini。');}
      else this.aiProvider=selected.id;
      this.syncAIProviderUI();
      this.syncAIModeUI?.();
      this.savePreferences();
    }

    setAIDiagramType(value){
      this.aiDiagramType=globalThis.QuickdrawAI?.normalizeDiagramType?.(value)||'flowchart';
      const select=$('#ai-diagram-preset');if(select)select.value=this.aiDiagramType;
      this.syncAIModeUI?.();
      this.savePreferences();
    }

    syncAIProviderUI(){
      const taskSelect=$('#ai-task-provider');
      if(taskSelect)taskSelect.value=this.aiProvider||'gpt';
    }

    syncAIModeUI(){
      const image=this.aiDialogMode==='image-edit';
      const detailTask=!this.aiImageSelection&&this.aiCurrentTaskId?(this.aiTasks||[]).find(task=>task.taskId===this.aiCurrentTaskId)||(this.aiProgressTask?.taskId===this.aiCurrentTaskId?this.aiProgressTask:null):null;
      const hasInputImages=image&&!!(this.aiImageSelection?.units?.length||detailTask?.inputAssets?.length||detailTask?.inputAssetIds?.length||detailTask?.inputAssetId);
      const title=$('#ai-mindmap-dialog-title'),input=$('#ai-mindmap-input'),submit=$('#ai-mindmap-submit'),hint=$('.ai-dialog-hint'),presetField=$('#ai-image-preset-field'),preset=$('#ai-image-preset'),diagramField=$('#ai-diagram-preset-field'),diagramPreset=$('#ai-diagram-preset');
      const provider=globalThis.QuickdrawAI?.provider(this.aiProvider||'gpt'),label=provider?.label||'GPT';
      const diagramNames={flowchart:'Flowchart 流程图',sequence:'Sequence Diagram 时序图',state:'State Diagram 状态图',gantt:'Gantt 甘特图',class:'Class Diagram 类图'};
      if(title)title.textContent=image?`AI 图片编辑（${label}）`:`AI Mermaid（${label}）`;
      if(input)input.placeholder=image?(hasInputImages?'例如：把背景改成浅蓝色，并保留主体轮廓（可不填）':'例如：一只戴宇航员头盔的猫，电影质感'):`描述你要生成的${diagramNames[this.aiDiagramType]||'Mermaid 图表'}，例如：外卖系统的登录与下单流程`;
      if(presetField)presetField.hidden=!image;
      if(diagramField)diagramField.hidden=image;
      if(diagramPreset&&!image)diagramPreset.value=this.aiDiagramType||'flowchart';
      if(preset&&!image)preset.value='';
      const open=$('#ai-open-provider');if(open)open.textContent=`打开${label}`;
      if(submit)submit.textContent=image?(hasInputImages?`使用${label}生成图片`:`使用${label}文生图`):`发送到${label}`;
      const pageHint=this.aiProvider==='doubao'?`${label}任务会自动打开并切到专用标签页，请保持该页可见直到完成。`:`${label} 会在同一浏览器配置的专用标签页中处理。`;
      if(hint)hint.textContent=image?(hasInputImages?`${pageHint}图片编辑需求可不填。首次图片任务会申请已知必要权限，遇到新的结果图片网站时才会另行请求。`:`${pageHint}当前未选择图片，将按文字生成图片；请输入生成描述。首次图片任务会申请已知必要权限，遇到新的结果图片网站时才会另行请求。`):`${pageHint}将按“${diagramNames[this.aiDiagramType]||'Flowchart 流程图'}”预设发送 Mermaid 生成要求；确认对话发送成功后任务即结束，不再读取或导入回复，标签页保持打开。`;
    }

    aiTaskStatusLabel(status,task=null){
      const label=globalThis.QuickdrawAI?.provider(task?.provider||this.aiProvider)?.label||'AI';
      const stageLabels={queued:'排队中','page-loading':`打开${label}`,hydrating:`等待${label}页面`,uploading:'上传图片',sending:'发送中',generating:'生成中',returning:'接收回复'};
      if(status==='paused'&&task?.pauseReason==='raw-image-unavailable')return `等待读取${label}无水印原图`;
      if(status==='paused'&&task?.pauseReason==='conversation-conflict')return '已暂停（需确认会话）';
      if(task?.status!=='paused'&&task?.stage&&globalThis.QuickdrawAI?.isActiveTask(task)&&stageLabels[task.stage])return stageLabels[task.stage];
      return ({queued:'排队中',connecting:`连接${label}`,sending:'发送中',waiting:`等待${label}回复`,validating:'校验中',ready:'待导入',pending:'待导入','image-ready':'图片待插入','pending-image':'等待图片权限',importing:'导入中',paused:'已暂停（需登录/验证）',sent:'已发送',imported:'已导入',failed:'失败','needs-attention':'需要处理',cancelled:'已取消'}[status]||'未知状态');
    }

    async refreshAITasks(){
      if(!this.aiTaskStore)return;
      this.aiTasks=await this.aiTaskStore.list().catch(()=>[]);
      this.aiTasks=this.aiTasks.filter(item=>!this.aiDismissedTaskIds.has(item.taskId));
      const current=(this.aiCurrentTaskId&&!this.aiDismissedTaskIds.has(this.aiCurrentTaskId)&&this.aiTasks.find(item=>item.taskId===this.aiCurrentTaskId))||this.aiTasks.find(item=>!this.aiDismissedTaskIds.has(item.taskId)&&globalThis.QuickdrawAI?.isActiveTask(item));
      if(current)this.aiProgressTask=current;
      else if(this.aiProgressTask&&!this.aiTasks.some(item=>item.taskId===this.aiProgressTask.taskId)&&this.aiDismissedTaskIds.has(this.aiProgressTask.taskId))this.aiProgressTask=null;
      this.renderAITaskList();
      this.syncAITaskControls();
      this.renderAIProgress();
    }

    onAITaskUpdated(task){
      if(!task?.taskId)return;
      if(this.aiDismissedTaskIds.has(task.taskId)){
        if(this.aiCurrentTaskId===task.taskId)this.aiCurrentTaskId=null;
        if(this.aiProgressTask?.taskId===task.taskId)this.aiProgressTask=null;
        this.syncAITaskControls();this.renderAIProgress();return;
      }
      if(task.taskId===this.aiCurrentTaskId||task.taskId===this.aiProgressTask?.taskId||globalThis.QuickdrawAI?.isActiveTask(task))this.aiProgressTask=task;
      const index=this.aiTasks.findIndex(item=>item.taskId===task.taskId);
      const finished=['sent','imported','failed','needs-attention','cancelled'].includes(task.status);
      if(finished){if(index>=0)this.aiTasks.splice(index,1);}
      else if(index>=0)this.aiTasks[index]=task;else this.aiTasks.unshift(task);
      this.aiTasks.sort((a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0));
      this.renderAITaskList();
      if((task.status==='ready'||task.status==='image-ready')&&globalThis.QuickdrawAI?.canAutoImport(task,{instanceId:this.instanceId,boardId:this.currentFileId,boardEpoch:this.aiBoardEpoch,loading:this.boardLoading}))this.importAITask(task,false).catch(error=>this.showAITaskError(error));
      if(['failed','needs-attention','paused'].includes(task.status)&&this.aiCurrentTaskId===task.taskId)this.showAITaskError(task.error||`${globalThis.QuickdrawAI?.provider(task.provider||this.aiProvider)?.label||'AI'} 任务需要处理。`);
      if(this.aiCurrentTaskId===task.taskId){const status=$('#ai-task-status');if(status)status.textContent=this.aiTaskStatusLabel(task.status,task);}
      this.syncAITaskControls();
      if(['sent','imported','cancelled'].includes(task.status))this.aiProgressTask=null;
      this.renderAIProgress();
    }

    renderAITaskList(){
      const root=$('#ai-task-list');if(!root)return;
      root.textContent='';
      const tasks=(this.aiTasks||[]).filter(task=>globalThis.QuickdrawAI?.isActiveTask(task)||['ready','pending','image-ready','pending-image','importing'].includes(task.status));
      for(const task of tasks){
        const row=document.createElement('div');row.className='ai-task-row';
        const receipt=this.aiTaskReceipts.get(task.taskId);
        const taskLabel=task.visualEdit===true?'AI 局部编辑 · 原图＋定位标注图'+(task.inputAssets?.length>2?`＋${task.inputAssets.length-2} 张参考图`:''):task.prompt||(task.kind==='image-edit'?'AI 图片编辑 / 生图':'AI 任务');
        const text=document.createElement('span');text.className='ai-task-row-text';text.textContent=taskLabel;text.title=task.error?`${taskLabel}\n${task.error}`:taskLabel;
        const status=document.createElement('span');status.className='ai-task-row-status';status.textContent=receipt&&task.status!=='imported'?'已写入待确认':this.aiTaskStatusLabel(task.status,task);
        row.append(text,status);
        if(globalThis.QuickdrawAI?.isActiveTask(task)){const button=document.createElement('button');button.type='button';button.textContent='取消任务';button.addEventListener('click',()=>this.cancelAITask(task.taskId).catch(error=>this.showAITaskError(error)));row.append(button);}
        if(task.status==='paused'){
          const open=document.createElement('button');open.type='button';open.textContent=`打开 ${globalThis.QuickdrawAI?.provider(task.provider||this.aiProvider)?.label||'AI'}`;open.addEventListener('click',()=>this.openProviderTab(task).catch(error=>this.showAITaskError(error)));row.append(open);
          const resume=document.createElement('button');resume.type='button';resume.textContent='继续任务';resume.addEventListener('click',()=>this.resumeAITask(task.taskId).catch(error=>this.showAITaskError(error)));row.append(resume);
        }
        if(['ready','pending','image-ready'].includes(task.status)&&!receipt){const button=document.createElement('button');button.type='button';button.textContent=task.kind==='image-edit'?'插入图片':'导入当前画板';button.addEventListener('click',()=>this.importAITask(task,true).catch(error=>this.showAITaskError(error)));row.append(button);}
        if(task.status==='pending-image'){const button=document.createElement('button');button.type='button';button.textContent='授予图片权限并重试';button.addEventListener('click',()=>this.retryAIImage(task).catch(error=>this.showAITaskError(error)));row.append(button);}
        if(receipt&&task.status!=='imported'){const button=document.createElement('button');button.type='button';button.textContent='确认已写入';button.addEventListener('click',()=>this.ackAIReceipt(task));row.append(button);}
        root.append(row);
      }
    }

    openAIMindmapDialog(showPending=false){
      this.closePopovers();
      const dialog=$('#ai-mindmap-dialog');if(!dialog)return;
      this.aiCurrentTaskId=null;
      this.aiDialogMode='mindmap';this.aiImageSelection=null;dialog.hidden=false;this.syncAIProviderUI();this.syncAIModeUI();this.refreshAITasks();
      const input=$('#ai-mindmap-input');if(input){input.hidden=false;if(!showPending)input.value='';}
      const submit=$('#ai-mindmap-submit');if(submit)submit.hidden=false;
      this.hideAITaskError();
      const status=$('#ai-task-status');if(status)status.textContent=showPending?'待导入结果':'准备就绪';this.syncAITaskControls();
      if(showPending)$('#ai-task-list')?.scrollTo?.({top:0});else this.focusTextInput(input);
    }

    getAIImageInputUnits(requested=null){
      const selected=(requested||this.getSelectedElements()||[]).filter(el=>el&&this.elements.includes(el)&&this.isElementVisible(el));
      if(!selected.length)return [];
      const selectedIds=new Set(selected.map(el=>el.id)),used=new Set(),units=[];
      const descendants=(root,out)=>{
        for(const child of this.elements){
          if(child.type!=='mindnode'||child.parentId!==root.id||!this.isElementVisible(child)||out.some(item=>item.id===child.id))continue;
          out.push(child);descendants(child,out);
        }
      };
      const addUnit=(seed,items)=>{
        const visibleItems=(items||[]).filter(el=>el&&this.elements.includes(el)&&this.isElementVisible(el));
        if(!visibleItems.length)return;
        const exported=this.exportElementsFor(visibleItems),ids=visibleItems.map(el=>el.id),bounds=this.getElementsBBox(exported),firstIndex=Math.min(...visibleItems.map(el=>this.elements.indexOf(el)).filter(index=>index>=0));
        units.push({items:exported,ids,bounds,firstIndex:Number.isFinite(firstIndex)?firstIndex:999999,seedId:String(seed?.id||ids[0]||''),order:units.length});
      };
      for(const el of selected){
        if(used.has(el.id))continue;
        if(el.groupId){
          const members=this.elements.filter(item=>item.groupId===el.groupId&&this.isElementVisible(item));
          members.forEach(item=>used.add(item.id));
          addUnit(el,members);
          continue;
        }
        if(el.type==='mindnode'){
          let parent=el;
          while(parent.parentId){const next=this.elements.find(item=>item.type==='mindnode'&&item.id===parent.parentId);if(!next||!selectedIds.has(next.id))break;parent=next;}
          if(parent!==el&&used.has(parent.id)){used.add(el.id);continue;}
          const members=[parent];descendants(parent,members);members.forEach(item=>used.add(item.id));addUnit(parent,members);
          continue;
        }
        used.add(el.id);addUnit(el,[el]);
      }
      units.sort((a,b)=>Number(a.bounds?.x||0)-Number(b.bounds?.x||0)||Number(a.bounds?.y||0)-Number(b.bounds?.y||0)||a.firstIndex-b.firstIndex||a.seedId.localeCompare(b.seedId));
      units.forEach((unit,index)=>{unit.order=index;});
      return units;
    }

    closeAICompare(){
      this.compareEpoch=(this.compareEpoch||0)+1;
      const modal=$('#ai-compare-dialog');if(modal)modal.hidden=true;
      for(const id of ['#ai-compare-before','#ai-compare-after']){const image=$(id);if(image)image.removeAttribute('src');}
      this.compareContext=null;
    }

    updateAICompareSlider(value){
      const amount=clamp(Number(value)||0,0,100);
      $('#ai-compare-value').textContent=`${amount}%`;
      $('#ai-compare-after').style.clipPath=`inset(0 0 0 ${amount}%)`;
      $('#ai-compare-divider').style.left=`${amount}%`;
    }

    async openAICompare(){
      const selected=this.getSelectedElements();
      if(selected.length!==1||selected[0].type!=='image'||!selected[0].sourceAssetId)return;
      const result=selected[0],source=this.elements.find(el=>el!==result&&el.type==='image'&&((result.sourceElementId&&el.id===result.sourceElementId)||el.assetId===result.sourceAssetId));
      const epoch=this.compareEpoch=(this.compareEpoch||0)+1;
      try{
        const [before,after]=await Promise.all([this.store.getAssetUrl(result.sourceAssetId),this.store.getAssetUrl(result.assetId)]);
        if(!before||!after)throw new Error('原图或生成图资源已丢失。');
        if(epoch!==this.compareEpoch||!this.elements.includes(result))return;
        const sourceBox=source?this.getElementBBox(source):null;
        this.compareContext={boardId:this.currentFileId,elementId:result.id,assetId:result.assetId,sourceAssetId:result.sourceAssetId,sourceElementId:source?.id||null,sourceOriginalAssetId:source?.assetId||null};
        $('#ai-compare-before').src=before;$('#ai-compare-after').src=after;
        $('#ai-compare-slider').value='50';this.updateAICompareSlider(50);
        const compatible=!!sourceBox&&sourceBox.h>0&&Math.abs((sourceBox.w/sourceBox.h)/(result.w/result.h)-1)<.08;
        $('#ai-compare-replace').disabled=!compatible;
        $('#ai-compare-hint').textContent=compatible?'拖动滑块对照前后效果；替换可撤销。':'当前原图不在画板中或长宽比相差较大，仅支持预览，不执行替换。';
        $('#ai-compare-dialog').hidden=false;
      }catch(error){this.toast(error.message||'无法加载对比图片。');}
    }

    replaceAICompareSource(){
      const context=this.compareContext;if(!context||this.currentFileId!==context.boardId)return;
      const original=this.elements.find(el=>el.id===context.sourceElementId&&el.type==='image'&&el.assetId===(context.sourceOriginalAssetId||context.sourceAssetId));
      const result=this.elements.find(el=>el.id===context.elementId&&el.type==='image'&&el.assetId===context.assetId);
      const origBox=original?this.getElementBBox(original):null;
      if(!original||!result||!origBox||Math.abs((origBox.w/origBox.h)/(result.w/result.h)-1)>=.08){this.toast('图片状态已发生变化，无法替换。');return;}
      if(original.transform){delete original.transform;original.x=origBox.x;original.y=origBox.y;original.w=origBox.w;original.h=origBox.h;}
      original.assetId=result.assetId;original.naturalWidth=result.naturalWidth||original.naturalWidth;
      original.naturalHeight=result.naturalHeight||original.naturalHeight;
      original.compositedFrom=result.compositedFrom||result.assetId;original.sourceAssetId=context.sourceAssetId;
      this.elements=this.elements.filter(el=>el!==result);
      this.spatialDirty=true;
      this.setSelection([original],false);this.closeAICompare();this.commit();this.render();this.toast('原图已替换，可以撤销。');
    }

    async prepareVisualEditSource(element){
      const record=await this.store.getAsset(element.assetId);
      if(!record?.blob)throw new Error('有选中图片的资源不存在，请重新选取。');
      const m=QDVector.matrix(element);
      const untransformed=m.every((value,i)=>Math.abs(value-([1,0,0,1,0,0][i]))<1e-7);
      if(untransformed)return {id:element.id,assetId:element.assetId,originalAssetId:element.assetId,temporary:false};
      const b=this.getElementBBox(element);
      if(!b||b.w<=0||b.h<=0)throw new Error('图片变换尺寸无效，不能发送 AI 编辑。');
      const bitmap=await createImageBitmap(record.blob);
      try{
        const desired=Math.max(1,Math.min(bitmap.width/Math.max(1,element.w),bitmap.height/Math.max(1,element.h)));
        const limit=Math.min(16384/b.w,16384/b.h,Math.sqrt(18_000_000/(b.w*b.h)));
        if(!Number.isFinite(limit)||limit<.01)throw new Error('图片旋转范围超出编辑限制。');
        const scale=Math.min(desired,limit);
        const result=document.createElement('canvas');result.width=Math.ceil(b.w*scale);result.height=Math.ceil(b.h*scale);
        const ctx=result.getContext('2d');if(!ctx)throw new Error('无法准备变换后的图片。');
        ctx.scale(scale,scale);ctx.translate(-b.x,-b.y);ctx.transform(...m);
        ctx.drawImage(bitmap,element.x,element.y,element.w,element.h);
        const blob=await new Promise((resolve,reject)=>result.toBlob(v=>v?resolve(v):reject(new Error('图片转换失败。')),'image/png'));
        if(blob.size>25*1024*1024)throw new Error('变换后的图片超出 25MB 编辑限制。');
        const assetId=await this.store.putAsset(blob,{visualEditorPrepared:true,visualSource:element.assetId});
        return {id:element.id,assetId,originalAssetId:element.assetId,temporary:true};
      }finally{bitmap.close?.();}
    }

    async openVisualImageEditor(){
      const selection=this.getSelectedElements();
      if(!selection.length||selection.some(el=>el.type!=='image')){
        this.toast('请先选中至少一张图片，不能混入文字或形状。');return;
      }
      if(selection.length>4){this.toast('局部编辑最多选择 4 张图片，主图加最多 3 张参考图。');return;}
      if(this.boardLoading||!this.currentFileId){this.toast('画板正在加载，请稍后再试。');return;}
      try{
        const sources=[];
        for(const element of selection){
          sources.push(await this.prepareVisualEditSource(element));
        }
        if(this.boardLoading||!selection.every(el=>this.elements.includes(el)))throw new Error('画板或选中图片已变更，请重新打开。');
        const modal=$('#qd-visual-dialog'),frame=$('#qd-visual-frame');
        if(!modal||!frame)throw new Error('没有找到图片编辑弹窗。');
        this.visualEditContext={boardId:this.currentFileId,epoch:this.aiBoardEpoch,sources};
        const params=new URLSearchParams({embedded:'1',assets:sources.map(source=>source.assetId).join(','),theme:this.theme});
        frame.src=chrome.runtime.getURL('ai-visual-editor.html')+'?'+params;
        this.closePopovers();modal.hidden=false;
      }catch(error){console.error('Quickdraw visual editor',error);this.toast(error?.message||'无法读取选中的图片。');}
    }

    closeVisualImageEditor(preservePrepared=false){
      const context=this.visualEditContext;
      if(!preservePrepared)for(const source of context?.sources||[])if(source.temporary)this.store.deleteAsset(source.assetId).catch(()=>{});
      const modal=$('#qd-visual-dialog'),frame=$('#qd-visual-frame');
      if(modal)modal.hidden=true;
      if(frame)frame.removeAttribute('src');
      this.visualEditContext=null;
    }

    async receiveVisualEditorMessage(event){
      const frame=$('#qd-visual-frame'),context=this.visualEditContext;
      if(!context||event.origin!==location.origin||event.source!==frame?.contentWindow)return;
      const message=event.data;
      if(!message||typeof message!=='object')return;
      if(message.type==='qd-visual-close'){this.closeVisualImageEditor();return;}
      if(message.type!=='qd-visual-submit')return;
      const fail=error=>{try{frame.contentWindow.postMessage({type:'qd-visual-response',ok:false,error:String(error?.message||error)},location.origin);}catch{}};
      try{
        if(this.aiSubmitBusy)throw new Error('正在发送上一项任务。');
        if(context.boardId!==this.currentFileId||context.epoch!==this.aiBoardEpoch)throw new Error('画板已经切换，请重新选择图片。');
        const provider=globalThis.QuickdrawAI?.provider(message.provider);
        if(!provider?.enabled||!provider.capabilities?.image)throw new Error('当前图片服务不可用。');
        const main=context.sources.find(source=>source.assetId===message.mainAssetId);
        if(!main||!this.elements.some(el=>el.id===main.id&&el.assetId===(main.originalAssetId||main.assetId)))throw new Error('主图已经变化，请重新打开编辑器。');
        const imageIds=Array.isArray(message.inputAssetIds)?message.inputAssetIds:[];
        if(imageIds.length<2||imageIds.length>5||imageIds[0]!==main.assetId||imageIds[1]!==message.guideAssetId||new Set(imageIds).size!==imageIds.length||imageIds.some(id=>typeof id!=='string'||!/^[\w-]{2,150}$/.test(id)))throw new Error('发送素材无效，请重新制作。');
        const guideRecord=await this.store.getAsset(message.guideAssetId);
        if(!guideRecord?.blob||guideRecord.visualEditorGuide!==true||guideRecord.visualSource!==main.assetId)throw new Error('标注图与主图不匹配。');
        const visualMode=String(message.mode||'');
        if(!['mask','point','fusion'].includes(visualMode))throw new Error('无效的图片编辑模式。');
        const maskAssetId=String(message.maskAssetId||'');
        if(visualMode==='mask'){
          if(!/^[\w-]{2,150}$/.test(maskAssetId))throw new Error('蒙版资源缺失。');
          const mask=await this.store.getAsset(maskAssetId);
          if(!mask?.blob||mask.visualEditorMask!==true||mask.visualSource!==main.assetId)throw new Error('蒙版与原图不匹配。');
        }else if(maskAssetId)throw new Error('非蒙版任务不应包含蒙版。');
        for(const id of imageIds.slice(2)){
          const source=context.sources.find(item=>item.assetId===id);
          const extra=source?null:await this.store.getAsset(id);
          if(!source && (!extra?.blob||extra.visualEditorReference!==true))throw new Error('参考图来源无效。');
          if(source && !this.elements.some(el=>el.id===source.id&&el.assetId===(source.originalAssetId||source.assetId)))throw new Error('有参考图片已从画板移除。');
        }
        const prompt=String(message.prompt||'').trim();
        if(!prompt||prompt.length>4000)throw new Error('编辑提示词为空或过长。');
        const origins=[...(provider.origins||[]),...(provider.authOrigins||[]),...(provider.imageOrigins||[])];
        if(chrome.permissions?.contains&&!(await chrome.permissions.contains({origins})))throw new Error('未获得目标网站权限，请在编辑器发送按钮上重新授权。');
        this.aiSubmitBusy=true;
        const target=this.elements.find(el=>el.id===main.id);
        const sourceBounds=this.getElementsBBox([target]);
        // AI cleanup deletes task inputs. Never hand it the board's source asset IDs.
        const stagedIds=await globalThis.QuickdrawVisualTransfer.stage(this.store,imageIds,blob=>globalThis.QuickdrawAIImage.inspectBlob(blob,{maxBytes:globalThis.QuickdrawAIImage.MAX_INPUT_BYTES}));
        let response;
        try{response=await chrome.runtime.sendMessage({type:'qd-ai-submit',payload:{
          provider:provider.id,kind:'image-edit',visualEdit:true,visualMode,visualMaskAssetId:maskAssetId,visualMainAssetId:main.assetId,reuseGeminiTab:provider.id==='gemini'&&message.reuseGeminiTab===true,prompt,boardId:context.boardId,
          sourceWindowId:this.windowId,sourceInstanceId:this.instanceId,sourceBoardEpoch:context.epoch,
          sourceRevision:this.documentRevision,
          inputAssetId:stagedIds[0],inputAssetIds:stagedIds,
          inputAssets:stagedIds.map((assetId,order)=>({assetId,order,sourceElementIds:order===0?[main.id]:[]})),
          sourceElementIds:[main.id],sourceInputUnits:[[main.id]],sourceBounds
        }});}catch(error){throw new Error('图片任务发送状态不确定，请先查看任务列表，暂勿重复发送。',{cause:error});}
        if(!response?.ok){await globalThis.QuickdrawVisualTransfer.cleanup(this.store,stagedIds);throw new Error(response?.error||'图片编辑任务提交失败。');}
        // The task now owns staged assets. Its cleanup will not touch the original picture.
        this.store.deleteAsset?.(message.guideAssetId).catch?.(()=>{});
        this.aiCurrentTaskId=response.taskId;
        this.aiProgressTask={taskId:response.taskId,provider:provider.id,kind:'image-edit',visualEdit:true,prompt,status:'queued',stage:'queued',inputAssets:stagedIds.map(assetId=>({assetId}))};
        this.closeVisualImageEditor(true);
        this.renderAIProgress();this.refreshAITasks().catch(()=>{});
        this.toast('图片与标注已提交到 '+provider.label+'，结果将自动返回画板。');
      }catch(error){console.error('Quickdraw visual submit',error);fail(error);}
      finally{this.aiSubmitBusy=false;}
    }

    openAIImageDialog(){
      const selected=this.getSelectedElements();
      const units=selected.length?this.getAIImageInputUnits(selected):[];
      if(selected.length&&!units.length){this.toast('当前选择没有可导出的对象。');return;}
      this.closePopovers();this.aiDialogMode='image-edit';this.aiImageSelection={refs:[...selected],ids:selected.map(el=>el.id),units,bounds:units.length?this.getElementsBBox(units.flatMap(unit=>unit.items)):null,sourceInputUnits:units.map(unit=>unit.ids)};
      const dialog=$('#ai-mindmap-dialog');if(!dialog)return;dialog.hidden=false;this.syncAIProviderUI();this.syncAIModeUI();this.refreshAITasks();this.hideAITaskError();
      const input=$('#ai-mindmap-input');if(input){input.value='';input.hidden=false;}const submit=$('#ai-mindmap-submit');if(submit)submit.hidden=false;this.resetAIImagePresetUI();const status=$('#ai-task-status');if(status)status.textContent='准备就绪';this.syncAITaskControls();this.focusTextInput(input);
    }

    closeAIMindmapDialog(){
      const dialog=$('#ai-mindmap-dialog');if(dialog)dialog.hidden=true;
      const task=this.aiProgressTask?.taskId===this.aiCurrentTaskId?this.aiProgressTask:null;
      if(task&&['failed','needs-attention','cancelled'].includes(task.status))this.dismissAIProgressTask(task.taskId);
      this.hideAITaskError();this.aiCurrentTaskId=null;this.aiDialogMode='mindmap';this.aiImageSelection=null;this.syncAIModeUI();
      const status=$('#ai-task-status');if(status)status.textContent='准备就绪';
      this.syncAITaskControls();
      this.container?.focus?.({preventScroll:true});
    }

    showAITaskError(message){const box=$('#ai-task-error');if(!box)return;box.textContent=String(message||'AI 任务失败。');box.hidden=false;}
    hideAITaskError(){const box=$('#ai-task-error');if(box){box.textContent='';box.hidden=true;}}
    syncAITaskControls(){
      const task=(this.aiTasks||[]).find(item=>item.taskId===this.aiCurrentTaskId);
      const active=!!task&&globalThis.QuickdrawAI?.isActiveTask(task);
      const cancel=$('#ai-task-cancel'),submit=$('#ai-mindmap-submit'),preset=$('#ai-image-preset');
      if(cancel){cancel.hidden=!active;cancel.disabled=!active;}
      if(submit)submit.disabled=active||this.aiSubmitBusy;
      if(preset)preset.disabled=active||this.aiSubmitBusy;
    }

    renderAIProgress(){
      const root=$('#ai-task-flyout'),task=this.aiProgressTask;
      if(!root||!task||this.aiDismissedTaskIds.has(task.taskId)||['sent','imported','cancelled'].includes(task.status)){if(root)root.hidden=true;return;}
      const provider=globalThis.QuickdrawAI?.provider(task.provider||this.aiProvider),label=provider?.label||'AI';
      const active=!!globalThis.QuickdrawAI?.isActiveTask(task),stage=this.aiTaskStatusLabel(task.status,task);
      const heading=$('#ai-task-flyout-provider'),stageNode=$('#ai-task-flyout-stage'),text=$('#ai-task-flyout-text'),card=$('.ai-task-flyout-card',root),cancel=$('#ai-task-flyout-cancel'),reedit=$('#ai-task-flyout-reedit'),dismiss=$('#ai-task-flyout-dismiss');
      if(heading)heading.textContent=task.visualEdit===true?`${label} · AI 局部编辑`:label;if(stageNode)stageNode.textContent=stage;
      if(text)text.textContent=task.error||(task.visualEdit===true?`正在处理主图与定位图${task.inputAssets?.length>2?'及参考图':''}；详细编辑指令已在后台拼接。`:task.prompt||(task.kind==='image-edit'?'图片编辑':'AI 任务'));
      if(card)card.dataset.active=active?'true':'false';
      if(cancel){cancel.hidden=!active;cancel.disabled=!active;}
      if(reedit)reedit.hidden=!['failed','needs-attention'].includes(task.status);
      if(dismiss){dismiss.hidden=!['failed','needs-attention','cancelled'].includes(task.status);dismiss.disabled=false;}
      root.hidden=false;
    }

    dismissAIProgressTask(taskId){
      const id=String(taskId||'');if(!id)return;
      const task=this.aiProgressTask?.taskId===id?this.aiProgressTask:(this.aiTasks||[]).find(item=>item.taskId===id);
      if(!task||!['failed','needs-attention','cancelled'].includes(task.status))return;
      this.aiDismissedTaskIds.add(id);
      this.aiTasks=(this.aiTasks||[]).filter(item=>item.taskId!==id);
      if(this.aiProgressTask?.taskId===id)this.aiProgressTask=null;
      if(this.aiCurrentTaskId===id)this.aiCurrentTaskId=null;
      this.hideAITaskError();this.syncAITaskControls();this.renderAITaskList();this.renderAIProgress();
    }

    hideAIDialogAfterSubmit(taskId){
      const dialog=$('#ai-mindmap-dialog');if(dialog)dialog.hidden=true;
      this.hideAITaskError();
      this.aiCurrentTaskId=taskId;
      this.aiImageSelection=null;
      this.container?.focus?.({preventScroll:true});
      this.renderAIProgress();
    }

    openAIProgressDetails(){
      const task=this.aiProgressTask;if(!task)return;
      const dialog=$('#ai-mindmap-dialog');if(!dialog)return;
      this.closePopovers();this.aiCurrentTaskId=task.taskId;this.aiDialogMode=task.kind==='image-edit'?'image-edit':'mindmap';this.aiImageSelection=null;
      // Detail view must reflect the task's provider, not the last platform picked.
      if(task.provider&&globalThis.QuickdrawAI?.provider(task.provider)?.enabled)this.aiProvider=task.provider;
      if(task.kind!=='image-edit')this.aiDiagramType=globalThis.QuickdrawAI?.normalizeDiagramType?.(task.diagramType)||'flowchart';
      dialog.hidden=false;this.syncAIProviderUI();this.syncAIModeUI();
      this.resetAIImagePresetUI();const input=$('#ai-mindmap-input');if(input){input.value=task.visualEdit===true?'':task.prompt||'';input.hidden=task.visualEdit===true;}
      const submit=$('#ai-mindmap-submit');if(submit)submit.hidden=task.visualEdit===true;
      if(task.error)this.showAITaskError(task.error);else this.hideAITaskError();
      const status=$('#ai-task-status');if(status)status.textContent=this.aiTaskStatusLabel(task.status,task);
      this.syncAITaskControls();
    }

    reeditAIProgressTask(){
      const task=this.aiProgressTask;if(!task)return;
      if(['failed','needs-attention','cancelled'].includes(task.status))this.aiDismissedTaskIds.add(task.taskId);
      this.aiProgressTask=null;this.aiCurrentTaskId=null;
      if(task.kind==='image-edit'){
        const source=(task.boardId===this.currentFileId?(task.sourceElementIds||[]).map(id=>this.elements.find(el=>el.id===id)).filter(Boolean):[]);
        if(source.length){this.setSelection(source,false);if(task.visualEdit===true){this.openVisualImageEditor().catch(error=>this.toast(String(error?.message||error)));return;}this.openAIImageDialog();const input=$('#ai-mindmap-input');if(input)input.value=task.prompt||'';return;}
        this.openAIMindmapDialog();this.showAITaskError('请重新选择图片对象后再开始图片编辑。');return;
      }
      this.aiDiagramType=globalThis.QuickdrawAI?.normalizeDiagramType?.(task.diagramType)||'flowchart';
      this.openAIMindmapDialog();const input=$('#ai-mindmap-input');if(input)input.value=task.prompt||'';
    }
    async cancelAITask(taskId=this.aiCurrentTaskId){
      if(!taskId)return;
      const response=await chrome.runtime.sendMessage({type:'qd-ai-cancel',taskId});
      if(!response?.ok)throw new Error(response?.error||'任务已结束或不可取消。');
      this.onAITaskUpdated(response.task);
      if(this.aiCurrentTaskId===taskId){const status=$('#ai-task-status');if(status)status.textContent='已取消';}
    }
    async openProviderTab(task){try{const provider=globalThis.QuickdrawAI?.provider(task?.provider||this.aiProvider),label=provider?.label||'AI';if(!(await this.ensureProviderPermission(task?.provider||this.aiProvider)))return;const response=await chrome.runtime.sendMessage({type:'qd-ai-open-provider',provider:task?.provider||this.aiProvider,taskId:task?.taskId});if(!response?.ok)throw new Error(response?.error||`无法打开${label}标签页。`);if(response.task)this.onAITaskUpdated(response.task);if(response.groupError)this.showAITaskError(`${label} 已打开，但当前浏览器未能创建折叠 AI 标签组。`);}catch(error){this.showAITaskError(error);}}
    async openGPTTab(task){return this.openProviderTab(task);}
    async resumeAITask(taskId){
      const response=await chrome.runtime.sendMessage({type:'qd-ai-resume',taskId});
      if(!response?.ok)throw new Error(response?.error||'任务无法继续。');
      this.aiCurrentTaskId=taskId;
      this.onAITaskUpdated(response.task);
      const status=$('#ai-task-status');if(status)status.textContent=this.aiTaskStatusLabel(response.task?.status,response.task);
    }
    async ackAIReceipt(task){
      if(this.boardLoading||!this.aiTaskReceipts.has(task.taskId))return;
      try{
        const boardId=await this.saveFileNow({snapshot:false});
        if(!boardId)throw new Error('画板尚未保存，请重试。');
        const response=await chrome.runtime.sendMessage({type:'qd-ai-mark-imported',taskId:task.taskId,ownerId:this.instanceId,targetBoardId:boardId,receipt:true});
        if(!response?.ok)throw new Error(response?.error||'任务状态同步失败。');
        this.onAITaskUpdated(response.task);
      }catch(error){this.showAITaskError(error);}
    }

    async ensureProviderPermission(providerId=this.aiProvider,image=false){
      if(!globalThis.chrome?.permissions)return true;
      const provider=globalThis.QuickdrawAI?.provider(providerId),label=provider?.label||'AI';
      if(!provider?.enabled)return false;
      const origins=[...(provider.origins||[]),...(provider.authOrigins||[]),...(image?(provider.imageOrigins||[]):[])];
      if(/Edg\//.test(globalThis.navigator?.userAgent||'')){
        // Request before awaiting contains(), preserving click activation on Edge.
        try{return await chrome.permissions.request({origins});}catch(error){this.showAITaskError(`无法取得${label}网站权限：${error?.message||'请在扩展权限设置中允许后重试。'}`);return false;}
      }
      try{if(await chrome.permissions.contains({origins}))return true;}catch{}
      try{return await chrome.permissions.request({origins});}catch(error){this.showAITaskError(`无法取得${label}网站权限，请在扩展权限设置中允许后重试。`);return false;}
    }
    async ensureGPTPermission(image=false){return this.ensureProviderPermission('gpt',image);}

    async ensureImageOriginPermission(url,requestedOrigins=[]){
      if(!url||!globalThis.chrome?.permissions)return true;
      try{
        const parsed=new URL(url);if(parsed.protocol!=='https:'||!parsed.origin)return false;
        const origins=Array.isArray(requestedOrigins)&&requestedOrigins.length?requestedOrigins:[`${parsed.origin}/*`];
        if(await chrome.permissions.contains({origins}))return true;
        const granted=!!(await chrome.permissions.request({origins}));
        return granted&&!!(await chrome.permissions.contains({origins}));
      }catch{return false;}
    }

    async retryAIImage(task){
      if(!task?.taskId)return;
      const pending=Array.isArray(task.pendingImageResults)&&task.pendingImageResults.length
        ? task.pendingImageResults
        : (task.imageUrl?[{imageUrl:task.imageUrl,permissionOrigins:task.imagePermissionOrigins||[]}]:[]);
      const checkedOrigins=new Set();
      for(const item of pending){
        const url=String(item?.imageUrl||'');if(!url)continue;
        const origins=Array.isArray(item.permissionOrigins)&&item.permissionOrigins.length?item.permissionOrigins:(task.imagePermissionOrigins||[]);
        const key=`${url}|${origins.join(',')}`;if(checkedOrigins.has(key))continue;checkedOrigins.add(key);
        if(!(await this.ensureImageOriginPermission(url,origins))){this.showAITaskError('图片网站权限未授予，结果仍会保留，可再次重试。');return;}
      }
      const response=await chrome.runtime.sendMessage({type:'qd-ai-retry-image',taskId:task.taskId,imageUrls:pending.map(item=>item?.imageUrl).filter(Boolean)});
      if(response?.task)this.onAITaskUpdated(response.task);
      this.renderAITaskList();
      if(!response?.ok)throw new Error(response?.error||'图片读取失败，请重试。');
    }

    async submitAIMindmap(){
      if(this.aiSubmitBusy)return;
      if(this.aiDialogMode==='image-edit')return this.submitAIImageEdit();
      this.hideAITaskError();
      if(this.boardLoading||!this.currentFileId){this.showAITaskError('画板正在加载，请稍后再发送。');return;}
      const provider=globalThis.QuickdrawAI?.provider(this.aiProvider||'gpt');
      if(!provider?.enabled){this.showAITaskError('当前平台未接入，请选择 GPT 或豆包。');return;}
      const input=$('#ai-mindmap-input'),prompt=String(input?.value||'').trim();
      if(!prompt){this.showAITaskError('请输入 AI 脑图需求。');input?.focus();return;}
      const boardId=this.currentFileId,boardEpoch=this.aiBoardEpoch,sourceRevision=this.documentRevision;
      this.aiSubmitBusy=true;this.syncAITaskControls();
      const submit=$('#ai-mindmap-submit'),status=$('#ai-task-status');if(submit)submit.disabled=true;if(status)status.textContent='提交任务…';
      try{
       if(!(await this.ensureProviderPermission(provider.id)))return;
        if(this.boardLoading||this.currentFileId!==boardId||this.aiBoardEpoch!==boardEpoch)throw new Error('画板已切换，任务未发送。');
        if(!globalThis.chrome?.runtime?.sendMessage)throw new Error('当前环境无法连接扩展后台。');
        const diagramType=globalThis.QuickdrawAI?.normalizeDiagramType?.(this.aiDiagramType)||'flowchart';
        const response=await chrome.runtime.sendMessage({type:'qd-ai-submit',payload:{provider:provider.id,kind:'mindmap',diagramType,prompt,boardId,sourceWindowId:this.windowId,sourceInstanceId:this.instanceId,sourceBoardEpoch:boardEpoch,sourceRevision}});
        if(!response?.ok)throw new Error(response?.error||'AI 任务提交失败。');
        this.aiCurrentTaskId=response.taskId;this.aiProgressTask={taskId:response.taskId,provider:provider.id,kind:'mindmap',diagramType,prompt,status:'queued',stage:'queued'};input.value='';if(status)status.textContent=`已提交，等待${provider.label}回复`;this.hideAIDialogAfterSubmit(response.taskId);this.refreshAITasks().catch(()=>{});
      }catch(error){this.showAITaskError(error);if(status)status.textContent='提交失败';}
      finally{this.aiSubmitBusy=false;this.syncAITaskControls();if(submit)submit.disabled=false;}
    }

    async submitAIImageEdit(){
      if(this.aiSubmitBusy)return;
      this.hideAITaskError();
      const selection=this.aiImageSelection;
      if(this.boardLoading||!this.currentFileId||!selection){this.showAITaskError('请先打开图片生成对话框。');return;}
      const provider=globalThis.QuickdrawAI?.provider(this.aiProvider||'gpt');
      const input=$('#ai-mindmap-input'),prompt=String(input?.value||'').trim();
      if(!provider?.enabled||!provider.capabilities?.image){this.showAITaskError('当前平台未接入图片编辑。');return;}
       const boardId=this.currentFileId,boardEpoch=this.aiBoardEpoch,sourceRevision=this.documentRevision;
      this.aiSubmitBusy=true;this.syncAITaskControls();const submit=$('#ai-mindmap-submit'),status=$('#ai-task-status');if(submit)submit.disabled=true;if(status)status.textContent='导出所选对象…';
      let inputAssetIds=[];
      try{
         if(!(await this.ensureProviderPermission(provider.id,true)))return;
        const units=Array.isArray(selection.units)&&selection.units.length?selection.units:this.getAIImageInputUnits(selection.refs);
        const maxImages=Number(provider.maxInputImages||globalThis.QuickdrawAI?.MAX_INPUT_IMAGES||4);
        if(units.length>maxImages)throw new Error(`${provider.label} 当前一次最多处理 ${maxImages} 张图片，请减少选区后重试。`);
        for(const unit of units){
          const blob=await this.createPNGBlob(true,unit.items,0);
          if(!globalThis.QuickdrawAIImage?.inspectBlob)throw new Error('图片校验不可用。');
          await globalThis.QuickdrawAIImage.inspectBlob(blob,{maxBytes:globalThis.QuickdrawAIImage.MAX_INPUT_BYTES});
          const assetId=await this.store.putAsset(blob,{sourceUrl:'quickdraw-selection',aiInput:true,createdBy:this.instanceId,aiInputOrder:unit.order});
          inputAssetIds.push(assetId);
        }
        if(this.boardLoading||this.currentFileId!==boardId||this.aiBoardEpoch!==boardEpoch||selection.refs.some(el=>!this.elements.includes(el)))throw new Error('画板已变化，任务未发送。');
        const inputAssets=units.map((unit,order)=>({assetId:inputAssetIds[order],order,sourceElementIds:unit.ids}));
        const response=await chrome.runtime.sendMessage({type:'qd-ai-submit',payload:{provider:provider.id,kind:'image-edit',prompt,boardId,sourceWindowId:this.windowId,sourceInstanceId:this.instanceId,sourceBoardEpoch:boardEpoch,sourceRevision,inputAssetId:inputAssetIds[0],inputAssetIds,inputAssets,sourceElementIds:selection.ids,sourceInputUnits:units.map(unit=>unit.ids),sourceBounds:selection.bounds}});
        if(!response?.ok)throw new Error(response?.error||'AI 图片任务提交失败。');
        this.aiCurrentTaskId=response.taskId;this.aiProgressTask={taskId:response.taskId,provider:provider.id,kind:'image-edit',prompt,status:'queued',stage:'queued'};input.value='';if(status)status.textContent=`已提交，等待${provider.label}回复`;this.hideAIDialogAfterSubmit(response.taskId);this.refreshAITasks().catch(()=>{});
      }catch(error){for(const assetId of inputAssetIds)this.store.deleteAsset?.(assetId).catch?.(()=>{});this.showAITaskError(error);if(status)status.textContent='提交失败';}
      finally{this.aiSubmitBusy=false;this.syncAITaskControls();if(submit)submit.disabled=false;}
    }

    // Composite a soft-mask task locally. The web AI receives only a visual
    // guide; generated pixels outside the alpha matte must never replace the
    // original board asset. Minor ratio drift stretches smoothly; discrete
    // web-model aspect differences use center-aligned cover cropping.
    async compositeVisualMaskAsset(originalId,maskId,output){
      if(!originalId||!maskId||!output?.assetId)throw new Error('局部蒙版任务缺少原图、蒙版或生成图。');
      const [originalRec,maskRec,resultRec]=await Promise.all([this.store.getAsset(originalId),this.store.getAsset(maskId),this.store.getAsset(output.assetId)]);
      if(!originalRec?.blob||!maskRec?.blob||!resultRec?.blob)throw new Error('局部合成所需图片已失效，请保留生成结果并手动处理。');
      const bitmaps=await Promise.all([originalRec.blob,maskRec.blob,resultRec.blob].map(blob=>createImageBitmap(blob)));
      const [original,mask,result]=bitmaps;
      try{
        const w=original.width,h=original.height;
        if(!w||!h||w>16384||h>16384||w*h>18_000_000)throw new Error('原图超过局部合成安全尺寸。');
        if(mask.width!==w||mask.height!==h)throw new Error('蒙版尺寸与原图不一致。');
        const rw=result.width,rh=result.height;
        if(!rw||!rh)throw new Error('生成图尺寸无效。');
        const origRatio=w/h,resRatio=rw/rh,ratioFactor=resRatio/origRatio;
        if(!Number.isFinite(ratioFactor)||ratioFactor<.25||ratioFactor>4)throw new Error('生成图比例与原图相差过大，已停止自动合成，避免严重错位。');
        const outputCanvas=document.createElement('canvas');outputCanvas.width=w;outputCanvas.height=h;
        const ctx=outputCanvas.getContext('2d');if(!ctx)throw new Error('无法创建合成画布。');
        ctx.drawImage(original,0,0);
        const layer=document.createElement('canvas');layer.width=w;layer.height=h;
        const layerCtx=layer.getContext('2d');
        if(Math.abs(ratioFactor-1)<=.08){
          layerCtx.drawImage(result,0,0,w,h);
        }else{
          const sw=resRatio>origRatio?rh*origRatio:rw,sh=resRatio>origRatio?rh:rw/origRatio;
          layerCtx.drawImage(result,(rw-sw)/2,(rh-sh)/2,sw,sh,0,0,w,h);
        }
        const matte=document.createElement('canvas');matte.width=w;matte.height=h;
        const matteCtx=matte.getContext('2d',{willReadFrequently:true});matteCtx.drawImage(mask,0,0);
        const pixels=matteCtx.getImageData(0,0,w,h);
        for(let i=0;i<pixels.data.length;i+=4){
          const a=pixels.data[i];pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255;pixels.data[i+3]=a;
        }
        matteCtx.putImageData(pixels,0,0);
        layerCtx.globalCompositeOperation='destination-in';layerCtx.drawImage(matte,0,0);
        ctx.drawImage(layer,0,0);
        const blob=await new Promise((resolve,reject)=>outputCanvas.toBlob(value=>value?resolve(value):reject(new Error('局部图片编码失败。')),'image/png'));
        const assetId=await this.store.putAsset(blob,{compositedFrom:output.assetId,visualEditorComposite:true});
        return {...output,assetId,imageWidth:w,imageHeight:h,sourceAssetId:originalId,compositedFrom:output.assetId,alignedCrop:Math.abs(ratioFactor-1)>.02};
      }finally{bitmaps.forEach(bitmap=>bitmap.close?.());}
    }

    async importAITask(task,manual=false){
      if(!task||task.importedAt||this.aiImporting.has(task.taskId))return;
      const existingReceipt=this.aiTaskReceipts.get(task.taskId);
      if(existingReceipt){await this.ackAIReceipt(task);return;}
      if(!['ready','pending','image-ready'].includes(task.status))return;
      if(this.boardLoading||!this.currentFileId){this.showAITaskError('画板正在加载，请等待后再导入。');return;}
      const targetBoardId=this.currentFileId,targetEpoch=this.aiBoardEpoch;
      if(!manual&&!globalThis.QuickdrawAI.canAutoImport(task,{instanceId:this.instanceId,boardId:targetBoardId,boardEpoch:targetEpoch,loading:this.boardLoading}))return;
      this.aiImporting.add(task.taskId);
      let claimed=false,committed=false,applied=false;
      try{
        const claim=await chrome.runtime.sendMessage({type:'qd-ai-claim-import',taskId:task.taskId,ownerId:this.instanceId});
        if(!claim?.ok)throw new Error(claim?.error||'任务正在由其他画板实例导入。');
        claimed=true;
        task=claim.task;
        if(task.kind==='image-edit'){
          let outputImages=Array.isArray(task.outputImages)&&task.outputImages.length
            ? task.outputImages.slice().sort((a,b)=>Number(a.order||0)-Number(b.order||0))
            : (task.outputAssetId?[{assetId:task.outputAssetId,imageUrl:task.imageUrl||'',imageType:task.imageType||'',imageBytes:task.imageBytes||0,imageWidth:task.imageWidth||0,imageHeight:task.imageHeight||0,order:0}]:[]);
          if(!outputImages.length||outputImages.length>MAX_AI_OUTPUT_IMAGES)throw new Error(`${globalThis.QuickdrawAI?.provider(task.provider||this.aiProvider)?.label||'AI'} 图片资源不存在或数量超限。`);
          const sameBoard=task.boardId===targetBoardId;
          const sourceElements=sameBoard?(task.sourceElementIds||[]).map(id=>this.elements.find(el=>el.id===id)).filter(Boolean):[];
          const sourceBox=this.getElementsBBox(sourceElements)||task.sourceBounds||this.getSelectionBBox();
          let x=null,y=null;
          if(sourceBox){
            if(sameBoard&&sourceElements.length){x=sourceBox.x+sourceBox.w+24;y=sourceBox.y;}
            else{x=sourceBox.x+sourceBox.w/2-150;y=sourceBox.y+sourceBox.h/2-100;}
          }
          if(task.visualEdit===true&&task.visualMode==='mask'){
            outputImages=await Promise.all(outputImages.map(image=>this.compositeVisualMaskAsset(task.visualMainAssetId,task.visualMaskAssetId,image)));
          }
          await this.insertStoredImages(outputImages,x,y,{sourceUrl:task.imageUrl||'AI image',aiTaskId:task.taskId,sourceAssetId:task.visualMainAssetId||(sameBoard&&sourceElements.length===1&&sourceElements[0].type==='image'?sourceElements[0].assetId:''),sourceElementId:sameBoard&&sourceElements.length===1?sourceElements[0].id:''});
          // Record the receipt only after every asset has been resolved and the
          // whole group has been added, so a missing second asset cannot be
          // acknowledged as a successful import.
          this.aiTaskReceipts.set(task.taskId,{taskId:task.taskId,boardId:targetBoardId,ownerId:this.instanceId,outputAssetId:outputImages[0].assetId,outputAssetIds:outputImages.map(item=>item.assetId).filter(Boolean),createdAt:Date.now()});
          applied=true;
          const savedBoardId=await this.saveFileNow({snapshot:false});if(!savedBoardId)throw new Error('画板保存失败，结果未确认。');
          committed=true;
          const marked=await chrome.runtime.sendMessage({type:'qd-ai-mark-imported',taskId:task.taskId,ownerId:this.instanceId,targetBoardId:savedBoardId});
          if(!marked?.ok){this.toast('图片已写入当前画板，但任务状态同步失败，请不要重复导入。');return;}
          this.onAITaskUpdated(marked.task);
          const fallbackNote=task.degradedRawFallback?'（未提供无水印原图链接，已自动降级回传高清图）':'';
          this.toast(`AI 编辑图片已插入 ${outputImages.length} 张图片${fallbackNote}，可撤销。`);return;
        }
        const checked=globalThis.QuickdrawAI.validateMermaid(task.validatedMermaid||task.rawReply);
        if(!checked.ok)throw new Error(`Mermaid 校验失败：${checked.error}`);
        const parsed=checked.parsed;
        const layout=this.layoutMermaidDiagram(parsed);if(!layout?.nodes?.length)throw new Error('Mermaid 图表没有可导入节点。');
        if(this.boardLoading||this.currentFileId!==targetBoardId||this.aiBoardEpoch!==targetEpoch)throw new Error('画板已切换，结果已保留在待导入任务中。');
        this.aiTaskReceipts.set(task.taskId,{taskId:task.taskId,boardId:targetBoardId,ownerId:this.instanceId,mermaidHash:QDCore.hashString(checked.source),createdAt:Date.now()});
        this.elements.push(...layout.nodes);this.elements.unshift(...layout.edges);this.setSelection(layout.nodes,false);this.commit();this.render();applied=true;
        const savedBoardId=await this.saveFileNow({snapshot:false});if(!savedBoardId)throw new Error('画板保存失败，结果未确认。');
        committed=true;
        const marked=await chrome.runtime.sendMessage({type:'qd-ai-mark-imported',taskId:task.taskId,ownerId:this.instanceId,targetBoardId:savedBoardId});
        if(!marked?.ok){this.toast('脑图已写入当前画板，但任务状态同步失败，请不要重复导入。');return;}
        this.onAITaskUpdated(marked.task);this.toast(`已导入 ${checked.type||'Mermaid'}：${layout.nodes.length} 个节点、${layout.edges.length} 条连线，可撤销。`);
      }catch(error){
        this.showAITaskError(error);
        // Keep the applied edit on save failure; undo could erase a later user edit.
        if(applied&&!committed)this.toast(`${task.kind==='image-edit'?'图片':'脑图'}已显示，但尚未确认保存。请在任务中点击确认已写入重试保存。`);
        if(claimed&&!applied)await chrome.runtime.sendMessage({type:'qd-ai-release-import',taskId:task.taskId,ownerId:this.instanceId,error:String(error?.message||'导入未完成。')}).catch?.(()=>{});
      }finally{this.aiImporting.delete(task.taskId);}
    }

    trapDialogFocus(dialog,event){
      if(event.key==='Escape'){
        event.preventDefault();
        if(dialog.id==='ai-mindmap-dialog')this.closeAIMindmapDialog();
        else if(dialog.id==='mermaid-dialog')this.closeMermaidDialog();
        else if(dialog.id==='clear-dialog')this.closeClearDialog();
        else if(dialog.id==='storage-dialog')this.closeStorageDialog();
        else if(dialog.id==='search-dialog')this.closeSearchDialog();
        else{dialog.hidden=true;this.container.focus({preventScroll:true});}
        return;
      }
      if(event.key!=='Tab')return;
      const items=$$('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',dialog).filter(el=>el.offsetParent!==null);
      if(!items.length)return;
      const first=items[0],last=items.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }

    closePopovers(){for(const p of $$('.popover')){if(p.id!=='style-popover')p.hidden=true;}this.contextMindNode=null;}

    setStyle(kind,value,button,selector){
      if(kind==='color'){
        this.currentColor=value;
        if(this.currentFill&&this.currentFill!=='none')this.currentFillColor=value;
        else if(this.currentStroke!=='none')this.currentStrokeColor=value;
        else this.currentFillColor=value;
      }
      if(kind==='size'){this.currentSize=value;this.syncSizeLevelUI?.(value);}if(kind==='dash')this.currentDash=value;if(kind==='fill')this.currentFill=value;if(kind==='stroke')this.currentStroke=value;
      if(button)$$(selector).forEach(x=>x.classList.toggle('active',x===button));else if(kind==='color')$$('.color-dot').forEach(x=>x.classList.remove('active'));
      const geoTypes=new Set(['path','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']),strokeOnlyTypes=new Set(['line','arrow']),targets=this.getSelectedElements();let changed=false;
      for(const el of targets){
        if(kind==='stroke'&&!geoTypes.has(el.type))continue;if(kind==='size'&&el.type==='mindnode')continue;
        if(kind==='color'){
          if(geoTypes.has(el.type)||el.type==='draw'){
            const hasFill=el.fill&&el.fill!=='none',hasStroke=el.stroke!=='none';
            if(hasFill){if(hasStroke&&!el.strokeColor)el.strokeColor=el.color||this.currentStrokeColor||this.currentColor;el.fillColor=value;el.color=value;}
            else{el.strokeColor=value;el.color=value;}
          }else if(strokeOnlyTypes.has(el.type)){el.strokeColor=value;el.color=value;}
          else el.color=value;
        }else{el[kind]=value;if(kind==='fill'&&value!=='none')el.fillOpacity=1;}
        changed=true;
      }
      if(changed){this.commit();this.render();}
    }
    setNoteBackgroundColor(value){
      const notes=this.getSelectedElements().filter(el=>el.type==='note');if(!notes.length)return false;
      for(const note of notes)note.bgColor=value;
      const editor=$('.note-text-editor');if(editor&&notes.length===1)editor.style.background=value;
      this.commit();this.render();return true;
    }

    setStrokeColor(value){
      this.currentStrokeColor=value;let changed=false;
      const allowed=new Set(['path','draw','line','arrow','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']);
      for(const el of this.getSelectedElements())if(allowed.has(el.type)){if(!el.fillColor)el.fillColor=el.color||this.currentFillColor||this.currentColor;el.strokeColor=value;changed=true;}
      if(changed)this.commit();this.render();
    }

    usesFillOpacity(el){return !!el&&['path','draw','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow'].includes(el.type)&&el.fill&&el.fill!=='none';}
    elementOpacityValue(el){return this.usesFillOpacity(el)?clamp(el.fillOpacity==null?1:Number(el.fillOpacity),0,1):clamp(el.opacity==null?1:Number(el.opacity),0,1);}
    setElementOpacityValue(el,value){if(this.usesFillOpacity(el)){el.opacity=1;el.fillOpacity=value;}else el.opacity=value;}
    syncOpacityUI(){
      const allowed=new Set(['image','path','draw','highlight','line','arrow','rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow']),items=this.getSelectedElements().filter(el=>allowed.has(el.type)),values=[...new Set(items.map(el=>Math.round(this.elementOpacityValue(el)*100)))],mixed=values.length>1,value=mixed?Math.round(this.currentOpacity*100):(values[0]??Math.round(this.currentOpacity*100));
      const slider=$('#opacity-slider'),number=$('#opacity-number'),output=$('#opacity-output'),hint=$('#opacity-hint');if(slider)slider.value=value;if(number)number.value=value;if(output)output.textContent=mixed?'混合':`${value}%`;if(hint)hint.textContent=mixed?'当前选择包含不同不透明度，调整后会统一。':'';
    }

    requestClearBoard(){this.closePopovers();if(!this.elements.length){this.toast('当前画板已经是空的。');return;}$('#clear-dialog-text').textContent=`这会删除当前画板中的 ${this.elements.length} 个元素。清空后仍可使用撤销恢复。`;$('#clear-dialog').hidden=false;setTimeout(()=>$('#clear-confirm').focus(),0);}
    closeClearDialog(){$('#clear-dialog').hidden=true;this.container.focus({preventScroll:true});}
    confirmClearBoard(){if(!this.elements.length){this.closeClearDialog();return;}this.elements=[];this.groups=[];this.currentElement=null;this.clearSelection();this.commit();this.render();this.closeClearDialog();this.toast('画板已清空，可用撤销恢复。');}

    requestClearStorage(){
      this.closePopovers();if(this.backgroundRemovalInProgress||this.watermarkRemovalInProgress||this.editingBusy){this.toast('请等待图片处理完成后再清理画板数据。');return;}$('#storage-dialog').hidden=false;setTimeout(()=>$('#storage-confirm').focus(),0);
    }
    closeStorageDialog(){$('#storage-dialog').hidden=true;this.container.focus({preventScroll:true});}
    async confirmClearStorage(){
      if(this.backgroundRemovalInProgress||this.watermarkRemovalInProgress||this.editingBusy){this.toast('请等待图片处理完成后再清理画板数据。');return;}
      const confirmButton=$('#storage-confirm');confirmButton.disabled=true;
      try{
        this.cancelImageCrop();this.cancelWatermarkRemoval();this.penDraft=null;this.penDrag=null;this.penEdit=null;this.rotationDrag=null;
        clearTimeout(this.saveTimer);this.dirty=false;await this.saveQueue.catch(()=>{});await this.store.withLock('documents',()=>this.store.clearDrawingData());
        const id=`f${newId().slice(1)}`,now=Date.now(),document=this.blankDocument();
        this.fileIndex={current:id,files:[{id,name:'Untitled',updatedAt:now}]};this.currentFileId=id;this.documentRevision=0;this.elements=[];this.groups=[];this.aiTaskReceipts=new Map();this.aiBoardEpoch++;this.currentElement=null;this.scale=DEFAULT_ZOOM;this.offsetX=0;this.offsetY=0;
        this.imageCache.clear();this.spatialIndex.clear();this.spatialDirty=true;this.gridRenderKey='';this.saveQueue=Promise.resolve();
        this.openCvSandbox?.remove();this.openCvSandbox=null;this.openCvSandboxReadyPromise=null;
        this.clearSelection();this.resetHistory();$('#file-name').value='Untitled';this.sizeFileName();this.updateZoomUI();
        await this.storageSet({[this.INDEX_KEY]:this.fileIndex,[this.fileKey(id)]:document});await this.syncExportDirectoryUI();this.closeStorageDialog();this.render();this.toast('画板数据已清理，偏好和导出目录已保留。');
      }catch(error){console.error('Quickdraw clear storage failed',error);this.toast('清除本地存储失败。');}
      finally{confirmButton.disabled=false;}
    }

    syncGridUI(){$$('#grid-control button').forEach(b=>b.classList.toggle('active',b.dataset.grid===this.gridType));}
    syncPreferenceUI(){$$('#snap-control button').forEach(b=>b.classList.toggle('active',(b.dataset.enabled==='true')===this.snapToGrid));}
    applyTheme(){this.app.dataset.theme=this.theme;$$('#theme-control button').forEach(b=>b.classList.toggle('active',b.dataset.theme===this.theme));}

    toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>t.hidden=true,2600);}

    // ---------- export ----------
    xmlEscape(value) { return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;'); }
    svgNum(n) { return Number.isFinite(Number(n))?Number(n).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1'):'0'; }
    svgDash(el) { return el.dash==='dashed'?'8 16':el.dash==='dotted'?'1 11':''; }
    patternId(color){return`qd-hatch-${QDCore.hashString(String(color||this.currentColor))}`;}

    canvasGradient(ctx,gradient,bounds){
      if(!gradient?.stops?.length||!bounds)return null;
      const b=bounds,units=gradient.units==='userSpaceOnUse',coords=gradient.coords||{};
      const value=(key,axis,def)=>{
        const raw=String(coords[key]??def),percent=raw.endsWith('%'),num=Number(raw.replace(/%$/,''));
        if(!Number.isFinite(num))return axis==='x'?b.x+b.w/2:b.y+b.h/2;
        const origin=axis==='x'?b.x:b.y,extent=axis==='x'?b.w:b.h;
        return units&&!percent?num:origin+extent*(percent?num/100:num);
      };
      try{
        let fill;
        if(gradient.kind==='lineargradient'){
          fill=ctx.createLinearGradient(value('x1','x','0%'),value('y1','y','0%'),value('x2','x','100%'),value('y2','y','0%'));
        }else if(gradient.kind==='radialgradient'){
          const x=value('cx','x','50%'),y=value('cy','y','50%'),fx=value('fx','x','50%'),fy=value('fy','y','50%'),raw=String(coords.r??'50%');
          const r=Number(raw.replace(/%$/,'')),radius=raw.endsWith('%')?Math.max(b.w,b.h)*r/100:units?r:Math.max(b.w,b.h)*r;
          fill=ctx.createRadialGradient(fx,fy,0,x,y,Math.max(.001,radius));
        }else return null;
        for(const stop of gradient.stops)fill.addColorStop(clamp(Number(stop.offset),0,1),stop.color||'#000000');
        return fill;
      }catch{return null;}
    }
    svgGradientReference(el,kind){
      const gradient=kind==='fill'?el.fillGradient:el.strokeGradient;
      if(!gradient?.stops?.length||!this.svgGradientDefs)return null;
      const id=`qd-gradient-${QDCore.hashString(el.id)}-${kind}`,esc=v=>this.xmlEscape(v),attr=gradient.coords||{};
      const radial=gradient.kind==='radialgradient',tag=radial?'radialGradient':'linearGradient';
      const names=radial?['cx','cy','r','fx','fy']:['x1','y1','x2','y2'];
      const attributes=names.map(name=>attr[name]!=null?` ${name}="${esc(String(attr[name]))}"`:'').join('');
      const stops=gradient.stops.map(stop=>`<stop offset="${this.svgNum(clamp(Number(stop.offset),0,1)*100)}%" stop-color="${esc(stop.color||'#000000')}" stop-opacity="${this.svgNum(clamp(Number(stop.opacity??1),0,1))}"/>`).join('');
      this.svgGradientDefs.set(id,`<${tag} id="${id}" gradientUnits="${gradient.units==='userSpaceOnUse'?'userSpaceOnUse':'objectBoundingBox'}"${attributes}>${stops}</${tag}>`);
      return `url(#${id})`;
    }

    svgShapeMarkup(el) {
      const n=v=>this.svgNum(v), esc=v=>this.xmlEscape(v);
      const x1=Math.min(el.x,el.x+(el.w||0)), y1=Math.min(el.y,el.y+(el.h||0)), w=Math.abs(el.w||0), h=Math.abs(el.h||0), cx=x1+w/2,cy=y1+h/2;
      const color=el.color||this.currentColor,fillColor=el.fillColor||color,strokeColor=el.strokeColor||color,stroke=el.stroke==='none'?'none':strokeColor,dash=this.svgDash(el);
      const strokeAttrs=`stroke="${esc(stroke)}" stroke-opacity="${n(el.strokeOpacity==null?1:clamp(Number(el.strokeOpacity),0,1))}" stroke-width="${n(el.size||2)}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}`;
      let fill='none',fillOpacity='1';
      if(el.fill==='solid'){fill=fillColor;fillOpacity=n(el.fillOpacity==null?1:clamp(Number(el.fillOpacity),0,1));}else if(el.fill==='pattern')fill=`url(#${this.patternId(fillColor)})`;
      const attrs=`fill="${esc(fill)}" fill-opacity="${fillOpacity}" ${strokeAttrs}`;
      if(el.type==='rect')return `<rect x="${n(x1)}" y="${n(y1)}" width="${n(w)}" height="${n(h)}" ${attrs}/>`;
      if(el.type==='roundrect')return `<rect x="${n(x1)}" y="${n(y1)}" width="${n(w)}" height="${n(h)}" rx="${n(this.roundedCornerRadius(el))}" ${attrs}/>`;
      if(el.type==='ellipse')return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(w/2)}" ry="${n(h/2)}" ${attrs}/>`;
      if(el.type==='speechbubble'||el.type==='downarrow'){
        const d=this.shapePathCommands(el).map(([cmd,...points])=>[cmd,...points.map(n)].join(' ')).join(' ');
        return `<path d="${d}" ${attrs}/>`;
      }
      let d='';
      if(el.type==='triangle')d=`M ${n(cx)} ${n(y1)} L ${n(x1+w)} ${n(y1+h)} L ${n(x1)} ${n(y1+h)} Z`;
      else if(el.type==='diamond')d=`M ${n(cx)} ${n(y1)} L ${n(x1+w)} ${n(cy)} L ${n(cx)} ${n(y1+h)} L ${n(x1)} ${n(cy)} Z`;
      else if(el.type==='hexagon')d=`M ${n(x1+w*.25)} ${n(y1)} L ${n(x1+w*.75)} ${n(y1)} L ${n(x1+w)} ${n(cy)} L ${n(x1+w*.75)} ${n(y1+h)} L ${n(x1+w*.25)} ${n(y1+h)} L ${n(x1)} ${n(cy)} Z`;
      else if(el.type==='star'){
        const pts=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?.45:1;pts.push(`${n(cx+Math.cos(a)*w/2*r)},${n(cy+Math.sin(a)*h/2*r)}`);}return `<polygon points="${pts.join(' ')}" ${attrs}/>`;
      }else if(el.type==='cloud')d=`M ${n(x1+w*.18)} ${n(y1+h*.78)} C ${n(x1-w*.04)} ${n(y1+h*.78)},${n(x1-w*.04)} ${n(y1+h*.45)},${n(x1+w*.22)} ${n(y1+h*.45)} C ${n(x1+w*.25)} ${n(y1+h*.16)},${n(x1+w*.60)} ${n(y1+h*.08)},${n(x1+w*.72)} ${n(y1+h*.36)} C ${n(x1+w*1.04)} ${n(y1+h*.31)},${n(x1+w*1.10)} ${n(y1+h*.73)},${n(x1+w*.82)} ${n(y1+h*.78)} Z`;
      return `<path d="${d}" ${attrs}/>`;
    }

    svgTextMarkup(el) {
      const n=v=>this.svgNum(v),esc=v=>this.xmlEscape(v),fs=el.fontSize||18,color=el.color||this.currentColor,layout=this.measureTextLayout(el,this.ctx);
      return `<text fill="${esc(color)}" font-size="${n(fs)}" font-family="system-ui,Segoe UI,Arial,sans-serif" letter-spacing="${n(layout.letterSpacing)}" dominant-baseline="alphabetic">${layout.rows.map((row,i)=>`<tspan x="${n(el.x+row.left)}" y="${n(el.y+i*layout.lineHeight+row.ascent)}">${esc(row.text||' ')}</tspan>`).join('')}</text>`;
    }
    svgMarkdownNoteMarkup(el){
      const n=v=>this.svgNum(v),esc=v=>this.xmlEscape(v),w=el.w||180,h=el.h||130,bg=el.bgColor||(this.theme==='dark'?'#6f5b20':'#fff0a6'),fg=el.color||(this.theme==='dark'?'#fff8dc':'#2b261d'),align=el.textAlign||'left',valign=el.verticalAlign||'top';
      const rows=this.markdownNoteRows(this.ctx,el),total=rows.reduce((sum,row)=>sum+row.height,0),top=el.y+12,bottom=el.y+h-12;let y=valign==='bottom'?Math.max(top,bottom-total):valign==='middle'?Math.max(top,el.y+(h-total)/2):top,markup='';
      for(const row of rows){if(y+row.height>bottom+1)break;const x=align==='center'?el.x+w/2-row.width/2:align==='right'?el.x+w-12-row.width:el.x+12;markup+=`<text x="${n(x)}" y="${n(y)}" fill="${esc(fg)}" font-size="${n(row.size)}" font-family="system-ui,Segoe UI,Arial,sans-serif" dominant-baseline="text-before-edge">${row.segments.map((segment,index)=>`<tspan${index?'' : ` x="${n(x)}"`} font-weight="${segment.bold?700:row.weight}" font-style="${segment.italic?'italic':'normal'}" font-family="${segment.code?'ui-monospace,Consolas,monospace':'system-ui,Segoe UI,Arial,sans-serif'}" fill="${segment.link?'#2f6fed':esc(fg)}">${esc(segment.text||' ')}</tspan>`).join('')}</text>`;y+=row.height;}
      return`<g><rect x="${n(el.x)}" y="${n(el.y)}" width="${n(w)}" height="${n(h)}" rx="6" fill="${esc(bg)}"/>${markup}</g>`;
    }
    svgMindConnectionsMarkup(items=this.elements) {
      const n=v=>this.svgNum(v),esc=v=>this.xmlEscape(v),out=[],paper=this.themePaperColor();
      for(const edge of items){
        if(edge.type!=='mindedge'||!this.isElementVisible(edge))continue;const pts=this.mindEdgeSamplePoints(edge);if(pts.length<2)continue;const stroke=edge.color||(this.theme==='dark'?'#9aa3ad':'#7d8794'),d=pts.map((p,i)=>`${i?'L':'M'} ${n(p.x)} ${n(p.y)}`).join(' ');
        out.push(`<path d="${d}" fill="none" stroke="${esc(stroke)}" stroke-width="${n(edge.size||1.6)}" stroke-linecap="round" stroke-linejoin="round"${edge.dashed?' stroke-dasharray="6 5"':''}/>`);
        if(edge.arrow){let i=pts.length-2;while(i>0&&Math.hypot(pts.at(-1).x-pts[i].x,pts.at(-1).y-pts[i].y)<.01)i--;const a=pts[i],b=pts.at(-1),ang=Math.atan2(b.y-a.y,b.x-a.x),len=10,a1={x:b.x-len*Math.cos(ang-.55),y:b.y-len*Math.sin(ang-.55)},a2={x:b.x-len*Math.cos(ang+.55),y:b.y-len*Math.sin(ang+.55)};out.push(`<path d="M ${n(a1.x)} ${n(a1.y)} L ${n(b.x)} ${n(b.y)} L ${n(a2.x)} ${n(a2.y)}" fill="none" stroke="${esc(stroke)}" stroke-width="${n(edge.size||1.6)}" stroke-linecap="round" stroke-linejoin="round"/>`);}
        if(edge.label){const q=this.mindEdgeLabelPoint(edge,pts),text=String(edge.label),w=Math.max(22,text.length*12+10),h=20;out.push(`<rect x="${n(q.x-w/2)}" y="${n(q.y-h/2)}" width="${n(w)}" height="${n(h)}" rx="4" fill="${paper}"/><text x="${n(q.x)}" y="${n(q.y)}" text-anchor="middle" dominant-baseline="middle" fill="${this.theme==='dark'?'#e5e7eb':'#4b5563'}" font-size="12" font-family="Arial,Helvetica,sans-serif">${esc(text)}</text>`);}
      }
      return out.join('');
    }

    svgElementMarkup(el) {
      const markup=this.svgRawElementMarkup(el);
      const attrs=[];if(el.transform)attrs.push(`transform="matrix(${el.transform.map(v=>this.svgNum(v)).join(' ')})"`);const opacity=clamp(el.opacity==null?1:Number(el.opacity),0,1);if(opacity!==1)attrs.push(`opacity="${this.svgNum(opacity)}"`);return attrs.length?`<g ${attrs.join(' ')}>${markup}</g>`:markup;
    }

    svgRawElementMarkup(el) {
      if(el.type==='path')return this.svgVectorPath(el);
      const n=v=>this.svgNum(v),esc=v=>this.xmlEscape(v),color=el.color||this.currentColor,dash=this.svgDash(el),dashAttr=dash?` stroke-dasharray="${dash}"`:'';
      if(el.type==='draw'||el.type==='highlight'){
        const pts=el.points||[];if(!pts.length)return '';
        if(pts.length===1)return `<circle cx="${n(pts[0].x)}" cy="${n(pts[0].y)}" r="${n(el.type==='highlight'?(el.size||4)*2:(el.size||4)/2)}" fill="${esc(color)}" opacity="${el.type==='highlight'?'.28':'1'}"/>`;
        if(el.type==='highlight')return `<polyline points="${pts.map(point=>`${n(point.x)},${n(point.y)}`).join(' ')}" fill="none" stroke="${esc(color)}" stroke-width="${n((el.size||4)*4)}" stroke-linecap="round" stroke-linejoin="round" opacity=".28"/>`;
        const closed=el.type==='draw'&&el.fill&&el.fill!=='none'&&this.isClosedFreehand(el),path=closed?`<path d="${pts.map((point,index)=>`${index?'L':'M'} ${n(point.x)} ${n(point.y)}`).join(' ')} Z" fill="${el.fill==='pattern'?`url(#${this.patternId(color)})`:esc(color)}" fill-opacity="${n(el.fillOpacity==null?1:clamp(Number(el.fillOpacity),0,1))}" stroke="none"/>`:'';
        const pressure=p=>Number.isFinite(Number(p?.pressure))?Number(p.pressure):.5;
        const uniform=pts.every(p=>Math.abs(pressure(p)-pressure(pts[0]))<.02);
        let strokes='';
        if(uniform){
          const segments=[`M ${n(pts[0].x)} ${n(pts[0].y)}`];
          for(let i=1;i<pts.length-1;i++)segments.push(`Q ${n(pts[i].x)} ${n(pts[i].y)} ${n((pts[i].x+pts[i+1].x)/2)} ${n((pts[i].y+pts[i+1].y)/2)}`);
          segments.push(`L ${n(pts.at(-1).x)} ${n(pts.at(-1).y)}`);
          strokes=`<path d="${segments.join(' ')}" fill="none" stroke="${esc(color)}" stroke-width="${n((el.size||4)*(.65+pressure(pts[0])*.7))}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }else{
          let start=0;const runs=[];
          while(start<pts.length-1){
            const base=pressure(pts[start+1]);let end=start+1;
            while(end<pts.length-1&&Math.abs(pressure(pts[end+1])-base)<.04)end++;
            const d=[`M ${n(pts[start].x)} ${n(pts[start].y)}`];
            for(let i=start+1;i<=end;i++)d.push(`L ${n(pts[i].x)} ${n(pts[i].y)}`);
            runs.push(`<path d="${d.join(' ')}" fill="none" stroke="${esc(color)}" stroke-width="${n((el.size||4)*(.65+base*.7))}" stroke-linecap="round" stroke-linejoin="round"/>`);
            start=end;
          }
          strokes=runs.join('');
        }
        const closing=closed?`<line x1="${n(pts.at(-1).x)}" y1="${n(pts.at(-1).y)}" x2="${n(pts[0].x)}" y2="${n(pts[0].y)}" stroke="${esc(color)}" stroke-width="${n(el.size||4)}" stroke-linecap="round"/>`:'';return path+strokes+closing;
      }
      if(el.type==='line'||el.type==='arrow'){
        const ex=el.x+(el.w||0),ey=el.y+(el.h||0);if(el.type==='line')return `<line x1="${n(el.x)}" y1="${n(el.y)}" x2="${n(ex)}" y2="${n(ey)}" stroke="${esc(color)}" stroke-width="${n(el.size||4)}" stroke-linecap="round"${dashAttr}/>`;
        const g=this.arrowGeometry(el),base=Math.abs(el.bend||0)>.01?`<path d="M ${n(el.x)} ${n(el.y)} Q ${n(g.cx)} ${n(g.cy)} ${n(ex)} ${n(ey)}" fill="none" stroke="${esc(color)}" stroke-width="${n(el.size||4)}" stroke-linecap="round"${dashAttr}/>`:`<line x1="${n(el.x)}" y1="${n(el.y)}" x2="${n(ex)}" y2="${n(ey)}" stroke="${esc(color)}" stroke-width="${n(el.size||4)}" stroke-linecap="round"${dashAttr}/>`;
        const [a1,a2]=this.arrowHeadPoints(el);
        return base+`<path d="M ${n(a1.x)} ${n(a1.y)} L ${n(ex)} ${n(ey)} L ${n(a2.x)} ${n(a2.y)}" fill="none" stroke="${esc(color)}" stroke-width="${n(el.size||4)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      if(el.type==='boundary'){
        const x=Math.min(el.x,el.x+(el.w||0)),y=Math.min(el.y,el.y+(el.h||0)),w=Math.abs(el.w||160),h=Math.abs(el.h||90),r=Math.min(el.cornerRadius||14,w/2,h/2);
        const stroke=el.strokeColor||el.color||(this.theme==='dark'?'#7fb495':'#6b9e78'),fill=el.fillColor||(this.theme==='dark'?'#233329':'#eef6ee'),fillOp=el.fillOpacity==null?(this.theme==='dark'?.22:.35):clamp(Number(el.fillOpacity),0,1);
        const title=el.text?`<text x="${n(x+18)}" y="${n(y+10+(el.fontSize||13)/2)}" dominant-baseline="middle" fill="${esc(el.textColor||stroke)}" font-size="${n(el.fontSize||13)}" font-weight="600" font-family="Arial,Helvetica,sans-serif">${esc(el.text)}</text>`:'';
        return `<g><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${el.fill==='none'?'none':esc(fill)}" fill-opacity="${n(fillOp)}" stroke="${el.stroke==='none'?'none':esc(stroke)}" stroke-width="${n(el.size||1.8)}"${el.dash==='solid'?'':' stroke-dasharray="7 5"'}/>${title}</g>`;
      }
      if(['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow'].includes(el.type))return this.svgShapeMarkup(el);
      if(el.type==='text')return this.svgTextMarkup(el);
      if(el.type==='mindnode'){
        const w=el.w||150,h=el.h||44,fs=el.fontSize||15,isRoot=!el.parentId&&!el.mermaid,bg=el.bgColor||(this.theme==='dark'?(isRoot?'#34302a':'#24211d'):(isRoot?'#fffdf8':'#ffffff')),bgOpacity=el.bgOpacity==null?1:clamp(Number(el.bgOpacity),0,1),stroke=el.color||(this.theme==='dark'?'#d8d3ca':'#5d5952'),fg=el.textColor||(this.theme==='dark'?'#ffffff':'#292722'),shape=el.nodeShape||'rounded';
        if(el.mermaidRole==='state-start')return `<circle cx="${n(el.x+w/2)}" cy="${n(el.y+h/2)}" r="${n(Math.min(w,h)/2)}" fill="${esc(stroke)}"/>`;
        if(el.mermaidRole==='state-end'){
          const r=Math.min(w,h)/2,inner=Math.max(3,r-5);
          return `<g><circle cx="${n(el.x+w/2)}" cy="${n(el.y+h/2)}" r="${n(r)}" fill="${esc(bg)}" stroke="${esc(stroke)}" stroke-width="1.6"/><circle cx="${n(el.x+w/2)}" cy="${n(el.y+h/2)}" r="${n(inner)}" fill="${esc(stroke)}"/></g>`;
        }
        if(el.mermaidType==='class'){
          const rawLines=String(el.text||'').split('\n'),title=rawLines[0]||'',members=rawLines.slice(1),titleH=38,lineH=22;
          const memberMarkup=members.map((line,i)=>`<text x="${n(el.x+12)}" y="${n(el.y+titleH+16+i*lineH)}" fill="${esc(fg)}" font-size="${n(Math.max(12,fs-1))}" font-family="ui-monospace,Consolas,monospace">${esc(line||' ')}</text>`).join('');
          return `<g><rect x="${n(el.x)}" y="${n(el.y)}" width="${n(w)}" height="${n(h)}" rx="4" fill="${esc(bg)}" fill-opacity="${n(Number.isFinite(bgOpacity)?bgOpacity:1)}" stroke="${esc(stroke)}" stroke-width="1.35"/>${members.length?`<line x1="${n(el.x)}" y1="${n(el.y+titleH)}" x2="${n(el.x+w)}" y2="${n(el.y+titleH)}" stroke="${esc(stroke)}" stroke-width="1.1"/>`:''}<text x="${n(el.x+w/2)}" y="${n(el.y+titleH/2)}" text-anchor="middle" dominant-baseline="middle" fill="${esc(fg)}" font-size="${n(fs)}" font-weight="600" font-family="Arial,Helvetica,sans-serif">${esc(title||' ')}</text>${memberMarkup}</g>`;
        }
        const hasImg=!!el.imageAssetId,imgH=hasImg?Math.min(Math.max(40,el.imageHeight||92),Math.max(40,h-34)):0;
        const bv=globalThis.QDMindmap?.badgeVisual?.(el.badge),badgePad=bv?24:0;
        const textTop=el.y+(hasImg?imgH+10:0),textH=Math.max(24,h-(hasImg?imgH+10:0)),textCenterY=textTop+textH/2,textCenterX=el.x+badgePad/2+w/2;
        this.ctx.save();this.ctx.font=`${isRoot?(el.plainMind?700:600):500} ${fs}px ui-sans-serif,system-ui,sans-serif`;const lines=this.getMindNodeLines(this.ctx,el.text||'',Math.max(36,w-(shape==='diamond'?42:20)-badgePad));this.ctx.restore();const lh=fs*1.3,start=textCenterY-(lines.length-1)*lh/2;
        let nodeMarkup='';
        if(!el.plainMind){
          if(shape==='diamond')nodeMarkup=`<path d="M ${n(el.x+w/2)} ${n(el.y)} L ${n(el.x+w)} ${n(el.y+h/2)} L ${n(el.x+w/2)} ${n(el.y+h)} L ${n(el.x)} ${n(el.y+h/2)} Z" fill="${esc(bg)}" fill-opacity="${n(Number.isFinite(bgOpacity)?bgOpacity:1)}" stroke="${esc(stroke)}" stroke-width="${isRoot?'2':'1.35'}"/>`;
          else if(shape==='ellipse')nodeMarkup=`<ellipse cx="${n(el.x+w/2)}" cy="${n(el.y+h/2)}" rx="${n(w/2)}" ry="${n(h/2)}" fill="${esc(bg)}" fill-opacity="${n(Number.isFinite(bgOpacity)?bgOpacity:1)}" stroke="${esc(stroke)}" stroke-width="${isRoot?'2':'1.35'}"/>`;
          else nodeMarkup=`<rect x="${n(el.x)}" y="${n(el.y)}" width="${n(w)}" height="${n(h)}" rx="${n(shape==='pill'?h/2:shape==='rect'?4:Math.min(10,h/2))}" fill="${esc(bg)}" fill-opacity="${n(Number.isFinite(bgOpacity)?bgOpacity:1)}" stroke="${esc(stroke)}" stroke-width="${isRoot?'2':'1.35'}"/>`;
        }
        const imgSrc=hasImg?this.exportAssetData?.get(el.imageAssetId):null;
        const imgMarkup=imgSrc?`<image href="${esc(imgSrc)}" x="${n(el.x+8)}" y="${n(el.y+8)}" width="${n(Math.max(24,w-16))}" height="${n(imgH)}" preserveAspectRatio="xMidYMid meet"/>`:'';
        let badgeMarkup='';
        if(bv){
          const bx=el.x+18,by=textCenterY;
          if(bv.kind==='pill')badgeMarkup=`<circle cx="${n(bx)}" cy="${n(by)}" r="8.5" fill="${esc(bv.bg)}"/><text x="${n(bx)}" y="${n(by+.5)}" text-anchor="middle" dominant-baseline="middle" fill="${esc(bv.fg)}" font-size="11" font-weight="700" font-family="Arial,Helvetica,sans-serif">${esc(bv.text)}</text>`;
          else if(bv.kind==='dot')badgeMarkup=`<circle cx="${n(bx)}" cy="${n(by)}" r="5.5" fill="${esc(bv.color)}"/>`;
          else badgeMarkup=`<text x="${n(bx)}" y="${n(by+.5)}" text-anchor="middle" dominant-baseline="middle" font-size="14">${esc(bv.text)}</text>`;
        }
        return `<g>${nodeMarkup}${imgMarkup}${badgeMarkup}<text text-anchor="middle" dominant-baseline="middle" fill="${esc(fg)}" font-size="${n(fs)}" font-weight="${isRoot?(el.plainMind?'700':'600'):'500'}" font-family="Arial,Helvetica,sans-serif">${lines.map((line,i)=>`<tspan x="${n(textCenterX)}" y="${n(start+i*lh)}">${esc(line||' ')}</tspan>`).join('')}</text></g>`;
      }
      if(el.type==='note'){
        return this.svgMarkdownNoteMarkup(el);
      }
      if(el.type==='image'){const source=this.exportAssetData?.get(el.assetId)||el.src;if(source)return `<image href="${esc(source)}" x="${n(el.x)}" y="${n(el.y)}" width="${n(el.w)}" height="${n(el.h)}" preserveAspectRatio="none"/>`;}
      return '';
    }

    async createSVGDocument(transparent=false,requested=null) {
      const items=this.exportElementsFor(requested);if(requested&&!items.length)throw new Error('empty-export');
      await this.waitForImages(items);
      this.exportAssetData=new Map();for(const assetId of new Set(items.flatMap(item=>[item.type==='image'?item.assetId:null,item.imageAssetId]).filter(Boolean))){const asset=await this.store.getAsset(assetId);if(!asset?.blob)throw new Error('missing-export-asset');this.exportAssetData.set(assetId,await this.store.blobToDataUrl(asset.blob));}
      const b=this.getElementsBBox(items)||{x:(-this.offsetX)/this.scale,y:(-this.offsetY)/this.scale,w:this.width/this.scale,h:this.height/this.scale},pad=0,x=b.x-pad,y=b.y-pad,w=Math.max(1,b.w+pad*2),h=Math.max(1,b.h+pad*2),paper=this.themePaperColor();
      this.svgGradientDefs=new Map();
      const body=items.filter(el=>el.type==='boundary').map(el=>this.svgElementMarkup(el)).join('')+this.svgMindConnectionsMarkup(items)+items.filter(el=>el.type!=='boundary'&&el.type!=='mindedge').map(el=>this.svgElementMarkup(el)).join('');
      const patternColors=[...new Set(items.filter(el=>el.fill==='pattern').map(el=>el.fillColor||el.color||this.currentColor))],defs=`<defs><style>.qd-fixed-stroke{vector-effect:non-scaling-stroke}</style>${patternColors.map(color=>`<pattern id="${this.patternId(color)}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="${this.xmlEscape(color)}" stroke-width="1.2" opacity=".35"/></pattern>`).join('')}${[...this.svgGradientDefs.values()].join('')}</defs>`;
      const background=transparent?'':`<rect x="${this.svgNum(x)}" y="${this.svgNum(y)}" width="${this.svgNum(w)}" height="${this.svgNum(h)}" fill="${paper}"/>`;
      return {svg:`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${this.svgNum(w)}" height="${this.svgNum(h)}" viewBox="${this.svgNum(x)} ${this.svgNum(y)} ${this.svgNum(w)} ${this.svgNum(h)}">${defs}${background}${body}</svg>`,width:w,height:h};
    }

    async downloadBlob(blob,filename) {
      const safeName=QDCore.safeFilename(filename),directory=await this.getExportDirectory();
      if(directory){
        try{
          let permission=await directory.queryPermission({mode:'readwrite'});
          if(permission==='prompt'&&navigator.userActivation?.isActive)permission=await directory.requestPermission({mode:'readwrite'});
          if(permission==='granted'){const file=await directory.getFileHandle(safeName,{create:true}),writable=await file.createWritable();await writable.write(blob);await writable.close();return;}
        }catch(error){console.warn('Quickdraw direct directory export failed',error);}
      }
      const url=URL.createObjectURL(blob);
      try{if(globalThis.chrome?.downloads){await chrome.downloads.download({url,filename:safeName,saveAs:false});setTimeout(()=>URL.revokeObjectURL(url),30000);return;}const a=document.createElement('a');a.href=url;a.download=safeName;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{URL.revokeObjectURL(url);throw new Error('download');}
    }

    exportBaseName() { const file=this.fileIndex?.files?.find(f=>f.id===this.currentFileId);return (file?.name||'Quickdraw').replace(/[\\/:*?"<>|]/g,'_'); }

    async exportSVG() {
      try{const {svg}=await this.createSVGDocument(true,null);await this.downloadBlob(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),`${this.exportBaseName()}.svg`);this.toast('完整画板 SVG 已导出。');}catch(error){console.error(error);this.toast(error?.message==='export-image-timeout'||error?.message==='missing-export-asset'?'图片资源尚未就绪，已取消导出。':'SVG 导出失败。');}
    }

    /* PDF export removed
      try{
        const data=await this.createSVGDocument(false);
        if(globalThis.chrome?.storage?.local&&globalThis.chrome?.tabs?.create){
          const exportId=crypto.randomUUID(),key=`quickdraw_pdf_export:${exportId}`;
          await chrome.storage.local.set({[key]:{...data,title:this.exportBaseName(),createdAt:Date.now()}});
          await chrome.tabs.create({url:`${chrome.runtime.getURL('print.html')}?export=${encodeURIComponent(exportId)}`});
          this.toast('已打开矢量打印页；在打印窗口选择“另存为 PDF”。');
        }else{
          const html=`<!doctype html><meta charset="utf-8"><title>${this.xmlEscape(this.exportBaseName())}</title><style>@page{size:${data.width}px ${data.height}px;margin:0}html,body{margin:0;padding:0}svg{display:block;width:${data.width}px;height:${data.height}px}</style>${data.svg}<script>setTimeout(()=>print(),250)<\\/script>`;
          const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),60000);
        }
      }catch{this.toast('PDF 矢量导出失败。');}
    */

    exportElementsFor(requested=null){
      if(!requested)return this.elements.filter(el=>this.isElementVisible(el));
      const source=requested.filter(el=>this.elements.includes(el)&&this.isElementVisible(el)),ids=new Set(source.map(el=>el.id));
      for(const edge of this.elements)if(edge.type==='mindedge'&&this.isElementVisible(edge)&&(ids.has(edge.id)||(ids.has(edge.fromId)&&ids.has(edge.toId)))&&!ids.has(edge.id)){ids.add(edge.id);}
      return this.elements.filter(el=>ids.has(el.id));
    }

    async waitForImages(items=this.elements){const targets=items.flatMap(e=>e.type==='image'?[e]:(e.imageAssetId?[{assetId:e.imageAssetId}]:[]));await Promise.all(targets.map(e=>new Promise((resolve,reject)=>{const img=this.getCachedImage(e);if(img?.complete&&img.naturalWidth)return resolve();if(!img||img.dataset?.failed==='true')return reject(new Error('missing-export-asset'));let settled=false;const finish=error=>{if(settled)return;settled=true;clearTimeout(timer);img.removeEventListener('load',loaded);img.removeEventListener('error',failed);error?reject(error):resolve();},loaded=()=>img.naturalWidth?finish():finish(new Error('missing-export-asset')),failed=()=>finish(new Error('missing-export-asset')),timer=setTimeout(()=>finish(new Error('export-image-timeout')),15000);img.addEventListener('load',loaded,{once:true});img.addEventListener('error',failed,{once:true});})));}

    async createPNGBlob(transparent=false,requested=null,padding=0,mime='image/png',quality=undefined,backgroundColor=null){
      const items=this.exportElementsFor(requested);if(!items.length)throw new Error('empty-export');await this.waitForImages(items);this.exporting=true;
      try{
        const b=this.getElementsBBox(items)||{x:-this.offsetX/this.scale,y:-this.offsetY/this.scale,w:this.width/this.scale,h:this.height/this.scale};
        let density=2;
        for(const el of items){
          if(el.type!=='image')continue;
          const img=this.getCachedImage(el),m=QDVector.matrix(el);
          const nw=Number(el.naturalWidth||img?.naturalWidth||0),nh=Number(el.naturalHeight||img?.naturalHeight||0);
          const rw=Math.abs(Number(el.w)||0)*Math.hypot(m[0],m[1]);
          const rh=Math.abs(Number(el.h)||0)*Math.hypot(m[2],m[3]);
          if(rw>0&&rh>0&&nw>0&&nh>0)density=Math.max(density,nw/rw,nh/rh);
        }
        const rawW=Math.max(1,b.w+padding*2),rawH=Math.max(1,b.h+padding*2);
        const maxScale=Math.min(16384/rawW,16384/rawH,Math.sqrt(18_000_000/(rawW*rawH)));
        if(!Number.isFinite(maxScale)||maxScale<0.01)throw new Error('canvas-too-large');
        const scale=Math.min(density,maxScale);
        const width=Math.ceil(rawW*scale),height=Math.ceil(rawH*scale);
        const c=document.createElement('canvas');c.width=width;c.height=height;
        const ctx=c.getContext('2d');if(!ctx)throw new Error('canvas-unavailable');
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        if(!transparent){ctx.fillStyle=backgroundColor||this.themePaperColor();ctx.fillRect(0,0,width,height);}
        ctx.save();ctx.scale(scale,scale);ctx.translate(-b.x+padding,-b.y+padding);
        for(const el of items)if(el.type==='boundary')this.drawElement(ctx,el);
        for(const edge of items)if(edge.type==='mindedge')this.drawMindEdge(ctx,edge,false);
        for(const el of items)if(el.type!=='mindedge'&&el.type!=='boundary')this.drawElement(ctx,el);
        ctx.restore();
        return await new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('image-encode-failed')),mime,quality));
      }finally{this.exporting=false;}
    }

    async exportSelection(format){
      const items=this.getSelectedElements();if(!items.length){this.toast('请先选择要导出的对象。');return;}
      if(format==='pptx')return this.exportPPTX(items);
      if(!['jpg','png','svg'].includes(format))throw new Error('unsupported-export-format');
      const filename=`${this.exportBaseName()}-所选.${format}`;
      try{
        const blob=format==='svg'
          ?new Blob([(await this.createSVGDocument(true,items)).svg],{type:'image/svg+xml;charset=utf-8'})
          :format==='jpg'
            ?await this.createPNGBlob(false,items,0,'image/jpeg',.92,'#ffffff')
            :await this.createPNGBlob(true,items,0);
        await this.downloadBlob(blob,filename);
        this.toast(`所选对象已导出为 ${format.toUpperCase()}。`);
      }
      catch(error){console.error(error);this.toast(error.message==='canvas-too-large'?'导出范围过大，请缩小对象间距后重试。':'所选对象导出失败，请重试。');}
    }

    async exportPNG(transparent=false){try{const blob=await this.createPNGBlob(transparent,null);await this.downloadBlob(blob,`${this.exportBaseName()}.png`);}catch(error){console.error(error);this.toast(error?.message==='canvas-too-large'?'导出超过单边 16384 或 1800 万像素上限，请缩小范围。':(error?.message==='export-image-timeout'||error?.message==='missing-export-asset'?'图片资源尚未就绪，已取消导出。':'PNG 导出失败。'));}}
    async exportJPG(){try{const blob=await this.createPNGBlob(false,null,0,'image/jpeg',.92,this.themePaperColor());await this.downloadBlob(blob,`${this.exportBaseName()}.jpg`);}catch(error){console.error(error);this.toast(error?.message==='canvas-too-large'?'导出超过单边 16384 或 1800 万像素上限，请缩小范围。':(error?.message==='export-image-timeout'||error?.message==='missing-export-asset'?'图片资源尚未就绪，已取消导出。':'JPG 导出失败。'));}}
    async copyPNG(items=null){try{const blob=await this.createPNGBlob(true,items);await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);this.toast(items?'所选对象已复制为 PNG。':'PNG 已复制到剪贴板。');}catch(error){console.error(error);this.toast('无法复制 PNG，请使用下载导出。');}}
    async copySVG(){try{const {svg}=await this.createSVGDocument(true);await navigator.clipboard.writeText(svg);this.toast('SVG 源码已复制到剪贴板。');}catch(error){console.error(error);this.toast('无法复制 SVG。');}}
    async exportPPTX(requested=null){
      if(!globalThis.QDPptxExport?.buildPptxBlob){this.toast('PPTX 导出模块未加载。');return;}
      const items=this.exportElementsFor(requested);
      if(!items.length){this.toast(requested?'请先选择要导出的对象。':'当前画板没有可导出的内容。');return;}
      const filename=requested?`${this.exportBaseName()}-所选.pptx`:`${this.exportBaseName()}.pptx`;
      try{
        const blob=await globalThis.QDPptxExport.buildPptxBlob({
          elements:items,
          theme:this.theme,
          backgroundColor:this.themePaperColor(),
          title:$('#file-name')?.value||'Quickdraw 画板',
          getAsset:assetId=>this.store.getAsset(assetId)
        });
        await this.downloadBlob(blob,filename);
        this.toast(requested?'所选对象已导出为可编辑 PPTX。':'画板已导出为可编辑 PPTX。');
      }catch(error){
        console.error('Quickdraw PPTX export failed',error);
        this.toast('PPTX 导出失败，请重试。');
      }
    }
  }

  Object.assign(QuickdrawBoard.prototype,globalThis.QDEditing);
  globalThis.QDMindmap?.attachBoard?.(QuickdrawBoard.prototype);
  globalThis.QuickdrawBoard=QuickdrawBoard;
  if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>{window.quickdraw=new QuickdrawBoard();});
})();
