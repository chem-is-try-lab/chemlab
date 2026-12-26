export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== undefined && v !== null && v !== false) {
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const child of [children].flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export class DrawerController {
  constructor(rootEl, toastEl, onClose, onOpen = null) {
    this.rootEl = rootEl;
    this.toastEl = toastEl;
    this.onClose = onClose;
    this.onOpen = onOpen;
    this.currentName = null;
    this.onCleanup = null;
    this.onExit = null;
    this.locked = false;
    this.toastTimer = null;
  }

  showToast(message, durationMs = 2800) {
    if (message instanceof Node) {
      this.toastEl.innerHTML = '';
      this.toastEl.appendChild(message);
    } else {
      this.toastEl.textContent = message;
    }
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
    }, durationMs);
  }

  open(name, title, renderBody, onCleanup = null, options = {}) {
    const prevName = this.currentName;
    if (this.onCleanup) {
      try {
        this.onCleanup();
      } catch {
        // ignore cleanup error
      }
      this.onCleanup = null;
    }
    if (prevName && prevName !== name && this.onExit) {
      try {
        this.onExit();
      } catch {
        // ignore exit error
      }
      this.onExit = null;
    }

    this.currentName = name;
    this.locked = Boolean(options.lockClose);
    this.onCleanup = onCleanup;
    if (options.onExit !== undefined) {
      this.onExit = options.onExit;
    }
    this.rootEl.innerHTML = '';

    const body = el('div', { class: 'drawer-body' });
    renderBody(body);

    const isQuestionMode = Boolean(options.questionMode || options.fullscreen);
    document.body?.classList?.toggle('question-mode-open', isQuestionMode);

    const headActions = el('div', { class: 'drawer-head-actions' }, [
      options.headerExtra || null,
      options.lockClose
        ? null
        : el('button', {
            class: 'btn',
            style: 'min-height:36px;padding:4px 12px',
            text: 'Close',
            onClick: () => this.close()
          })
    ]);

    const titleText = typeof title === 'string' ? title : title?.textContent || 'Drawer';
    const titleEl = el('h2', { class: 'drawer-title' }, [
      typeof title === 'string' ? title : title
    ]);

    const card = el('div', {
      class: `drawer-card ${options.fullscreen ? 'fullscreen' : ''} ${options.questionMode ? 'question-mode' : ''} ${options.wide ? 'wide' : ''}`,
      role: 'dialog',
      'aria-label': titleText
    }, [
      el('div', { class: 'drawer-head' }, [
        titleEl,
        headActions
      ]),
      body
    ]);

    const backdrop = el(
      'div',
      {
        class: `drawer-backdrop ${options.cinematic ? 'cinematic' : ''} ${options.fullscreen ? 'fullscreen' : ''} ${options.questionMode ? 'question-mode' : ''} ${options.wide ? 'wide' : ''} ${options.upperMid ? 'upper-mid' : ''}`,
        onClick: (e) => {
          if (e.target === backdrop && !this.locked) this.close();
        }
      },
      [card]
    );

    this.rootEl.appendChild(backdrop);
    this.onOpen?.();
  }

  close(force = false) {
    if (!this.currentName) return;
    if (this.locked && !force) return;
    this.locked = false;
    if (this.onCleanup) {
      try {
        this.onCleanup();
      } catch {
        // ignore cleanup error
      }
      this.onCleanup = null;
    }
    if (this.onExit) {
      try {
        this.onExit();
      } catch {
        // ignore exit error
      }
      this.onExit = null;
    }
    this.currentName = null;
    this.rootEl.innerHTML = '';
    document.body?.classList?.remove('question-mode-open');
    this.onClose?.();
  }

  /**
   * Re-render a scrollable container without losing the user's current scrollTop position.
   */
  static preserveScroll(scrollEl, renderFn) {
    if (!scrollEl) {
      renderFn();
      return;
    }
    const y = scrollEl.scrollTop;
    renderFn();
    scrollEl.scrollTop = y;
    requestAnimationFrame(() => {
      if (scrollEl.isConnected) scrollEl.scrollTop = y;
    });
  }
}
