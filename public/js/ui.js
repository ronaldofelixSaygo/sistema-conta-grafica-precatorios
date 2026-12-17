// Helpers de UI: toast, modal, formatação, render de tabelas.
window.UI = (() => {
  const toastEl = document.getElementById('toast');
  const modalBg = document.getElementById('modal-bg');
  const modalTitle = document.getElementById('modal-title');
  const modalBody  = document.getElementById('modal-body');

  function toast(msg, kind='ok') {
    toastEl.className = `toast show ${kind}`;
    toastEl.textContent = msg;
    setTimeout(() => toastEl.className = 'toast', 3000);
  }

  function openModal(title, html, opts = {}) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBg.classList.remove('hidden');
    const modalEl = document.getElementById('modal');
    if (modalEl) {
      modalEl.classList.toggle('modal-large', !!opts.large);
    }
  }
  function closeModal() {
    modalBg.classList.add('hidden');
    modalBody.innerHTML = '';
    const modalEl = document.getElementById('modal');
    if (modalEl) modalEl.classList.remove('modal-large');
  }
  // Fechar SÓ via:
  //   - botão ✕ do header (intenção explícita)
  //   - botão Cancelar/Salvar do form (chamam closeModal programaticamente)
  // ESC e clique fora do modal NÃO fecham, pra evitar perda acidental de dados.
  document.getElementById('modal-close').onclick = closeModal;
  modalBg.addEventListener('click', e => {
    // intencionalmente vazio: clique no backdrop não fecha
    // (se quiser permitir, troque pra: if (e.target === modalBg) closeModal();)
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (modalBg.classList.contains('hidden')) return;
    // Modal aberto + ESC → impede fechar e qualquer side-effect do navegador
    e.preventDefault();
    e.stopPropagation();
  }, true /* capture phase: roda antes de qualquer outro handler */);

  const fmtMoney = v => (v === null || v === undefined || isNaN(v))
    ? '—'
    : (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Number(v)).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const fmtNum = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR');

  const fmtDate = v => {
    if (!v) return '—';
    const d = new Date(v); if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-BR');
  };
  const fmtDateTime = v => {
    if (!v) return '—';
    const d = new Date(v); if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('pt-BR');
  };

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  // sort (opcional): { idx, dir: 'asc'|'desc' } — torna os cabeçalhos clicáveis.
  // Use UI.sortRows() para ordenar e UI.bindSort() para ligar o clique.
  function table({ cols, rows, empty='Sem registros', sort=null }) {
    if (!rows || !rows.length) return `<div class="muted small" style="padding:1rem">${empty}</div>`;
    const thead = cols.map((c, i) => {
      const sortable = sort && c.label && c.sortable !== false;
      const cls = [c.align==='right' ? 'num' : '', sortable ? 'th-sort' : '', sortable && sort.idx === i ? 'th-sorted' : ''].filter(Boolean).join(' ');
      const arrow = sortable ? `<span class="sort-arrow">${sort.idx === i ? (sort.dir === 'desc' ? '▼' : '▲') : '↕'}</span>` : '';
      const attrs = sortable ? ` data-sort-idx="${i}" data-first-dir="${c.firstDir || 'asc'}" title="Ordenar por ${escapeHtml(c.label)}"` : '';
      return `<th class="${cls}"${attrs}>${escapeHtml(c.label)}${arrow}</th>`;
    }).join('');
    const trs = rows.map(r => {
      const tds = cols.map(c => {
        const raw = typeof c.get === 'function' ? c.get(r) : r[c.key];
        const html = c.html ? raw : escapeHtml(raw);
        return `<td class="${c.align==='right'?'num':''}">${html ?? ''}</td>`;
      }).join('');
      return `<tr>${tds}</tr>`;
    }).join('');
    return `<table class="table"><thead><tr>${thead}</tr></thead><tbody>${trs}</tbody></table>`;
  }

  // Ordena uma cópia das linhas pela coluna sort.idx. Cada coluna pode ter
  // sortVal(r) (número, data ou texto); senão usa get(r)/r[key].
  // Valores vazios vão sempre para o fim.
  function sortRows(rows, cols, sort) {
    if (!sort || sort.idx == null || !cols[sort.idx]) return rows;
    const c = cols[sort.idx];
    const val = r => {
      const v = typeof c.sortVal === 'function' ? c.sortVal(r) : (typeof c.get === 'function' ? c.get(r) : r[c.key]);
      return v instanceof Date ? v.getTime() : v;
    };
    const m = sort.dir === 'desc' ? -1 : 1;
    return rows.map(r => [r, val(r)]).sort(([, x], [, y]) => {
      const ex = x == null || x === '' || x === '—', ey = y == null || y === '' || y === '—';
      if (ex || ey) return ex === ey ? 0 : (ex ? 1 : -1);
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * m;
      return String(x).localeCompare(String(y), 'pt-BR', { numeric: true, sensitivity: 'base' }) * m;
    }).map(([r]) => r);
  }
  function bindSort(container, sort, redraw) {
    if (!container) return;
    container.querySelectorAll('th[data-sort-idx]').forEach(th => {
      th.onclick = () => {
        const i = Number(th.dataset.sortIdx);
        if (sort.idx === i) sort.dir = sort.dir === 'asc' ? 'desc' : 'asc';
        else { sort.idx = i; sort.dir = th.dataset.firstDir || 'asc'; }
        redraw();
      };
    });
  }

  return { toast, openModal, closeModal, fmtMoney, fmtNum, fmtDate, fmtDateTime, escapeHtml, table, sortRows, bindSort };
})();
