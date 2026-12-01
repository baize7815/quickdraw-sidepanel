(() => {
  'use strict';

  if (globalThis.__quickdrawDoubaoContentLoaded) return;
  globalThis.__quickdrawDoubaoContentLoaded = true;

  const active = new Map();
  const rawImageUrls = new Map();
  const rawImageIdentifiers = new Map();
  const oriFallbackUrls = new Map();
  const oriFallbackIdentifiers = new Map();
  const rawUrlKeys = value => {
    try {
      const url = new URL(String(value || ''), globalThis.location?.href);
      const base = `${url.origin}${url.pathname}`;
      const exact = `${base}${url.search}`;
      const keys = exact === base ? [base] : [exact, base];
      const host = url.hostname.toLowerCase();
      const sourcePath = url.pathname.split('~')[0];
      if (sourcePath && (host === 'byteimg.com' || host.endsWith('.byteimg.com'))) keys.push(`byteimg-source:${sourcePath}`);
      return [...new Set(keys)];
    } catch { return []; }
  };
  const rawUrlKey = value => rawUrlKeys(value)[0] || '';
  const rawUrlIdentifiers = value => { try { const url = new URL(String(value || ''), globalThis.location?.href); const result=[]; for(const key of ['image_id','imageId','creation_id','creationId','id']){const id=String(url.searchParams.get(key)||'').trim();if(id.length>=8&&!result.includes(id))result.push(id);} for(const part of url.pathname.split('/')){const id=decodeURIComponent(part).trim();if(id.length>=16&&/^[\w.-]+$/.test(id)&&!result.includes(id))result.push(id);} return result; } catch { return []; } };
  function rememberRaw(map, key, raw) {
    if (!key || !raw) return;
    const values = map.get(key) || new Set();
    values.add(raw);
    map.set(key, values);
  }
  function uniqueRaw(map, key) {
    const values = map.get(key);
    if (!values) return '';
    const entries = (values instanceof Set ? [...values] : [values]).map(v => String(v || '')).filter(Boolean);
    if (!entries.length) return '';
    if (entries.length === 1) return entries[0];
    // Doubao frequently re-signs the exact same generated image during streaming
    // (updating x-expires/rk3s). Return the freshest signed URL when all entries
    // share one underlying imageSourceKey instead of poisoning the lookup.
    const sources = new Set(entries.map(imageSourceKey));
    return sources.size === 1 ? entries.at(-1) : '';
  }
  function rawForAlias(taskId, alias) {
    for (const key of rawUrlKeys(alias)) {
      const raw = uniqueRaw(rawImageUrls, `${taskId}|${key}`);
      if (raw) return raw;
    }
    for (const id of rawUrlIdentifiers(alias)) {
      const raw = uniqueRaw(rawImageIdentifiers, `${taskId}|${id}`);
      if (raw) return raw;
    }
    return '';
  }
  function oriForAlias(taskId, alias) {
    for (const key of rawUrlKeys(alias)) {
      const ori = uniqueRaw(oriFallbackUrls, `${taskId}|${key}`);
      if (ori) return ori;
    }
    for (const id of rawUrlIdentifiers(alias)) {
      const ori = uniqueRaw(oriFallbackIdentifiers, `${taskId}|${id}`);
      if (ori) return ori;
    }
    return '';
  }
  function acceptRawBridgeMessage(record, data) {
    if (!record || !record.rawBridgeToken || data?.bridgeToken !== record.rawBridgeToken || String(data?.taskId || '') !== record.taskId || !Array.isArray(data.pairs)) return false;
    let accepted = false;
    for (const pair of data.pairs.slice(0, 80)) {
      const raw = String(pair?.raw || ''), ori = String(pair?.ori || ''), aliases = Array.isArray(pair?.aliases) ? pair.aliases : [pair?.preview];
      const hasRaw = raw.length <= 2_000 && /^https:\/\//i.test(raw);
      const hasOri = ori.length <= 2_000 && /^https:\/\//i.test(ori);
      if (!hasRaw && !hasOri) continue;
      const allAliases = [...aliases, ...(hasRaw ? [raw] : []), ...(hasOri ? [ori] : [])];
      for (const value of allAliases.slice(0, 14)) {
        const alias = String(value || '');
        if (alias.length > 2_000 || !/^https:\/\//i.test(alias)) continue;
        for (const key of rawUrlKeys(alias)) {
          if (hasRaw) { rememberRaw(rawImageUrls, `${record.taskId}|${key}`, raw); accepted = true; }
          if (hasOri) { rememberRaw(oriFallbackUrls, `${record.taskId}|${key}`, ori); accepted = true; }
        }
        for (const id of rawUrlIdentifiers(alias)) {
          if (hasRaw) rememberRaw(rawImageIdentifiers, `${record.taskId}|${id}`, raw);
          if (hasOri) rememberRaw(oriFallbackIdentifiers, `${record.taskId}|${id}`, ori);
        }
      }
      for (const value of (Array.isArray(pair?.identifiers) ? pair.identifiers : []).slice(0, 12)) {
        const id = String(value || '').trim();
        if (id.length >= 8 && id.length <= 200) {
          if (hasRaw) { rememberRaw(rawImageIdentifiers, `${record.taskId}|${id}`, raw); accepted = true; }
          if (hasOri) { rememberRaw(oriFallbackIdentifiers, `${record.taskId}|${id}`, ori); accepted = true; }
        }
      }
    }
    return accepted;
  }
  globalThis.addEventListener?.('message', event => {
    const data = event?.data;
    if (event.source !== globalThis || event.origin !== globalThis.location?.origin || data?.source !== 'quickdraw-doubao-raw-v1') return;
    const record = active.get(String(data.taskId || ''));
    acceptRawBridgeMessage(record, data);
  });
  function requestRawBridgeReplay(taskId, bridgeToken) {
    if (!bridgeToken) return;
    try { globalThis.postMessage?.({ source: 'quickdraw-doubao-raw-replay-v1', taskId: String(taskId || ''), bridgeToken: String(bridgeToken) }, globalThis.location?.origin || '*'); } catch {}
  }
  const HYDRATE_TIMEOUT = 120_000;
  const UPLOAD_INACTIVITY_TIMEOUT = 180_000;
  const SEND_TIMEOUT = 60_000;
  const REPLY_TIMEOUT = 1_200_000;
  const STABLE_WINDOW = 800;
  const PROMPT_FILL_ATTEMPTS = 4;
  const PROMPT_READBACK_TIMEOUT = 1_000;
  const INCOMPLETE_ATTACHMENT_TIMEOUT = 8_000;
  // 多张结果图同时 base64 内联会让页面渲染进程出现内存尖峰（UTF-16 字符串 +
  // IPC 结构化克隆），大图偶发时可能直接崩掉标签页/浏览器。超过该体积的 HTTPS
  // 图片只回传签名地址，由 service worker 凭主机权限抓取；blob:/data: 地址
  // 无法在页面外恢复，仍必须内联。
  const INLINE_IMAGE_BYTES = 4 * 1024 * 1024;
  const yieldToEventLoop = () => new Promise(resolve => setTimeout(resolve, 0));

  const visible = element => {
    if (!element || element.isConnected === false || element.hidden || element.disabled || element.getAttribute?.('aria-disabled') === 'true') return false;
    const style = globalThis.getComputedStyle?.(element);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return !!(element.offsetParent || element.getClientRects?.().length);
  };

  const textOf = element => String(element?.innerText ?? element?.textContent ?? '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim();

  const isEditableElement = element => {
    const tag = String(element?.tagName || '').toLowerCase();
    const type = String(element?.type || '').toLowerCase();
    return tag === 'textarea' || (tag === 'input' && !/^(?:file|button|submit|image|checkbox|radio|password)$/i.test(type)) || element?.isContentEditable === true || element?.getAttribute?.('contenteditable') === 'true' || element?.getAttribute?.('role') === 'textbox';
  };

  function composerRoot(input = null) {
    if (!input) return document;
    try {
      const nearest = input.closest?.('form,[class*="composer" i],[class*="chat-input" i],[class*="input-area" i],[class*="footer" i]');
      if (nearest) return nearest;
    } catch {}
    let current = input;
    for (let depth = 0; current && depth < 8; depth++, current = current.parentElement) {
      if (current.querySelector?.('button,[role="button"],img')) return current;
    }
    return input.parentElement || document;
  }

  function extractAssistantText(element) {
    // Prefer literal Mermaid code so line breaks survive DOM rendering.
    const codeBlocks = [...(element?.querySelectorAll?.('pre code, pre') || [])];
    const seenBlocks = new Set();
    for (const block of codeBlocks) {
      const target = block.matches?.('code') ? block : (block.querySelector?.('code') || block);
      if (!target || seenBlocks.has(target)) continue;
      seenBlocks.add(target);
      const value = String(target.textContent || '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim();
      if (/^(?:flowchart|graph)\s+(?:TD|TB|BT|LR|RL)\b|^sequenceDiagram\b|^stateDiagram(?:-v2)?\b|^gantt\b|^classDiagram\b/i.test(value)) {
        return `\x60\x60\x60mermaid\n${value}\n\x60\x60\x60`;
      }
    }
    const copy = element.cloneNode?.(true);
    if (!copy) return '';
    for (const selector of ['button', 'svg', 'nav', 'details', '[aria-hidden="true"]', '[aria-label*="copy" i]', '[aria-label*="复制"]', '[data-testid*="copy" i]', '[data-testid*="thinking" i]', '[data-testid*="reason" i]', '[class*="thinking" i]', '[class*="reasoning" i]']) {
      copy.querySelectorAll?.(selector).forEach(node => node.remove());
    }
    // Detached elements have no rendered innerText. Preserve paragraph and <br>
    // boundaries explicitly before reading textContent (plain-text Doubao replies).
    for (const pre of copy.querySelectorAll('pre')) {
      const code = pre.querySelector('code');
      const value = String((code || pre).textContent || '').trim();
      pre.replaceWith(document.createTextNode(`\n\x60\x60\x60mermaid\n${value}\n\x60\x60\x60\n`));
    }
    for (const br of copy.querySelectorAll('br')) br.replaceWith(document.createTextNode('\n'));
    for (const block of copy.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,blockquote')) block.appendChild(document.createTextNode('\n'));
    return String(copy.textContent || '').replace(/\u200b/g, '').trim();
  }

  function hash(value) {
    const text = String(value || '');
    let result = 2166136261;
    for (let i = 0; i < text.length; i++) {
      result ^= text.charCodeAt(i);
      result = Math.imul(result, 16777619);
    }
    return (result >>> 0).toString(16);
  }

  function emit(taskId, kind, data = {}) {
    const message = {
      type: 'qd-ai-provider-event',
      taskId: String(taskId),
      kind,
      eventId: `${taskId}:${kind}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      origin: location.origin,
      url: location.href,
      ...data
    };
    try { globalThis.chrome?.runtime?.sendMessage(message).catch?.(() => {}); } catch {}
  }

  function emitPhase(taskId, stage, data = {}) {
    emit(taskId, 'phase', { stage: String(stage || ''), ...data });
  }

  function findInput() {
    const candidates = [];
    const seen = new Set();
    const add = element => { if (element && !seen.has(element)) { seen.add(element); candidates.push(element); } };
    const direct = element => {
      const tag = String(element?.tagName || '').toLowerCase();
      return tag === 'textarea' || (tag === 'input' && !/^(?:file|button|submit|image|checkbox|radio|password)$/i.test(String(element?.type || '')))
        || element?.isContentEditable === true || element?.getAttribute?.('contenteditable') === 'true';
    };
    const query = selectors => selectors.flatMap(selector => [...(document.querySelectorAll(selector) || [])]);
    const addRoot = root => {
      if (direct(root)) add(root);
      const nested = query(['textarea', 'input', '[contenteditable="true"]', '[role="textbox"]']).filter(element => root === element || !root?.contains || root.contains(element));
      [...nested].reverse().forEach(element => { if (direct(element) || (isEditableElement(element) && !element.querySelector?.('textarea,input,[contenteditable="true"]'))) add(element); });
    };
    for (const root of query(['[data-testid*="chat-input" i]', '[data-testid*="prompt" i]', '[class*="chat-input" i]', '[class*="editor" i]']).reverse()) addRoot(root);
    for (const element of query(['textarea', 'input', '[contenteditable="true"]', '[role="textbox"]']).reverse()) addRoot(element);
    return candidates.filter(element => visible(element) && isEditableElement(element)).at(-1) || null;
  }

  function authRequiredPage() {
    let pathname = '';
    try { pathname = new URL(String(globalThis.location?.href || '')).pathname.toLowerCase(); } catch {}
    if (/\/(?:auth|login|log-in|signup|sign-up|registration|passport|account)(?:\/|$)/.test(pathname)) return true;
    const password = [...document.querySelectorAll('input[type="password"]')].find(visible);
    const challenge = [...document.querySelectorAll('iframe[src*="challenges.cloudflare.com"],iframe[src*="captcha" i],[data-testid*="challenge" i],[data-testid*="captcha" i]')].find(visible);
    if (challenge) return true;
    if (!password) {
      const labels = [...document.querySelectorAll('button,a,[role="button"]')].filter(visible).map(element => `${element.getAttribute?.('aria-label') || ''} ${element.getAttribute?.('title') || ''} ${textOf(element)}`).join(' ').toLowerCase();
      return /登录|注册|log\s*in|sign\s*up|验证码|验证|verify/.test(labels) && !findInput();
    }
    const controls = [...document.querySelectorAll('button,a,[role="button"]')].filter(visible);
    const labels = controls.map(element => `${element.getAttribute?.('aria-label') || ''} ${element.getAttribute?.('title') || ''} ${textOf(element)}`).join(' ').toLowerCase();
    return /log\s*in|sign\s*up|continue|登录|注册|继续|验证|verify/.test(labels);
  }

  function inputText(element) {
    if (!element) return '';
    const tag = String(element?.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') return String(element.value || '');
    return editableText(element);
  }

  function editableText(element) {
    if (!element) return '';
    const tag = String(element?.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') return String(element.value || '');
    const blockTags = new Set(['address', 'article', 'blockquote', 'div', 'dl', 'dt', 'dd', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul']);
    let output = '';
    const append = value => { output += String(value || ''); };
    const walk = node => {
      if (!node) return;
      if (node.nodeType === 3 || String(node.tagName || '').toLowerCase() === '#text') { append(node.nodeValue ?? node.textContent ?? ''); return; }
      if (node !== element && (node.hidden || node.getAttribute?.('aria-hidden') === 'true' || node.getAttribute?.('contenteditable') === 'false' || node.getAttribute?.('data-slate-void') === 'true')) return;
      const marker = `${node.getAttribute?.('data-placeholder') || ''} ${node.getAttribute?.('class') || ''}`.toLowerCase();
      if (node !== element && /placeholder/.test(marker)) return;
      const childNodes = node.childNodes ? [...node.childNodes] : (node.children ? [...node.children] : []);
      const childTag = String(node.tagName || '').toLowerCase();
      if (childTag === 'br') { append('\n'); return; }
      const before = output.length;
      childNodes.forEach(walk);
      if (blockTags.has(childTag) && output.length > before && !output.endsWith('\n')) append('\n');
    };
    walk(element);
    const structural = output.replace(/[\u200b\u200c\u200d\ufeff]/g, '');
    return (structural || String(element.innerText || element.textContent || '').replace(/[\u200b\u200c\u200d\ufeff]/g, '')).trim();
  }

  function normalizePromptText(value) {
    return String(value ?? '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n+/g, '\n').trim();
  }

  function promptSemanticText(value) { return normalizePromptText(value).replace(/\s+/g, ' ').trim(); }

  function promptMatches(actual, expected) {
    const target = promptSemanticText(expected);
    return promptSemanticText(actual) === target;
  }

  // When the composer is in image-generation mode, Doubao prefixes the sent
  // user bubble with a mode label such as "生成图片：". Request matching must
  // tolerate that site-injected prefix; editor readback stays strictly equal.
  function stripBubbleModePrefix(value) {
    return String(value || '').replace(/^\s*(?:生成图片|生成图像|生成视频|图像生成|图片生成|AI生图|生图)(?:\s*[:：]\s*|\s*\n+\s*|\s+(?=[\u3400-\u9fff\[A-Za-z]))/, '');
  }
  function bubbleMatchesPrompt(actual, expected, options = {}) {
    // Doubao can insert visual whitespace between Chinese text and a ratio
    // such as "猫 1:1" even when the submitted editor read "猫1:1", and can
    // collapse long prompts in sent bubbles behind an "展开" button.
    const normalizeBubble = value => promptSemanticText(value)
      .replace(/\s*(?:\.{3}|…)?\s*(?:展开|收起)\s*$/, '')
      .replace(/([\u3400-\u9fff])\s+(?=[A-Za-z0-9])/g, '$1')
      .replace(/([A-Za-z0-9])\s+(?=[\u3400-\u9fff])/g, '$1');
    if (promptMatches(actual, expected)
      || promptMatches(stripBubbleModePrefix(actual), expected)
      || normalizeBubble(stripBubbleModePrefix(actual)) === normalizeBubble(expected)) return true;
    if (options.allowCollapsedPrefix && String(expected || '').length >= 80) {
      const targetPrefix = normalizeBubble(expected).slice(0, 48);
      const actualNorm = normalizeBubble(stripBubbleModePrefix(actual));
      if (targetPrefix.length >= 32 && actualNorm.startsWith(targetPrefix)) return true;
    }
    return false;
  }

  function inputEvent(type, value) {
    try { return new InputEvent(type, { bubbles: true, cancelable: type === 'beforeinput', inputType: 'insertText', data: value }); }
    catch { return new Event(type, { bubbles: true, cancelable: type === 'beforeinput' }); }
  }

  function setInputValue(element, value) {
    if (!element || element.isConnected === false || !visible(element)) return false;
    element.focus();
    const tag = String(element?.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input') {
      try { element.dispatchEvent(inputEvent('beforeinput', value)); } catch {}
      let proto = Object.getPrototypeOf(element), descriptor = null;
      while (proto && !descriptor) { descriptor = Object.getOwnPropertyDescriptor(proto, 'value'); proto = Object.getPrototypeOf(proto); }
      descriptor?.set?.call(element, value);
      if (!descriptor?.set) element.value = value;
      element.dispatchEvent(inputEvent('input', value));
      try { element.dispatchEvent(new Event('change', { bubbles: true })); } catch {}
      return true;
    }
    if (!String(value || '').trim() && !inputText(element).trim()) return true;
    try { element.dispatchEvent(inputEvent('beforeinput', value)); } catch {}
    let inserted = false;
    try {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = globalThis.getSelection?.();
      selection?.removeAllRanges?.();
      selection?.addRange?.(range);
      inserted = !!document.execCommand?.('insertText', false, value);
    } catch {}
    if ((!inserted || !promptMatches(inputText(element), value)) && typeof ClipboardEvent === 'function' && typeof DataTransfer === 'function') {
      try {
        const dt = new DataTransfer();
        dt.setData('text/plain', String(value || ''));
        element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        inserted = promptMatches(inputText(element), value);
      } catch {}
    }
    const isRichManaged = !!(element.hasAttribute?.('data-slate-editor') || element.hasAttribute?.('data-lexical-editor') || element.classList?.contains?.('ProseMirror'));
    if ((!inserted || !promptMatches(inputText(element), value)) && !isRichManaged) {
      element.textContent = value;
      if (element.innerHTML != null && /\n/.test(String(value))) {
        try {
          const lines = String(value).split('\n');
          element.textContent = '';
          lines.forEach((line, index) => { if (index) element.appendChild(document.createElement?.('br') || document.createTextNode('\n')); element.appendChild(document.createTextNode(line)); });
        } catch {}
      }
    }
    element.dispatchEvent(inputEvent('input', value));
    return true;
  }

  function findSendButton() {
    const selectors = [
      '#flow-end-msg-send',
      '[data-testid="send-button"]',
      'button[data-testid*="send" i]',
      '[data-testid*="submit" i]',
      'button[class*="send" i]',
      'button[class*="submit" i]',
      'button[data-testid*="chat-input" i][data-testid*="button" i]',
      'button[type="submit"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="发送"]',
      'button[title*="Send" i]',
      'button[title*="发送"]'
    ];
    for (const selector of selectors) {
      // The send control stays mounted while disabled; an enabled match is
      // required, otherwise the send-wait gate would resolve before Doubao
      // accepts input.
      const button = [...document.querySelectorAll(selector)].reverse().find(element => visible(element) && !element.disabled && element.getAttribute?.('aria-disabled') !== 'true');
      if (button) return button;
    }
    const input = findInput();
    const hasContent = !!inputText(input).trim()
      || Number(findAttachmentInput(input)?.files?.length || 0) > 0
      || attachmentPreviewImages(input).length > 0
      || attachmentMarkers(input).length > 0;
    if (!hasContent) return null;
    const root = composerRoot(input);
    const fallback = [...(root?.querySelectorAll?.('button,[role="button"]') || [])].filter(button => {
      if (!visible(button) || button.disabled || button.getAttribute?.('aria-disabled') === 'true') return false;
      const label = `${button.getAttribute?.('aria-label') || ''} ${button.getAttribute?.('title') || ''} ${button.getAttribute?.('data-icon') || ''} ${button.getAttribute?.('name') || ''} ${textOf(button)} ${button.className || ''} ${button.innerHTML || ''}`.toLowerCase();
      if (/解释图片|解释图像|explain\s*(image|picture)|attach|upload|image|photo|file|附件|上传|图片|文件|voice|microphone|语音|录音|麦克风/.test(label)) return false;
      return /send|submit|发送|提交|arrow[-_ ]?up|paper[-_ ]?plane|enter/.test(label) || (!textOf(button) && !!button.querySelector?.('svg') && !/plus|add|more|翻译|音乐|视频/.test(label));
    }).at(-1);
    if (fallback) return fallback;
    // Doubao currently renders the composer send arrow with hashed classes and
    // an icon-only button. Its stable semantic label is often on a nested
    // SVG/path rather than the button itself, so inspect the complete local
    // markup after excluding attachment/voice controls above.
    const semantic = [...(root?.querySelectorAll?.('button,[role="button"]') || [])].filter(button => {
      if (!visible(button) || button.disabled || button.getAttribute?.('aria-disabled') === 'true') return false;
      const markup = `${button.outerHTML || ''} ${button.innerHTML || ''}`.toLowerCase();
      return /arrow[-_ ]?up|paper[-_ ]?plane|send|submit|发送|提交/.test(markup) && !/voice|microphone|语音|录音|attach|upload|附件|上传/.test(markup);
    }).at(-1);
    if (semantic) return semantic;
    return null;
  }

  const DOUBAO_MESSAGE_SELECTORS = [
    '[data-message-id]',
    '[data-testid*="message" i]',
    '[data-testid*="conversation" i]',
    '[data-testid*="turn" i]',
    '[class*="message" i]',
    '[class*="conversation" i]',
    '[class*="turn" i]'
  ];
  const DOUBAO_ASSISTANT_SELECTORS = [
    '[data-message-author-role="assistant"]',
    '[data-message-role="assistant"]',
    '[data-role="assistant"]',
    '[data-testid*="conversation-turn" i][data-turn="assistant"]',
    '[data-testid*="assistant" i]',
    '[class*="assistant" i]',
    '[class*="bot-message" i]',
    '[class*="ai-message" i]'
  ];
  const DOUBAO_USER_SELECTORS = [
    '[data-message-author-role="user"]',
    '[data-message-role="user"]',
    '[data-role="user"]',
    '[data-testid*="conversation-turn" i][data-turn="user"]',
    '[data-testid*="user-message" i]',
    '[class*="user-message" i]',
    '[class*="human-message" i]'
  ];
  // Current Doubao completion phrasings are "已生成 4 张…" / "已为你生成 4
  // 张…"; keep the old variants and English ones. The "已…生成/为你生成"
  // family must not match the in-progress "正在生成" indicator.
  const COMPLETION_TEXT = /已完成图片生成|图片生成完成|图片已生成|生成了图片|已(?:为你|帮你|给你|经)?\s*生成|为你生成|generated\s+(?:\d+\s+)?(?:an?|the|your)?\s*(?:images?|pictures?|artworks?)|(?:images?|pictures?)\s+(?:are|is|have been|has been)\s+(?:generated|ready)/i;

  function taskMarkerPattern(taskId) {
    const escaped = String(taskId || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return escaped ? new RegExp(`任务编号\\s*[:：]\\s*${escaped}(?:\\b|[。．.,，、\\s]|$)`) : /任务编号\s*[:：]/;
  }

  function messageIdOf(element) {
    if (!element) return '';
    for (const name of ['data-message-id', 'data-msg-id', 'data-messageid', 'data-conversation-message-id', 'data-testid']) {
      const value = String(element.getAttribute?.(name) || '').trim();
      if (value && value.length <= 240 && !/^(?:message|user-message|assistant-message|conversation-turn)$/i.test(value)) return value;
    }
    const id = String(element.id || '').trim();
    return id && id.length <= 240 && /(?:message|conversation|turn|chat)/i.test(id) ? id : '';
  }

  function attachmentFingerprint(element) {
    if (!element) return '';
    const values = [];
    for (const image of element.querySelectorAll?.('img') || []) {
      const value = String(image.currentSrc || image.src || image.getAttribute?.('data-src') || '').trim();
      if (value) values.push(value);
    }
    for (const node of element.querySelectorAll?.('[data-asset-id],[data-file-id],[data-image-id],[data-testid*="attachment" i]') || []) {
      const value = String(node.getAttribute?.('data-asset-id') || node.getAttribute?.('data-file-id') || node.getAttribute?.('data-image-id') || textOf(node) || '').trim();
      if (value) values.push(value);
    }
    return values.length ? hash(values.join('|')) : '';
  }

  function recordForMessage(element, text = textOf(element)) {
    const messageId = messageIdOf(element);
    const fingerprint = hash(text);
    const attachment = attachmentFingerprint(element);
    return { element, text, fingerprint, messageId, stableFingerprint: messageId ? `id:${hash(messageId)}` : fingerprint, attachmentFingerprint: attachment };
  }

  function requestRecord(record = {}) {
    return {
      baselineUserElements: record.baselineUserElements,
      baselineUserKeys: record.baselineUserKeys,
      requestMessageId: record.requestMessageId,
      requireFresh: !!record.baselineUserElements,
      allowLegacyMarker: record.allowLegacyMarker !== false
    };
  }

  function queryAll(selectors, root = document) {
    const result = [];
    const seen = new Set();
    for (const selector of selectors || []) {
      try {
        for (const element of root?.querySelectorAll?.(selector) || []) {
          if (!seen.has(element)) { seen.add(element); result.push(element); }
        }
      } catch {}
    }
    return result;
  }

  function roleOf(element) {
    const attrs = ['data-message-author-role', 'data-message-role', 'data-role', 'data-author', 'data-sender', 'aria-label', 'aria-roledescription'];
    const value = attrs.map(name => element?.getAttribute?.(name) || '').join(' ').toLowerCase();
    const classes = String(element?.className || '').toLowerCase();
    if (/(?:^|[\s_-])(user|human|用户)(?:$|[\s_-])/.test(`${value} ${classes}`)) return 'user';
    if (/(?:^|[\s_-])(assistant|bot|ai|豆包|助手)(?:$|[\s_-])/.test(`${value} ${classes}`)) return 'assistant';
    return '';
  }

  function isComposerElement(element) {
    if (!element) return false;
    const marker = `${element.getAttribute?.('data-testid') || ''} ${element.getAttribute?.('aria-label') || ''} ${element.className || ''}`.toLowerCase();
    return /composer|chat[-_ ]?input|prompt|editor|input[-_ ]?area|footer/.test(marker) || !!element.querySelector?.('textarea,input[contenteditable="true"],[role="textbox"]');
  }

  function allTaskTextElements(taskId) {
    const marker = String(taskId || '') ? taskMarkerPattern(taskId) : null;
    const candidates = queryAll([...DOUBAO_USER_SELECTORS, ...DOUBAO_MESSAGE_SELECTORS]);
    const matching = candidates.filter(element => visible(element) && !isComposerElement(element) && (marker ? marker.test(textOf(element)) : /任务编号\s*[:：]/.test(textOf(element))));
    if (matching.length) return matching;
    // Doubao message wrappers have changed several times without retaining a
    // stable role/testid. Fall back to text-bearing nodes only when semantic
    // message selectors produced no anchor.
    try {
      return [...(document.querySelectorAll?.('body *') || [])].filter(element => visible(element) && !isComposerElement(element) && (marker ? marker.test(textOf(element)) : /任务编号\s*[:：]/.test(textOf(element))));
    } catch { return []; }
  }

  function chooseTaskAnchor(elements) {
    const values = [...new Set(elements || [])].filter(Boolean);
    if (!values.length) return null;
    // Prefer a semantic message wrapper. Otherwise use the smallest visible
    // text node wrapper; it still preserves document order for reply matching
    // and avoids selecting the entire conversation root.
    values.sort((a, b) => {
      const roleScore = element => roleOf(element) === 'user' ? 0 : (element.hasAttribute?.('data-message-id') ? 1 : 2);
      const score = roleScore(a) - roleScore(b);
      if (score) return score;
      return textOf(a).length - textOf(b).length;
    });
    return values[0] || null;
  }

  function taskRequest(taskId, requestFingerprint = '', requestText = '', options = {}) {
    if (requestText && typeof requestText === 'object') { options = requestText; requestText = ''; }
    if (!options || typeof options !== 'object') options = {};
    const expectedFingerprint = String(requestFingerprint || '');
    const expectedText = String(requestText || '');
    const expectedMessageId = String(options.requestMessageId || '');
    const users = userMessages(expectedText);
    const baselineElements = options.baselineUserElements instanceof Set ? options.baselineUserElements : null;
    const baselineKeys = options.baselineUserKeys instanceof Set ? options.baselineUserKeys : null;
    const isBaseline = message => baselineElements?.has(message.element) || (baselineKeys?.has(message.messageId) && message.messageId);
    const eligible = users.filter(message => !isBaseline(message));
    const byMessageId = expectedMessageId && eligible.find(message => message.messageId === expectedMessageId);
    if (byMessageId) return byMessageId;
    const byFingerprint = expectedFingerprint && eligible.filter(message => message.fingerprint === expectedFingerprint || message.stableFingerprint === expectedFingerprint);
    if (byFingerprint?.length === 1) return byFingerprint[0];
    if (byFingerprint?.length > 1 && !expectedText) return null;
    if (expectedText) {
      const byText = eligible.filter(message => bubbleMatchesPrompt(message.text, expectedText, { allowCollapsedPrefix: !!baselineElements }));
      if (byText.length === 1) return byText[0];
      // A fresh node is sufficient to disambiguate repeated prompt text while
      // the send operation is active. Once resumed, multiple text-only matches
      // are intentionally treated as ambiguous.
      if (byText.length > 1 && baselineElements) {
        const fresh = byText.filter(message => !baselineElements.has(message.element));
        if (fresh.length === 1) return fresh[0];
      }
      if (byText.length > 1) return null;
    }
    // Empty image prompts are valid when the user supplied only attachments.
    // In that case the newly observed user node (or its stable ID) is the only
    // safe association; never synthesize a visible placeholder prompt.
    if (!expectedText && !expectedFingerprint && baselineElements) {
      if (eligible.length === 1) return eligible[0];
      if (eligible.length > 1) return null;
    }
    // Keep the marker path only for tasks created before the prompt stopped
    // carrying a visible task number. New sends always resolve above first.
    if (options.allowLegacyMarker !== false) {
      const anchor = chooseTaskAnchor(allTaskTextElements(taskId));
      if (anchor) return recordForMessage(anchor);
    }
    return null;
  }

  function taskIdFromText(text) {
    const match = String(text || '').match(/任务编号\s*[:：]\s*([A-Za-z0-9_-]+)/);
    return match ? match[1] : '';
  }

  function isAfter(first, second) {
    try {
      const position = first?.compareDocumentPosition?.(second) || 0;
      return !(position & (1 | 8 | 16)) && !!(position & 4);
    } catch { return false; }
  }

  function hasLaterUserRequest(users, request) {
    return users.some(message => {
      if (message.element === request.element || message.element.contains?.(request.element) || request.element.contains?.(message.element)) return false;
      if (message.messageId && message.messageId === request.messageId) return false;
      return isAfter(request.element, message.element);
    });
  }

  function conversationConflict() {
    const error = new Error('豆包会话中出现了其他请求，已暂停读取；页面已保留，请确认会话后继续或取消任务。');
    error.code = 'conversation-conflict';
    return error;
  }

  function actionCount(element) {
    return queryAll(['button', '[role="button"]'], element).filter(control => {
      if (!visible(control)) return false;
      const label = `${control.getAttribute?.('aria-label') || ''} ${control.getAttribute?.('title') || ''} ${textOf(control)} ${control.className || ''}`.toLowerCase();
      return !/send|submit|发送|提交|attach|upload|上传|voice|microphone|语音/.test(label);
    }).length;
  }

  function hasCompletionEvidence(turn, candidate = null) {
    const text = textOf(turn?.element || turn);
    if (COMPLETION_TEXT.test(text)) return true;
    if (!candidate) return false;
    return queryAll(['button', '[role="button"]'], turn?.element || turn).some(control => {
      const label = `${control.getAttribute?.('aria-label') || ''} ${control.getAttribute?.('title') || ''} ${textOf(control)} ${control.className || ''}`.toLowerCase();
      return /download|下载|保存图片|复制图片|重新生成|regenerate/.test(label);
    });
  }

  // A finished assistant reply mounts an icon-only action toolbar (class
  // prefix "message-action-bar-…") as a sibling of the message row; the icons
  // carry no text/aria labels and download is hidden behind "更多". The user
  // side time bar shares the layout but is justify-end, so exclude it.
  function assistantActionBar(element) {
    let scope = element?.element || element;
    for (let depth = 0; scope && depth < 6; depth += 1, scope = scope.parentElement) {
      const bars = scope.querySelectorAll?.('[class*="message-action-bar" i],[class*="action-bar" i]');
      for (const bar of bars || []) {
        if (!visible(bar) || /justify-end|text-right/.test(String(bar.className || ''))) continue;
        const count = [...bar.querySelectorAll('button,[role="button"]')].filter(visible).length;
        if (count >= 3) return bar;
      }
    }
    return null;
  }

  function hasTextCompletionControl(element) {
    return queryAll(['button', '[role="button"]'], element).some(control => {
      if (!visible(control)) return false;
      const label = `${control.getAttribute?.('data-testid') || ''} ${control.getAttribute?.('aria-label') || ''} ${control.getAttribute?.('title') || ''} ${textOf(control)}`;
      return /copy|复制|good-response|like|dislike|点赞|点踩|重新生成|regenerate/i.test(label);
    });
  }

  function latestWholeMessage(messages) {
    // Generic selectors also match nested message content and individual lines.
    // Keep the enclosing reply, then choose by DOM order, not selector order.
    const whole = messages.filter(message => !messages.some(other => other !== message && other.element.contains?.(message.element)));
    return whole.reduce((latest, message) => !latest || isAfter(latest.element, message.element) ? message : latest, null);
  }

  function imageCardFor(image) {
    if (!image) return null;
    if (String(image.tagName || '').toLowerCase() !== 'img') return image;
    let current = image.parentElement || null;
    for (let depth = 0; current && depth < 10; depth++, current = current.parentElement) {
      const text = textOf(current);
      if (COMPLETION_TEXT.test(text) || actionCount(current) > 0) return current;
    }
    return image.parentElement || image;
  }

  function assistantMessages() {
    const result = [];
    const seen = new Set();
    const selectors = [...DOUBAO_ASSISTANT_SELECTORS, ...DOUBAO_MESSAGE_SELECTORS];
    for (const element of queryAll(selectors)) {
      if (!visible(element) || seen.has(element) || isComposerElement(element)) continue;
      const role = roleOf(element);
      const raw = textOf(element);
      // A wrapper containing the task marker is a user request, even when the
      // site has no explicit role attribute. Keep it out of assistant output.
      if (role === 'user' || /任务编号\s*[:：]/.test(raw)) continue;
      const text = extractAssistantText(element);
      if (!text) continue;
      seen.add(element);
      result.push({ element, text, fingerprint: hash(text) });
    }
    return result;
  }

  function assistantTurns() {
    const result = [];
    const seen = new Set();
    const selectors = [...DOUBAO_ASSISTANT_SELECTORS, ...DOUBAO_MESSAGE_SELECTORS];
    for (const element of queryAll(selectors)) {
      if (!visible(element) || seen.has(element) || isComposerElement(element)) continue;
      const role = roleOf(element);
      const raw = textOf(element);
      if (role === 'user' || /任务编号\s*[:：]/.test(raw)) continue;
      const hasImage = !!element.querySelector?.('img');
      const text = extractAssistantText(element);
      if (!text && !hasImage) continue;
      seen.add(element); result.push({ element, text, fingerprint: hash(element.innerHTML || raw) });
    }
    // The result card visible in Doubao has had no stable role/testid across
    // builds. Add its image card by semantic completion text/actions, while
    // retaining the message-selector path for GPT-shaped test fixtures.
    for (const image of queryAll(['img'])) {
      if (!visible(image)) continue;
      const card = imageCardFor(image);
      if (!card || seen.has(card) || isComposerElement(card) || roleOf(card) === 'user') continue;
      const text = textOf(card);
       if (/任务编号\s*[:：]/.test(text) || !hasCompletionEvidence({ element: card }, imageCandidate({ element: card }))) continue;
      seen.add(card);
      result.push({ element: card, text: extractAssistantText(card), fingerprint: hash(card.innerHTML || text) });
    }
    return result;
  }

  function imageDownloadUrl(image, previewUrl) {
    const originalAttributes = ['data-original-url', 'data-original', 'data-download-url', 'data-download', 'data-image-original', 'data-src-original'];
    let current = image;
    for (let depth = 0; current && depth < 10; depth++, current = current.parentElement) {
      for (const name of originalAttributes) {
        const value = String(current.getAttribute?.(name) || '').trim();
        if (/^https:\/\//i.test(value) && rawUrlKey(value) !== rawUrlKey(previewUrl)) return value;
      }
      const imageCount = current.querySelectorAll?.('img')?.length || 0;
      const links = [];
      if (String(current.tagName || '').toLowerCase() === 'a') links.push(current);
      links.push(...(current.querySelectorAll?.('a[href]') || []));
      for (const link of links) {
        if (!link.contains?.(image) && imageCount > 1) continue;
        const href = String(link.href || link.getAttribute?.('href') || '').trim();
        const label = `${link.getAttribute?.('aria-label') || ''} ${link.getAttribute?.('title') || ''} ${textOf(link)} ${link.getAttribute?.('download') || ''}`.toLowerCase();
        if (/^https:\/\//i.test(href) && /(?:原图|原始|original|download|下载)/.test(label) && rawUrlKey(href) !== rawUrlKey(previewUrl)) return href;
      }
      // Once an ancestor contains several result images, sibling download
      // links cannot be assigned safely to this image. Wait for the bridge or
      // a link inside this image's own card instead of reusing another raw URL.
      if (imageCount > 1) break;
    }
    return '';
  }

  // While a result streams in, each image renders twice (a small cthumb and a
  // larger cpreview) and both resolve to the same image_raw original. Collapse
  // rendered variants of one source image so it is imported a single time.
  function imageSourceKey(value) {
    const url = String(value || '');
    const genId = url.match(/\/(?:rc_gen_image|creations?|gen_image)\/([a-z0-9]{12,})/i);
    if (genId) return genId[1].toLowerCase();
    try {
      const parsed = new URL(url, globalThis.location?.href);
      // ImageX encodes the transform template after '~'; the source file path
      // before it is shared by every rendered variant of one image.
      const path = parsed.pathname.split('~')[0];
      return `${parsed.origin}${path}`;
    } catch { return url.split('~')[0]; }
  }
  function dedupeImageCandidates(list) {
    const groups = new Map();
    for (const candidate of list || []) {
      const key = candidate?.rawImageUrl ? imageSourceKey(candidate.rawImageUrl) : imageSourceKey(candidate?.previewImageUrl);
      const existing = groups.get(key);
      if (!existing) { groups.set(key, candidate); continue; }
      const score = item => Number(item.width || 0) + (item.rawImageUrl ? 1 : 0);
      if (score(candidate) > score(existing)) groups.set(key, candidate);
    }
    return [...groups.values()];
  }

  function imageCandidates(turn, record = null) {
    const element = turn?.element || turn;
    const images = String(element?.tagName || '').toLowerCase() === 'img' ? [element] : [...(element?.querySelectorAll?.('img') || [])];
    const result = [];
    const seen = new Set();
    for (const image of images) {
      if (!image || seen.has(image)) continue;
      seen.add(image);
      const url = String(image.currentSrc || image.src || '').trim();
      if (!url || /^data:image\/svg|^about:blank/i.test(url)) continue;
      const marker = `${image.alt || ''} ${image.getAttribute?.('aria-label') || ''} ${image.className || ''} ${image.closest?.('button')?.getAttribute?.('aria-label') || ''}`.toLowerCase();
      if (/avatar|profile|logo|icon|favicon|placeholder|thumbnail|thumb|copy|download|user/.test(marker)) continue;
      if (/processing|loading|generating|error|failed|失败|处理中|加载中/.test(marker)) continue;
      const rect = image.getBoundingClientRect?.() || {};
      const width = Number(image.naturalWidth || image.width || rect.width || 0);
      const height = Number(image.naturalHeight || image.height || rect.height || 0);
      if (image.complete === false || (image.naturalWidth != null && image.naturalWidth <= 0)) continue;
      if ((width && width < 64) || (height && height < 64)) continue;
      const aliases = [url, String(image.src || ''), String(image.getAttribute?.('src') || ''), String(image.getAttribute?.('data-src') || '')];
      const srcset = String(image.getAttribute?.('srcset') || '');
      for (const entry of srcset.split(',')) aliases.push(entry.trim().split(/\s+/)[0] || '');
      let raw = '', ori = '';
      if (record?.taskId) {
        for (const alias of aliases) { raw = rawForAlias(record.taskId, alias); if (raw) break; }
        if (!raw) for (const alias of aliases) { ori = oriForAlias(record.taskId, alias); if (ori) break; }
      }
      if (!raw) raw = imageDownloadUrl(image, url);
      const chosenUrl = raw || ori || url;
      result.push({ image, imageUrl: chosenUrl, previewImageUrl: url, rawImageUrl: raw, oriImageUrl: ori, width, height, fingerprint: hash(`${chosenUrl}|${width}|${height}`) });
    }
    return result;
  }

  function imageCandidate(turn, record = null) {
    return imageCandidates(turn, record)[0] || null;
  }

  function findTaskRequest(record = {}) {
    return taskRequest(
      record.taskId,
      record.requestFingerprint,
      record.requestText,
      { ...requestRecord(record), requestMessageId: record.requestMessageId }
    );
  }

  function requestFingerprintFor(message) {
    return String(message?.stableFingerprint || message?.fingerprint || '');
  }

  function documentOrder(first, second) {
    if (first === second) return 0;
    try {
      const position = first?.compareDocumentPosition?.(second) || 0;
      if (position & 4) return -1;
      if (position & 2) return 1;
    } catch {}
    return 0;
  }

  function findImageReply(record) {
    const users = userMessages(record.requestText || '');
    const request = findTaskRequest(record);
    if (!request) return null;
    if (hasLaterUserRequest(users, request)) throw conversationConflict();
    const turns = assistantTurns().filter(message => {
      if (record.baselineElements?.has(message.element) && record.baselineTurnFingerprints?.get?.(message.element) === message.fingerprint) return false;
      return isAfter(request.element, message.element);
    }).sort((a, b) => documentOrder(a.element, b.element));
    const candidates = [];
    const seenImages = new Set();
    const seenResults = new Set();
    let representative = null;
    for (const turn of turns) {
      const current = imageCandidates(turn, record);
      if (current.length) representative = turn;
      for (const candidate of current) {
        if (candidate.image && seenImages.has(candidate.image)) continue;
        const resultKey = `${candidate.previewImageUrl}|${candidate.rawImageUrl || ''}|${candidate.width}|${candidate.height}`;
        if (seenResults.has(resultKey)) continue;
        if (candidate.image) seenImages.add(candidate.image);
        seenResults.add(resultKey);
        candidates.push(candidate);
      }
    }
    if (!candidates.length || !representative) return null;
    const deduped = dedupeImageCandidates(candidates);
    candidates.length = 0;
    candidates.push(...deduped);
    const fingerprint = hash(candidates.map(candidate => candidate.fingerprint).join('|'));
    return { ...representative, candidate: candidates[0], candidates, fingerprint };
  }

  async function fetchCandidateBlob(candidate) {
    const url = String(candidate?.imageUrl || '');
    if (!url || /^https?:/i.test(url) || /^blob:|^data:/i.test(url)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      try {
        const response = await fetch(url, { credentials: 'include', signal: controller.signal });
        if (response.ok) return await response.blob();
      } catch {} finally { clearTimeout(timeout); }
    }
    return null;
  }

  async function blobToDataUrl(blob) {
    if (!blob || blob.size <= 0 || blob.size > 25 * 1024 * 1024) return '';
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let type = '';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) type = 'image/png';
    else if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) type = 'image/jpeg';
    else if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) type = 'image/webp';
    else if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) type = 'image/gif';
    if (!type) return '';
    let binary = '';
    try {
      for (let offset = 0; offset < bytes.length; offset += 32 * 1024) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 32 * 1024));
      }
      return `data:${type};base64,${btoa(binary)}`;
    } catch { return ''; }
    finally { binary = ''; }
  }

  async function dataUrlToBlob(value) {
    const match = String(value || '').match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]*={0,2})$/i);
    if (!match) return null;
    const binary = atob(match[2]);
    if (!binary.length || binary.length > 12 * 1024 * 1024) return null;
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: match[1].toLowerCase() });
  }

  function userMessageContext(element) {
    let withId = null;
    for (let current = element, depth = 0; current && current !== document.body && depth < 12; current = current.parentElement, depth++) {
      if (!withId && messageIdOf(current)) withId = current;
      const role = roleOf(current);
      if (role) return { element: current, role };
    }
    return { element: withId || element, role: '' };
  }

  function userMessages(expectedText = '') {
    const expected = String(expectedText || '');
    const result = [];
    const seen = new Set();
    const addRecord = (element, allowEmptyAttachment = false) => {
      if (!element || !visible(element) || seen.has(element) || isComposerElement(element)) return;
      const text = textOf(element);
      if (!text && !allowEmptyAttachment) return;
      if (result.some(item => item.element !== element && (item.element.contains?.(element) || element.contains?.(item.element)))) return;
      seen.add(element);
      result.push(recordForMessage(element, text));
    };
    for (const candidate of queryAll([...DOUBAO_USER_SELECTORS, ...DOUBAO_MESSAGE_SELECTORS])) {
      const { element, role } = userMessageContext(candidate);
      if (!visible(element) || seen.has(element) || isComposerElement(element)) continue;
      if (role === 'assistant') continue;
      const text = textOf(element);
      const hasAttachment = !!(element.querySelector?.('img,[data-asset-id],[data-file-id],[data-image-id],[data-testid*="attachment" i]'));
      const matchesExpected = expected && text && bubbleMatchesPrompt(text, expected, { allowCollapsedPrefix: true });
      if ((!text && !hasAttachment) || (role !== 'user' && !/任务编号\s*[:：]/.test(text) && !matchesExpected)) continue;
      addRecord(element, !!hasAttachment && role === 'user');
    }
    for (const candidate of allTaskTextElements('')) {
      const { element, role } = userMessageContext(candidate);
      if (role === 'assistant') continue;
      if (!visible(element) || seen.has(element)) continue;
      const text = textOf(element);
      if (!text || !/任务编号\s*[:：]/.test(text)) continue;
      addRecord(element);
    }
    // The current image-generation composer uses dynamically named bubble
    // wrappers. Resolve a sent bubble by its exact text as a final fallback.
    // Exclude the composer itself and interactive controls: matching the text
    // still sitting in the editor must NEVER count as a successful send.
    if (expected) {
      const input = findInput();
      const composer = input ? composerRoot(input) : null;
      const fallback = [];
      try {
        for (const candidate of document.querySelectorAll?.('body *') || []) {
          if (!visible(candidate) || seen.has(candidate)) continue;
          if (composer && composer !== document && composer.contains?.(candidate)) continue;
          if (candidate.closest?.('textarea,input,[contenteditable="true"],[role="textbox"],button,[role="button"]')) continue;
          if (candidate.closest?.('[data-message-author-role="assistant"],[data-message-role="assistant"],[data-role="assistant"]')) continue;
          const text = textOf(candidate);
          if (!text || text.length > Math.max(512, expected.length * 4 + 64) || !bubbleMatchesPrompt(text, expected, { allowCollapsedPrefix: true })) continue;
          const { element, role } = userMessageContext(candidate);
          if (role === 'assistant') continue;
          // Context detection sometimes walks up to a chat container that
          // also owns the editor. Do not discard a matching leaf in that case.
          const anchored = element && visible(element) && !isComposerElement(element)
            && !(composer && composer !== document && composer.contains?.(element))
            && bubbleMatchesPrompt(textOf(element), expected, { allowCollapsedPrefix: true }) ? element : candidate;
          fallback.push(anchored);
        }
      } catch {}
      fallback.sort((a, b) => textOf(a).length - textOf(b).length || Number(a.children?.length || 0) - Number(b.children?.length || 0));
      for (const element of fallback) {
        if (seen.has(element) || result.some(item => item.element === element || item.element.contains?.(element) || element.contains?.(item.element))) continue;
        seen.add(element);
        result.push(recordForMessage(element, textOf(element)));
      }
    }
    return result;
  }

  // Current Doubao shows no stop button or [data-state=loading] during image
  // generation; the only in-progress signal is a short streaming status leaf
  // such as "正在生成图片" (with a sweep animation). Detect it so sawBusy is
  // set and completion cannot fire while the result is still streaming in.
  function streamingBusyText(root = document) {
    try {
      const leaves = root.querySelectorAll?.('div,span,p');
      for (const element of leaves || []) {
        if (element.children?.length || !(element.offsetParent || element.getClientRects?.().length)) continue;
        if (isComposerElement(element)) continue;
        const text = textOf(element);
        if (text.length > 48) continue;
        if (/正在生成|生成中|正在绘制|正在创作|排队中|generating|creating\s+(?:your\s+|an?\s+|the\s+)?(?:image|picture|artwork|art)/i.test(text)) return element;
      }
    } catch {}
    return null;
  }

  function generationBusy() {
    const selectors = [
      '[data-testid*="stop"]',
      'button[aria-label*="Stop" i]',
      'button[aria-label*="停止"]',
      '[data-state="loading"]'
    ];
    if (selectors.some(selector => [...document.querySelectorAll(selector)].some(visible))) return true;
    return !!streamingBusyText();
  }

  function waitUntil(predicate, timeout, onTick = null) {
    return new Promise(resolve => {
      const start = Date.now();
      const tick = () => {
        let value = false;
        try { value = predicate(); } catch {}
        if (value || Date.now() - start >= timeout) return resolve(value);
        try { onTick?.(value, Date.now() - start); } catch {}
        setTimeout(tick, 250);
      };
      tick();
    });
  }

  function dispose(taskId) {
    const record = active.get(taskId);
    if (!record) return;
    if (record.observer) record.observer.disconnect();
    clearTimeout(record.timeout);
    clearTimeout(record.stabilityTimer);
    clearTimeout(record.pollTimer);
    if (record.rawBridgeToken) globalThis.postMessage?.({ source: 'quickdraw-doubao-raw-cleanup-v1', taskId, bridgeToken: record.rawBridgeToken }, globalThis.location?.origin || '*');
    for (const key of rawImageUrls.keys()) if (key.startsWith(`${taskId}|`)) rawImageUrls.delete(key);
    for (const key of rawImageIdentifiers.keys()) if (key.startsWith(`${taskId}|`)) rawImageIdentifiers.delete(key);
    for (const key of oriFallbackUrls.keys()) if (key.startsWith(`${taskId}|`)) oriFallbackUrls.delete(key);
    for (const key of oriFallbackIdentifiers.keys()) if (key.startsWith(`${taskId}|`)) oriFallbackIdentifiers.delete(key);
    active.delete(taskId);
  }

  function findReply(record) {
    const messages = assistantMessages();
    const users = userMessages(record.requestText || '');
    const request = findTaskRequest(record);
    if (!request) return null;
    if (hasLaterUserRequest(users, request)) throw conversationConflict();
    const fresh = messages.filter(message => {
      if (record.baselineElements?.has(message.element)) return false;
      return isAfter(request.element, message.element);
    });
    if (!fresh.length) return null;
    return latestWholeMessage(fresh);
  }

  function watchReply(record) {
    const taskId = record.taskId;
    record.stage = 'generating';
    if (record.phaseEvents) emitPhase(taskId, 'generating', { progress: 0 });
    const startedAt = Date.now();
    let last = '';
    let lastChangedAt = 0;
    let scheduled = false;
    const schedule = delay => {
      if (scheduled || !active.has(taskId)) return;
      scheduled = true;
      record.pollTimer = setTimeout(() => { scheduled = false; record.pollTimer = null; check(); }, delay);
    };
    const check = () => {
      if (!active.has(taskId)) return;
      if (record.mode === 'image-edit') { checkImage(); return; }
      let message;
      try { message = findReply(record); }
      catch (error) { dispose(taskId); emit(taskId, 'needs-attention', { code: error.code || '', error: error.message }); return; }
      const reply = message?.text || '';
      const busy = generationBusy();
      if (busy) record.sawBusy = true;
      if (reply && reply !== last) { last = reply; lastChangedAt = Date.now(); }
      const stableFor = lastChangedAt ? Date.now() - lastChangedAt : 0;
      const turn = message?.element.closest?.('article,[data-testid^="conversation-turn"],[data-message-id],[class*="message" i]') || message?.element;
      const completedControl = turn?.querySelector?.('button[data-testid="copy-turn-action-button"],button[data-testid="good-response-turn-action-button"],button[aria-label="Copy response"],button[aria-label="复制回复"]');
      const ended = visible(completedControl) || hasTextCompletionControl(turn) || hasCompletionEvidence({ element: turn }, null) || (record.sawBusy && !!findSendButton());
      if (message && reply && stableFor >= STABLE_WINDOW && !busy && ended) {
        if (record.phaseEvents) emitPhase(taskId, 'returning', { progress: 0 });
        dispose(taskId);
        emit(taskId, 'reply', { text: reply, phase: 'complete', fingerprint: message.fingerprint });
        return;
      }
      if (Date.now() - startedAt >= REPLY_TIMEOUT || (record.deadlineAt && Date.now() >= record.deadlineAt)) {
        dispose(taskId);
        emit(taskId, 'needs-attention', { code: 'reply-timeout', error: '豆包回复超时，未自动重发。' });
        return;
      }
      schedule(generationBusy() ? 450 : 700);
    };
    schedule(350);
    record.observer = new MutationObserver(() => schedule(180));
    if (document.body) record.observer.observe(document.body, { subtree: true, childList: true, characterData: true });

    async function checkImage() {
      if (!active.has(taskId) || record.returning) return;
      let message;
      try { message = findImageReply(record); }
      catch (error) { dispose(taskId); emit(taskId, 'needs-attention', { code: error.code || '', error: error.message }); return; }
      const candidates = Array.isArray(message?.candidates) ? message.candidates : (message?.candidate ? [message.candidate] : []);
      const candidate = candidates[0] || null;
      const busy = generationBusy();
      if (busy) record.sawBusy = true;
      const key = message?.fingerprint || (candidates.length ? hash(candidates.map(item => item.fingerprint).join('|')) : '');
      if (key && key !== record.lastImageKey) { record.lastImageKey = key; record.lastImageChangedAt = Date.now(); }
      const stableFor = record.lastImageChangedAt ? Date.now() - record.lastImageChangedAt : 0;
      const turn = message?.element.closest?.('article,[data-testid^="conversation-turn"],[data-message-id],[class*="message" i]') || message?.element;
      // Anchor toolbar detection at the assistant row itself so a previous
      // turn's completed toolbar cannot finish the current turn early.
      const actionBar = assistantActionBar(message?.element || turn);
      const ended = hasCompletionEvidence({ element: turn }, candidate)
        || candidates.some(item => hasCompletionEvidence({ element: imageCardFor(item.image) }, item))
        || !!actionBar
        // Last resort: generation was observed busy, the streaming indicator is
        // gone and result images are present and stable.
        || (record.sawBusy && !busy && candidates.length > 0);
      const missingRaw = record.rawBridgeToken && candidates.some(item => !item.rawImageUrl);
      let allowDegradedFallback = false;
      if (candidates.length && ended && !busy && missingRaw) {
        const now = Date.now();
        if (!record.lastRawReplayAt || now - record.lastRawReplayAt >= 900) {
          record.lastRawReplayAt = now;
          requestRawBridgeReplay(taskId, record.rawBridgeToken);
        }
        if (!record.rawMissingSince) record.rawMissingSince = now;
        // Wait briefly for raw bridge replay; if Doubao did not expose an
        // unwatermarked raw field, gracefully fall back to image_ori / high-res
        // preview rather than discarding already generated images.
        if (now - record.rawMissingSince >= 4_500) allowDegradedFallback = true;
      } else if (candidates.length && !missingRaw) record.rawMissingSince = 0;
      if (candidates.length && (!record.rawBridgeToken || !missingRaw || allowDegradedFallback) && stableFor >= STABLE_WINDOW && !busy && ended) {
        record.returning = true;
        if (record.phaseEvents) emitPhase(taskId, 'returning', { progress: 0 });
        // If some candidates have rawImageUrl and tiny decorative siblings do not,
        // prefer the verified raw candidates unless none have rawImageUrl.
        const selectedCandidates = missingRaw && candidates.some(item => !!item.rawImageUrl)
          ? candidates.filter(item => !!item.rawImageUrl || !!item.oriImageUrl || Number(item.width || 0) >= 256)
          : candidates;
        const degradedRawFallback = selectedCandidates.some(item => !item.rawImageUrl);
        const images = [];
        try {
          for (const item of selectedCandidates) {
            if (!active.has(taskId)) return;
            let imageDataUrl = '';
            let imageBlob = null;
            try {
              imageBlob = await fetchCandidateBlob(item);
              // blob:/data: 地址无法在扩展后台恢复，必须内联；HTTPS 大图改为只
              // 回传地址，避免多张 base64 同时驻留导致渲染进程内存尖峰崩溃。
              const mustInline = !/^https:\/\//i.test(item.imageUrl);
              if (imageBlob && (mustInline || imageBlob.size <= INLINE_IMAGE_BYTES)) {
                imageDataUrl = await blobToDataUrl(imageBlob);
              }
            } catch (error) {
              // The worker can fetch the verified HTTPS original if page-side
              // decoding fails. Blob URLs cannot be recovered outside the page.
              if (!/^https:\/\//i.test(item.imageUrl)) throw error;
            } finally { imageBlob = null; }
            images.push({ imageUrl: item.imageUrl, imageDataUrl, width: item.width, height: item.height, fingerprint: item.fingerprint });
            // 让出事件循环，使上一张的临时缓冲尽快被回收。
            await yieldToEventLoop();
          }
        } catch (error) {
          if (!active.has(taskId)) return;
          dispose(taskId);
          emit(taskId, 'needs-attention', { code: 'image-read-failed', error: String(error?.message || '豆包图片读取失败，请打开结果页后继续。') });
          return;
        }
        if (!active.has(taskId)) return;
        dispose(taskId);
        const first = images[0] || {};
        emit(taskId, 'image-reply', { phase: 'complete', degradedRawFallback, images, imageUrl: first.imageUrl || '', imageDataUrl: first.imageDataUrl || '', fingerprint: key, imageWidth: first.width || 0, imageHeight: first.height || 0 });
        return;
      }
      if (Date.now() - startedAt >= REPLY_TIMEOUT || (record.deadlineAt && Date.now() >= record.deadlineAt)) {
        dispose(taskId); emit(taskId, 'needs-attention', { code: 'reply-timeout', error: '豆包回复超时，未自动重发。' }); return;
      }
      schedule(generationBusy() ? 450 : 700);
    }
  }

  function findAttachmentInput(anchor = null) {
    const root = anchor ? composerRoot(anchor) : null;
    const scoped = [...(root?.querySelectorAll?.('input[type="file"]') || [])];
    const all = [...(document.querySelectorAll?.('input[type="file"]') || [])];
    const candidates = scoped.length ? scoped : all;
    return candidates.reverse().find(element => element && element.isConnected !== false && !element.disabled) || null;
  }

  function findAttachmentButton(anchor = null, clicked = new Set()) {
    const root = anchor ? composerRoot(anchor) : document;
    const scoped = [...(root?.querySelectorAll?.('button,[role="button"]') || [])];
    const candidates = scoped.length ? scoped : [...(document.querySelectorAll?.('button,[role="button"]') || [])];
    const usable = candidates.filter(element => visible(element) && !element.disabled && !clicked.has(element));
    const description = element => `${element.getAttribute?.('aria-label') || ''} ${element.getAttribute?.('title') || ''} ${textOf(element)} ${element.className || ''} ${element.outerHTML || ''}`.toLowerCase();
    return usable.find(element => /attach|upload|add (?:file|photo|image)|image upload|paperclip|附件|上传|添加图片|选择图片|本地图片|文件/.test(description(element)))
      || usable.find(element => /^\s*\+\s*$/.test(textOf(element)) || /aria-label=["'][^"']*(?:add|plus|更多)[^"']*["']|data-icon=["']plus["']|icon-plus|lucide-plus/.test(description(element)))
      || null;
  }

  async function openAttachmentInput(anchor, timeout = 10_000) {
    const clicked = new Set(); const startedAt = Date.now();
    while (Date.now() - startedAt < timeout) {
      const input = findAttachmentInput(anchor); if (input) return input;
      const button = findAttachmentButton(anchor, clicked);
      if (button) { clicked.add(button); button.click(); }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    return null;
  }

  function attachmentMarkers(input = null) {
    const selectors = '[data-testid*="attachment" i],[aria-label*="attachment" i],[class*="attachment" i],[data-testid*="upload" i],[class*="upload" i],[data-testid*="file" i],[class*="file" i]';
    const root = composerRoot(input);
    const nodes = root?.querySelectorAll?.(selectors) || document.querySelectorAll(selectors) || [];
    return [...nodes].filter(visible);
  }

  function attachmentPreviewImages(input) {
    const root = composerRoot(input);
    const candidates = [...(root?.querySelectorAll?.('img') || [])];
    if (!candidates.length && root === document) candidates.push(...(document.querySelectorAll?.('img') || []));
    return [...new Set(candidates)].filter(image => {
      const marker = `${image.alt || ''} ${image.getAttribute?.('aria-label') || ''} ${image.className || ''}`.toLowerCase();
      return visible(image) && !/avatar|profile|logo|icon|emoji/.test(marker);
    });
  }

  function attachmentPreviewState(image) {
    return `${image?.currentSrc || image?.src || image?.getAttribute?.('src') || ''}|${Number(image?.naturalWidth || 0)}x${Number(image?.naturalHeight || 0)}|${image?.complete === false ? 'loading' : 'complete'}`;
  }

  function isLoadedAttachmentPreview(image) {
    return !!image && image.complete !== false && Number(image.naturalWidth || 0) >= 64 && Number(image.naturalHeight || 0) >= 64 &&
      !/^data:image\/svg|^about:blank/i.test(String(image.currentSrc || image.src || ''));
  }

  function findFreshAttachmentPreview(previews, baselinePreviews) {
    return (previews || []).find(image => !baselinePreviews?.has(image) || baselinePreviews.get(image) !== attachmentPreviewState(image)) || null;
  }

  function attachmentReadyEvidence(marker, preview) {
    // Upload completion must not depend on a send button disabled by an empty prompt.
    if (marker && (attachmentIsBusy(marker) || attachmentIsError(marker))) return false;
    return !!((marker && attachmentIsComplete(marker)) || isLoadedAttachmentPreview(preview));
  }

  function attachmentMarkerState(element) {
    const attrs = ['data-state', 'aria-busy', 'aria-valuenow', 'aria-valuemax', 'role', 'title', 'aria-label'];
    const values = attrs.map(name => `${name}:${element?.getAttribute?.(name) || ''}`).join('|');
    return `${values}|class:${element?.className || ''}|text:${textOf(element).slice(0, 300)}`;
  }

  function attachmentProgress(element) {
    const ariaNow = Number(element?.getAttribute?.('aria-valuenow'));
    if (Number.isFinite(ariaNow) && (element?.getAttribute?.('role') === 'progressbar' || element?.getAttribute?.('aria-valuemax'))) return Math.max(0, Math.min(100, ariaNow));
    const source = [
      element?.getAttribute?.('aria-valuenow'),
      element?.getAttribute?.('data-progress'),
      element?.getAttribute?.('value'),
      textOf(element)
    ].filter(Boolean).join(' ');
    const match = source.match(/(?:^|\s|[(:])([0-9]{1,3})(?:\s*%|\s*\/\s*100\b)/);
    if (!match) return null;
    const value = Number(match[1]);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
  }

  function attachmentIsBusy(element) {
    const progress = attachmentProgress(element);
    if (progress != null && progress < 100) return true;
    const state = `${element?.getAttribute?.('data-state') || ''} ${element?.getAttribute?.('aria-busy') || ''} ${textOf(element)}`.toLowerCase();
    return element?.getAttribute?.('aria-busy') === 'true' || /uploading|processing|loading|上传中|处理中|加载中/.test(state);
  }

  function attachmentIsError(element) {
    const state = `${element?.getAttribute?.('data-state') || ''} ${element?.getAttribute?.('aria-label') || ''} ${textOf(element)}`.toLowerCase();
    return /upload[- ]?failed|upload[- ]?error|failed|error|上传失败|上传错误|处理失败/.test(state);
  }

  function attachmentIsComplete(element) {
    if (!element) return false;
    if (attachmentIsError(element)) return false;
    const progress = attachmentProgress(element);
    if (progress != null && progress < 100) return false;
    if (attachmentIsBusy(element) && progress !== 100) return false;
    const state = `${element.getAttribute?.('data-state') || ''} ${element.getAttribute?.('aria-label') || ''} ${textOf(element)}`.toLowerCase();
    return progress === 100 || /uploaded|complete|completed|ready|已上传|完成|就绪/.test(state);
  }

  function uploadHasStalled(lastProgressAt, now = Date.now()) {
    return now - Number(lastProgressAt || 0) >= UPLOAD_INACTIVITY_TIMEOUT;
  }

  async function waitForAttachment(taskId, input, baselineMarkers, baselinePreviews = new Map(), expectedCount = 1, options = {}) {
    let lastActivityAt = Date.now();
    let targetMarker = null;
    let lastProgress = -1;
    let emittedProgress = -1;
    let lastBusy = false;
    let readySince = 0;
    let incompleteSince = 0;
    let lastState = { expectedCount, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: 0, busy: false, error: false };
    while (active.has(taskId)) {
      const currentInput = findAttachmentInput(input) || input;
      const markers = attachmentMarkers(currentInput);
      const previousTarget = targetMarker;
      if (!targetMarker || !markers.includes(targetMarker)) targetMarker = markers.find(element => !baselineMarkers.has(element) || baselineMarkers.get(element) !== attachmentMarkerState(element)) || null;
      const progress = targetMarker ? (attachmentProgress(targetMarker) ?? -1) : -1;
      const progressAdvanced = progress > lastProgress;
      const busy = !!targetMarker && attachmentIsBusy(targetMarker);
      if ((!previousTarget && targetMarker) || progressAdvanced || busy !== lastBusy) lastActivityAt = Date.now();
      lastBusy = busy;
      if (progressAdvanced) lastProgress = progress;
      if (progress >= 0 && progress !== emittedProgress) {
        emittedProgress = progress;
        emitPhase(taskId, 'uploading', { progress: progress / 100 });
      }
      if (targetMarker && attachmentIsError(targetMarker)) return options.details ? { ok: false, code: 'marker-error', ...lastState } : false;
      const previews = attachmentPreviewImages(currentInput);
      const freshPreviews = previews.filter(image => !baselinePreviews.has(image) || baselinePreviews.get(image) !== attachmentPreviewState(image));
      const freshMarkers = markers.filter(element => !baselineMarkers.has(element) || baselineMarkers.get(element) !== attachmentMarkerState(element));
      const sendReady = !!findSendButton();
      const completePreviews = freshPreviews.filter(isLoadedAttachmentPreview).length;
      const completeMarkers = freshMarkers.filter(attachmentIsComplete).length;
      const busyMarkers = freshMarkers.filter(attachmentIsBusy);
      const errorMarkers = freshMarkers.filter(attachmentIsError);
      const readyCount = Math.max(completePreviews, completeMarkers, expectedCount === 1 && attachmentReadyEvidence(targetMarker, freshPreviews[0]) ? 1 : 0);
      const inputFileCount = Number(currentInput?.files?.length || 0);
      lastState = { expectedCount, readyCount, previewCount: freshPreviews.length, markerCount: freshMarkers.length, inputFileCount, busy: busyMarkers.length > 0, error: errorMarkers.length > 0 };
      if (readyCount >= expectedCount && !busyMarkers.length && !errorMarkers.length) {
        if (!readySince) readySince = Date.now();
        if (Date.now() - readySince >= 800) return options.details ? { ok: true, ...lastState } : true;
        incompleteSince = 0;
      } else {
        readySince = 0;
        if (expectedCount > 1 && sendReady && readyCount > 0 && !busyMarkers.length && !errorMarkers.length) {
          if (!incompleteSince) incompleteSince = Date.now();
          if (Date.now() - incompleteSince >= INCOMPLETE_ATTACHMENT_TIMEOUT) return options.details ? { ok: false, code: 'incomplete', ...lastState } : false;
        } else incompleteSince = 0;
      }
      if (uploadHasStalled(lastActivityAt)) return options.details ? { ok: false, code: 'stalled', ...lastState } : false;
      await new Promise(resolve => setTimeout(resolve, 350));
    }
    return options.details ? { ok: false, code: 'cancelled', ...lastState } : false;
  }

  async function attachImagesDetailed(blobs, taskId = '') {
    const values = (blobs || []).filter(Boolean);
    if (!values.length) return { ok: true, expectedCount: 0, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: 0 };
    emitPhase(taskId, 'uploading', { progress: 0 });
    const initialInput = findAttachmentInput();
    const baselineMarkers = new Map(attachmentMarkers(initialInput).map(element => [element, attachmentMarkerState(element)]));
    const baselinePreviews = new Map(attachmentPreviewImages(initialInput).map(image => [image, attachmentPreviewState(image)]));
    let input = initialInput;
    if (!input) input = await openAttachmentInput(findInput(), 10_000);
    if (!input || typeof DataTransfer === 'undefined') return { ok: false, code: 'input-unavailable', expectedCount: values.length, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: 0 };
    try {
      const transfer = new DataTransfer();
      values.forEach((blob, index) => {
        const file = typeof File !== 'undefined' ? new File([blob], `quickdraw-source-${String(index + 1).padStart(2, '0')}.png`, { type: blob.type || 'image/png' }) : blob;
        transfer.items.add(file);
      });
      input.files = transfer.files;
      if (Number(input.files?.length || 0) !== values.length) return { ok: false, code: 'file-picker-overwrite', expectedCount: values.length, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: Number(input.files?.length || 0) };
      input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
      return await waitForAttachment(taskId, input, baselineMarkers, baselinePreviews, values.length, { details: true });
    } catch { return { ok: false, code: 'dispatch-failed', expectedCount: values.length, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: Number(input.files?.length || 0) }; }
  }

  async function attachImages(blobs, taskId = '') { return (await attachImagesDetailed(blobs, taskId)).ok; }

  async function attachImage(blob, taskId = '') { return attachImages(blob ? [blob] : [], taskId); }

  async function fillPrompt(taskId, prompt) {
    let attempted = false;
    let observed = '';
    for (let attempt = 0; attempt < PROMPT_FILL_ATTEMPTS; attempt++) {
      if (!active.has(taskId)) return { ok: false, code: 'cancelled', attempted, observed };
      const input = await waitUntil(() => findInput(), attempt ? 1_000 : 2_000);
      if (!input) continue;
      attempted = true;
      if (!setInputValue(input, prompt)) continue;
      const verified = await waitUntil(() => {
        const current = findInput();
        observed = inputText(current);
        return current && promptMatches(observed, prompt) ? current : false;
      }, PROMPT_READBACK_TIMEOUT);
      if (verified) return { ok: true, input: verified, observed };
      // Uploads and controlled rich editors can replace the node after the
      // input event. The next bounded attempt deliberately re-queries it;
      // attachments are already ready and are never uploaded again here.
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    return { ok: false, code: attempted ? 'readback-mismatch' : 'input-unavailable', attempted, observed };
  }

  async function start(taskId, prompt, mode = 'mindmap', imageDataUrl = '', imageDataUrls = [], rawBridgeToken = '', requestText = '') {
    if (active.size) {
      emit(taskId, 'needs-attention', { code: 'busy', error: '豆包专用标签页正在处理其他任务。' });
      return;
    }
    const reservation = { taskId, mode, stage: 'hydrating', deadlineAt: 0, rawBridgeToken: String(rawBridgeToken || '') };
    active.set(taskId, reservation);
    emitPhase(taskId, 'hydrating', { progress: 0 });
    const hydrated = await waitUntil(() => {
      if (authRequiredPage()) return { auth: true };
      const input = findInput();
      return input ? { input } : false;
    }, HYDRATE_TIMEOUT);
    if (active.get(taskId) !== reservation) return;
    if (hydrated?.auth) {
      dispose(taskId);
      emit(taskId, 'needs-attention', { code: 'auth-required', error: '豆包页面需要登录或完成验证，任务已暂停。请完成后点击“继续任务”。' });
      return;
    }
    const input = hydrated?.input || null;
    if (!input) {
      dispose(taskId);
      emit(taskId, 'needs-attention', { code: 'not-ready', error: '未找到豆包输入框，请先等待页面加载完成。' });
      return;
    }
    if (generationBusy()) { dispose(taskId); emit(taskId, 'needs-attention', { error: '豆包正在生成其他回复，未发送新需求。' }); return; }
    const imageValues = mode === 'image-edit' ? (Array.isArray(imageDataUrls) && imageDataUrls.length ? imageDataUrls : (imageDataUrl ? [imageDataUrl] : [])) : [];
    reservation.stage = mode === 'image-edit' && imageValues.length ? 'uploading' : 'sending';
    const imageBlobs = mode === 'image-edit' ? (await Promise.all(imageValues.map(value => dataUrlToBlob(value)))).filter(Boolean) : [];
    if (mode === 'image-edit' && imageValues.length) {
      const upload = imageBlobs.length === imageValues.length && imageBlobs.length ? await attachImagesDetailed(imageBlobs, taskId) : { ok: false, code: 'invalid-image-data', expectedCount: imageValues.length, readyCount: 0, previewCount: 0, markerCount: 0, inputFileCount: 0 };
      if (!upload.ok) {
        dispose(taskId);
        const count = Number(upload.readyCount || 0), expected = Number(upload.expectedCount || imageValues.length || 0);
        const detail = upload.code === 'incomplete' && expected > 1 ? `豆包只确认了 ${count}/${expected} 张图片同时就绪，未发送需求。` : '图片上传失败或长时间没有可验证进展，未发送需求。';
        emit(taskId, 'needs-attention', { code: 'image-upload-failed', stage: 'uploading', expectedImageCount: expected, readyImageCount: count, error: detail });
        return;
      }
    }
    const sentRequestText = String(requestText || prompt || '');
    const baseline = mode === 'image-edit' ? assistantTurns() : assistantMessages();
    const baselineHashes = baseline.map(message => message.fingerprint);
    const baselineElements = new Set(baseline.map(message => message.element));
    const baselineUsers = userMessages(sentRequestText);
    const baselineUserElements = new Set(baselineUsers.map(message => message.element));
    const baselineUserHashes = new Set(baselineUsers.map(message => message.fingerprint));
    const baselineTurnFingerprints = new Map(baseline.map(message => [message.element, message.fingerprint]));
    const baselineUserKeys = new Set(baselineUsers.map(message => message.messageId).filter(Boolean));
    const record = { taskId, mode, stage: 'sending', phaseEvents: true, rawBridgeToken: String(rawBridgeToken || ''), requestText: sentRequestText, requestMessageId: '', allowLegacyMarker: false, baselineHashes, baselineElements, baselineTurnFingerprints, baselineUserElements, baselineUserHashes, baselineUserKeys, observer: null, timeout: null, pollTimer: null, stabilityTimer: null, sawBusy: false, lastImageKey: '', lastImageChangedAt: 0, lastRawReplayAt: 0 };
    active.set(taskId, record);
    requestRawBridgeReplay(taskId, record.rawBridgeToken);
    emit(taskId, 'ready');
    emitPhase(taskId, 'sending', { progress: 0 });
    const filled = await fillPrompt(taskId, prompt);
    if (active.get(taskId) !== record) return;
    if (!filled.ok) {
      dispose(taskId);
      const error = filled.code === 'input-unavailable' ? '未找到可用的豆包编辑器，未写入或发送内容。' : '豆包编辑器写入后完整需求回读校验未通过，未发送内容。';
      emit(taskId, 'needs-attention', { code: filled.code === 'input-unavailable' ? 'prompt-input-unavailable' : 'prompt-readback-failed', stage: 'sending', error });
      return;
    }
    const send = await waitUntil(() => findSendButton(), 3_000).then(found => found ? findSendButton() : null);
    if (active.get(taskId) !== record) return;
    if (!send) {
      dispose(taskId);
      emit(taskId, 'needs-attention', { code: 'send-control-not-found', error: '未找到豆包发送控件，未发送内容。' });
      return;
    }
    send.click();
    const confirmedMessage = await waitUntil(() => {
      if (generationBusy()) record.sawBusy = true;
      return findTaskRequest(record);
    }, SEND_TIMEOUT);
    if (active.get(taskId) !== record) return;
    if (!confirmedMessage) {
      dispose(taskId);
      emit(taskId, 'needs-attention', { code: 'send-uncertain', error: '无法确认豆包是否已发送，未自动重试。' });
      return;
    }
    record.baselineHashes = baselineHashes;
    record.requestFingerprint = requestFingerprintFor(confirmedMessage);
    record.requestMessageId = String(confirmedMessage?.messageId || '');
    record.stage = 'generating';
    emit(taskId, 'send-confirmed', { baselineHashes, requestFingerprint: record.requestFingerprint, requestMessageId: record.requestMessageId });
    if (mode !== 'image-edit') { dispose(taskId); return; }
    watchReply(record);
  }

  async function resumeSending(record) {
    const found = await waitUntil(() => {
      return findTaskRequest(record);
    }, Math.max(1_000, Math.min(SEND_TIMEOUT, Number(record.deadlineAt || 0) - Date.now())));
    if (!active.has(record.taskId)) return;
    if (!found) {
      dispose(record.taskId);
      emit(record.taskId, 'needs-attention', { code: 'send-uncertain', error: '恢复后无法确认豆包是否已发送，未自动重试。' });
      return;
    }
    record.requestFingerprint = requestFingerprintFor(found);
    record.requestMessageId = String(found.messageId || record.requestMessageId || '');
    emitPhase(record.taskId, 'sending', { progress: 1 });
    emit(record.taskId, 'send-confirmed', { baselineHashes: record.baselineHashes || [], requestFingerprint: record.requestFingerprint, requestMessageId: record.requestMessageId });
    if (record.mode !== 'image-edit') { dispose(record.taskId); return; }
    watchReply(record);
  }

  function resume(taskId, baselineHashes, requestFingerprint, deadlineAt, mode = 'mindmap', stage = 'generating', rawBridgeToken = '', requestText = '', requestMessageId = '') {
    if (active.has(taskId)) return;
    if (active.size) throw new Error('无法确认原请求，未自动重发。');
    if (stage !== 'sending' && !requestFingerprint) throw new Error('无法确认原请求，未自动重发。');
    const record = { taskId, mode, phaseEvents: true, stage, rawBridgeToken: String(rawBridgeToken || ''), requestText: String(requestText || ''), requestMessageId: String(requestMessageId || ''), allowLegacyMarker: true, requestFingerprint: String(requestFingerprint || ''), deadlineAt, baselineHashes: Array.isArray(baselineHashes) ? baselineHashes : [], baselineElements: new Set(), baselineUserElements: null, baselineUserKeys: null, observer: null, timeout: null, pollTimer: null, stabilityTimer: null, sawBusy: false, lastImageKey: '', lastImageChangedAt: 0, lastRawReplayAt: 0 };
    active.set(taskId, record);
    requestRawBridgeReplay(taskId, record.rawBridgeToken);
    emit(taskId, 'resumed');
    const resumeStage = ['sending', 'generating', 'returning'].includes(stage) ? stage : 'generating';
    emitPhase(taskId, resumeStage, { progress: 0 });
    if (stage === 'sending') resumeSending(record).catch(error => { dispose(taskId); emit(taskId, 'needs-attention', { code: 'content-error', error: String(error?.message || '豆包页面恢复失败。') }); });
    else watchReply(record);
  }

  function probeTask(taskId, mode = 'mindmap', renewUntil = 0, baselineHashes = [], requestFingerprint = '', requestText = '', requestMessageId = '') {
    const record = active.get(taskId);
    if (record) {
      if (Number(renewUntil) > Date.now()) record.deadlineAt = Number(renewUntil);
      return { active: true, stage: record.stage || 'generating', requestFound: !!(record.requestFingerprint || record.requestMessageId), requestFingerprint: record.requestFingerprint || '', requestMessageId: record.requestMessageId || '' };
    }
    const request = findTaskRequest({ taskId, mode, requestFingerprint: String(requestFingerprint || ''), requestText: String(requestText || ''), requestMessageId: String(requestMessageId || ''), baselineUserElements: null, baselineUserKeys: null });
    if (!request) return { active: false, requestFound: false, busy: generationBusy() };
    const baseline = new Set(Array.isArray(baselineHashes) ? baselineHashes.map(String) : []);
    const fresh = (mode === 'image-edit' ? assistantTurns() : assistantMessages()).filter(message => {
      if (baseline.has(message.fingerprint)) return false;
      return isAfter(request.element, message.element);
    });
    const latest = latestWholeMessage(fresh);
    const candidate = mode === 'image-edit' ? imageCandidate(latest, { taskId }) : null;
    return {
      active: false, stage: candidate || latest ? 'generating' : 'sending', requestFound: true,
      requestFingerprint: requestFingerprintFor(request), busy: generationBusy(), hasReply: !!latest,
      replyText: latest?.text || '', replyFingerprint: latest?.fingerprint || '',
      imageUrl: candidate?.imageUrl || '', imageFingerprint: candidate?.fingerprint || '', requestMessageId: request.messageId || ''
    };
  }

  function handle(message, sender) {
    if (!message || message.type !== 'qd-ai-doubao-command') return false;
    if (!globalThis.chrome?.runtime?.id || sender?.id !== chrome.runtime.id) return false;
    const taskId = String(message.taskId || '');
    if (!taskId) return false;
    if (message.action === 'readiness') {
      const input = findInput();
      return { ok: true, ready: !!input, auth: authRequiredPage() };
    }
    if (message.action === 'start') { start(taskId, String(message.prompt || ''), message.mode || 'mindmap', String(message.imageDataUrl || ''), Array.isArray(message.imageDataUrls) ? message.imageDataUrls : [], String(message.rawBridgeToken || ''), String(message.requestText ?? message.prompt ?? '')).catch(error => { dispose(taskId); emit(taskId, 'needs-attention', { code: 'content-error', error: String(error?.message || '豆包页面处理失败。') }); }); return true; }
    if (message.action === 'resume') { try { resume(taskId, message.baselineHashes, message.requestFingerprint, message.deadlineAt, message.mode || 'mindmap', message.stage || 'generating', String(message.rawBridgeToken || ''), String(message.requestText || ''), String(message.requestMessageId || '')); } catch (error) { dispose(taskId); emit(taskId, 'needs-attention', { code: 'content-error', error: String(error?.message || '豆包页面恢复失败。') }); } return true; }
    if (message.action === 'probe') return { ok: true, state: probeTask(taskId, message.mode || 'mindmap', message.renewUntil, message.baselineHashes, message.requestFingerprint, String(message.requestText || ''), String(message.requestMessageId || '')) };
    if (message.action === 'stop') { dispose(taskId); return true; }
    if (message.action === 'ping') { emit(taskId, 'ready'); return true; }
    return false;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { handle, extractAssistantText, watchReply, resume, start, probeTask, attachImage, attachImages, attachImagesDetailed, findAttachmentButton, openAttachmentInput, fillPrompt, findInput, inputText, editableText, normalizePromptText, promptSemanticText, promptMatches, bubbleMatchesPrompt, stripBubbleModePrefix, setInputValue, waitForAttachment, uploadHasStalled, active, hash, assistantMessages, assistantTurns, userMessages, taskRequest, imageCandidates, imageCandidate, dedupeImageCandidates, imageSourceKey, assistantActionBar, streamingBusyText, findImageReply, hasCompletionEvidence, generationBusy, findSendButton, acceptRawBridgeMessage, attachmentMarkers, attachmentPreviewImages, attachmentPreviewState, isLoadedAttachmentPreview, findFreshAttachmentPreview, attachmentReadyEvidence, attachmentProgress, attachmentIsComplete, attachmentIsError };
  globalThis.chrome?.runtime?.onMessage?.addListener((message, sender, sendResponse) => {
    const handled = handle(message, sender);
    if (!handled) return false;
    sendResponse?.(handled === true ? { ok: true } : handled);
    return false;
  });
})();
