// 零依赖 CSP 合规内置默认弹窗与轻提示（无内联 style / onclick，可由宿主通过 uiAdapter 覆盖）

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function defaultOpenModal(options = {}) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const existing = document.querySelector('.cme-modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'cme-modal-backdrop';
    backdrop.setAttribute('role', 'presentation');

    const dialog = document.createElement('div');
    dialog.className = 'cme-modal' + (options.wide ? ' is-wide' : '');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', String(options.title || '操作'));

    const header = document.createElement('div');
    header.className = 'cme-modal-head';
    const titleEl = document.createElement('h3');
    titleEl.className = 'cme-modal-title';
    titleEl.textContent = String(options.title || '');
    const closeIcon = document.createElement('button');
    closeIcon.type = 'button';
    closeIcon.className = 'cme-modal-close';
    closeIcon.setAttribute('aria-label', '关闭');
    closeIcon.textContent = '×';
    header.appendChild(titleEl);
    header.appendChild(closeIcon);

    const body = document.createElement('div');
    body.className = 'cme-modal-body';
    if (options.contentHtml) {
      body.innerHTML = String(options.contentHtml);
    }

    const footer = document.createElement('div');
    footer.className = 'cme-modal-foot';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'cme-btn cme-btn-ghost';
    cancelBtn.textContent = String(options.cancelText || '取消');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'cme-btn cme-btn-primary';
    confirmBtn.textContent = String(options.confirmText || '确定');

    if (!options.hideCancel) footer.appendChild(cancelBtn);
    footer.appendChild(confirmBtn);

    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.appendChild(footer);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    let closed = false;
    function finish(val) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus(); } catch {}
      }
      resolve(val);
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish(null);
      }
    }

    closeIcon.addEventListener('click', () => finish(null));
    cancelBtn.addEventListener('click', () => finish(null));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) finish(null);
    });
    document.addEventListener('keydown', onKey);

    let submitting = false;
    confirmBtn.addEventListener('click', async () => {
      if (submitting) return;
      if (typeof options.onConfirm !== 'function') {
        finish(true);
        return;
      }
      submitting = true;
      confirmBtn.disabled = true;
      try {
        const res = await options.onConfirm(body, { close: finish });
        if (res === false) {
          submitting = false;
          confirmBtn.disabled = false;
          return;
        }
        finish(res);
      } catch {
        submitting = false;
        confirmBtn.disabled = false;
      }
    });

    if (typeof options.buildContent === 'function') {
      try {
        options.buildContent(body, { close: finish });
      } catch {}
    }

    const firstInput = body.querySelector('input, textarea, select');
    try {
      (firstInput || confirmBtn).focus();
    } catch {}
  });
}

export function defaultPrompt(message, options = {}) {
  const value = String(options.value == null ? '' : options.value);
  const title = String(options.title || '输入');
  return defaultOpenModal({
    title,
    confirmText: options.confirmText || '确定',
    cancelText: options.cancelText || '取消',
    contentHtml:
      '<div class="cme-modal-field">' +
        '<label for="cme-prompt-input">' + escapeHtml(message || '') + '</label>' +
        '<input type="text" id="cme-prompt-input" value="' + escapeHtml(value) + '">' +
      '</div>',
    onConfirm(body) {
      const el = body.querySelector('#cme-prompt-input');
      return el ? el.value : '';
    },
  });
}

let toastTimer = null;
export function defaultNotify(message) {
  if (typeof document === 'undefined' || !message) return;
  let el = document.querySelector('.cme-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'cme-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = String(message);
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, 2400);
}
