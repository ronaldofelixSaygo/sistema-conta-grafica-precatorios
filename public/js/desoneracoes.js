window.VIEW_desoneracoes = (() => {
  let listCache = [];
  let parceirosCache = [];
  let clientesCache = [];

  const STEP_LABELS = {
    DOCS_DESPACHANTE:  '1. Docs do Despachante',
    EMISSAO_DMI:       '2. Emissão DMI',
    EMISSAO_NF:        '3. NFs (espelho) p/ validação',
    VALIDACAO_NF:      '4. Validação NFs',
    ENVIO_NF_OFICIAL:  '5. NFs Finais',
    PROTOCOLO_ICMS:    '6. Protocolo ICMS',
    CONCLUIDO:         '✓ Concluído',
  };
  const STEP_ORDER = ['DOCS_DESPACHANTE','EMISSAO_DMI','EMISSAO_NF','VALIDACAO_NF','ENVIO_NF_OFICIAL','PROTOCOLO_ICMS'];
  const ETAPA_DOC_TIPOS = {
    DOCS_DESPACHANTE: ['DUIMP','DI','DI_JUSTIFICATIVA','CI','PL','PI','AFRMM','BL','AWB','CRT','CCT','OUTRO'],
    EMISSAO_DMI:      ['DMI','OUTRO'],
    EMISSAO_NF:       ['OUTRO'],
    VALIDACAO_NF:     ['OUTRO'],
    ENVIO_NF_OFICIAL: ['NF_FINAL','OUTRO'],
    PROTOCOLO_ICMS:   ['DESPACHO','CONTA_GRAFICA','OUTRO'],
  };
  function isStepReached(d, target) {
    // True se a desoneração já alcançou (ou passou) a etapa "target"
    if (d.status === 'CONCLUIDA' || d.status === 'AGUARDANDO_APROVACAO') return true;
    const curIdx = STEP_ORDER.indexOf(d.currentStep);
    const tgtIdx = STEP_ORDER.indexOf(target);
    return curIdx >= tgtIdx;
  }

  const MODAL_LABELS = { MARITIMO:'Marítimo', AEREO:'Aéreo', RODOVIARIO:'Rodoviário' };

  function statusPill(s) {
    const m = {
      EM_ANDAMENTO: 'amber', AGUARDANDO_APROVACAO: 'blue',
      CONCLUIDA: 'green', CANCELADA: 'red',
    };
    const labels = {
      EM_ANDAMENTO: 'Em andamento', AGUARDANDO_APROVACAO: 'Aguardando aprovação',
      CONCLUIDA: 'Concluída', CANCELADA: 'Cancelada',
    };
    return `<span class="pill ${m[s]||'amber'}">${labels[s] || s}</span>`;
  }

  async function render() {
    const el = document.getElementById('view-desoneracoes');
    el.innerHTML = '<div class="muted">Carregando...</div>';
    try {
      // PERF: TTL de 15s na listagem — POST/PUT já invalida via API.mutate,
      // então TTL só protege navegação repetida (abrir e fechar modal etc.).
      [listCache, parceirosCache, clientesCache] = await Promise.all([
        API.get('/api/desoneracoes', null, { ttl: 15000 }),
        API.get('/api/parceiros', null, { ttl: 60000 }).catch(() => []),
        API.get('/api/clientes', null, { ttl: 30000 }).catch(() => []),
      ]);
      drawList();
    } catch (e) { el.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`; }
  }

  // Filtros/ordenação mantidos no módulo (sobrevivem a re-render).
  const flt = { de: '', ate: '', cli: '', step: '', status: '', parc: '', modal: '' };
  const sortState = { idx: 0, dir: 'desc' };
  const localYmd = v => { const d = new Date(v); if (isNaN(d)) return ''; const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const stepIdx = r => r.status === 'CONCLUIDA' || r.currentStep === 'CONCLUIDO' ? STEP_ORDER.length : STEP_ORDER.indexOf(r.currentStep);

  function drawList() {
    const el = document.getElementById('view-desoneracoes');
    // REGRA: só CLIENTE (do próprio cadastro) ou STAFF (ADM/SAYGO) podem criar
    // uma nova desoneração. Parceiros só atuam nas etapas atribuídas a eles.
    const canCreate = AUTH.isStaff() || AUTH.role() === 'CLIENT';
    const sel = (v, cur) => String(v) === String(cur) ? ' selected' : '';
    const modais = [...new Set(listCache.map(r => r.modal).filter(Boolean))];

    el.innerHTML = `
      <div class="list-filters">
        <label class="f"><span>De</span><input type="date" id="des-de" value="${flt.de}"></label>
        <label class="f"><span>Até</span><input type="date" id="des-ate" value="${flt.ate}"></label>
        <label class="f grow"><span>Cliente</span><select id="des-cli"><option value="">Todos clientes</option>${clientesCache.map(c => `<option value="${c.id}"${sel(c.id, flt.cli)}>${UI.escapeHtml(c.nome)}</option>`).join('')}</select></label>
        <label class="f"><span>Etapa</span><select id="des-step" data-no-combo>
          <option value="">Todas etapas</option>
          ${STEP_ORDER.map(s => `<option value="${s}"${sel(s, flt.step)}>${STEP_LABELS[s]}</option>`).join('')}
          <option value="CONCLUIDO"${sel('CONCLUIDO', flt.step)}>${STEP_LABELS.CONCLUIDO}</option>
        </select></label>
        <label class="f"><span>Status</span><select id="des-status" data-no-combo>
          <option value="">Todos status</option>
          <option value="EM_ANDAMENTO"${sel('EM_ANDAMENTO', flt.status)}>Em andamento</option>
          <option value="AGUARDANDO_APROVACAO"${sel('AGUARDANDO_APROVACAO', flt.status)}>Aguardando aprovação</option>
          <option value="CONCLUIDA"${sel('CONCLUIDA', flt.status)}>Concluída</option>
          <option value="CANCELADA"${sel('CANCELADA', flt.status)}>Cancelada</option>
        </select></label>
        <label class="f"><span>Modal</span><select id="des-modal" data-no-combo><option value="">Todos</option>${modais.map(m => `<option value="${m}"${sel(m, flt.modal)}>${MODAL_LABELS[m] || m}</option>`).join('')}</select></label>
        <label class="f"><span>Parceiro (escritório / despachante)</span><select id="des-parc"><option value="">Todos parceiros</option>${parceirosCache.map(p => `<option value="${p.id}"${sel(p.id, flt.parc)}>${UI.escapeHtml(p.nome)}</option>`).join('')}</select></label>
        <button class="btn small" id="des-clear" type="button">Limpar</button>
        ${canCreate ? '<button class="btn primary" id="des-new" style="margin-left:auto">+ Nova desoneração</button>' : ''}
      </div>
      <div id="des-kpis"></div>
      <div class="muted small" id="des-count" style="margin:.4rem 0"></div>
      <div id="des-table"></div>`;

    const bind = (id, key) => {
      const inp = document.getElementById(id);
      const h = () => { flt[key] = inp.value; applyFilters(); };
      inp.addEventListener('change', h);
      if (inp.type === 'date') inp.addEventListener('input', h);
    };
    bind('des-de', 'de'); bind('des-ate', 'ate'); bind('des-cli', 'cli'); bind('des-step', 'step');
    bind('des-status', 'status'); bind('des-modal', 'modal'); bind('des-parc', 'parc');
    document.getElementById('des-clear').onclick = () => { Object.keys(flt).forEach(k => flt[k] = ''); drawList(); };
    if (canCreate) document.getElementById('des-new').onclick = openCreateForm;
    applyFilters();
  }
  function applyFilters() {
    const rows = listCache.filter(r => {
      const d = localYmd(r.createdAt);
      if (flt.de && d < flt.de) return false;
      if (flt.ate && d > flt.ate) return false;
      if (flt.cli && String(r.cliente?.id) !== flt.cli) return false;
      if (flt.step && r.currentStep !== flt.step) return false;
      if (flt.status && r.status !== flt.status) return false;
      if (flt.modal && r.modal !== flt.modal) return false;
      if (flt.parc && !(r.steps || []).some(s => s.parceiroId === flt.parc)) return false;
      return true;
    });
    drawKpis(rows);
    const cnt = document.getElementById('des-count');
    if (cnt) cnt.textContent = rows.length === listCache.length
      ? `${rows.length} desoneração(ões)`
      : `${rows.length} de ${listCache.length} desoneração(ões)`;
    drawTable(rows);
  }
  function drawKpis(rows) {
    const el = document.getElementById('des-kpis'); if (!el) return;
    const val = r => Number(r.valorIcmsDesonerado) || 0;
    const agg = pred => { const f = rows.filter(pred); return { n: f.length, v: f.reduce((s, r) => s + val(r), 0) }; };
    const ativas = agg(r => r.status !== 'CANCELADA');
    const andam  = agg(r => r.status === 'EM_ANDAMENTO');
    const aguard = agg(r => r.status === 'AGUARDANDO_APROVACAO');
    const concl  = agg(r => r.status === 'CONCLUIDA');
    const mar    = agg(r => r.status !== 'CANCELADA' && r.modal === 'MARITIMO');
    const aer    = agg(r => r.status !== 'CANCELADA' && r.modal === 'AEREO');
    const parada = agg(r => r.status === 'EM_ANDAMENTO' && r.currentStep === 'DOCS_DESPACHANTE');
    const qtd = n => `${UI.fmtNum(n)} processo${n === 1 ? '' : 's'}`;
    const card = (cls, l, v, sub) => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="v sm">${v}</div><div class="s">${sub}</div></div>`;
    el.innerHTML = `<div class="kpi-grid">
      ${card('', 'ICMS desonerado total', UI.fmtMoney(ativas.v), qtd(ativas.n) + ' · sem canceladas')}
      ${card('a', 'Em andamento', UI.fmtMoney(andam.v), qtd(andam.n))}
      ${card('b', 'Aguardando aprovação', UI.fmtMoney(aguard.v), qtd(aguard.n))}
      ${card('g', 'Concluídas', UI.fmtMoney(concl.v), qtd(concl.n))}
      ${card('p', 'Marítimo', UI.fmtMoney(mar.v), qtd(mar.n))}
      ${card('p', 'Aéreo', UI.fmtMoney(aer.v), qtd(aer.n))}
      ${card('r', 'Parados em Docs do Despachante', UI.fmtNum(parada.n), 'etapa 1 · aguardando documentos')}
    </div>`;
  }
  const TABLE_COLS = [
    { label: 'Quando', firstDir: 'desc', get: r => UI.fmtDateTime(r.createdAt), sortVal: r => new Date(r.createdAt).getTime() || null },
    { label: 'Cliente', get: r => r.cliente?.nome },
    { label: 'Nº Processo', get: r => r.numeroProcesso || '—' },
    { label: 'DUIMP/DI', get: r => r.duimpDi || '—' },
    { label: 'Modal', get: r => MODAL_LABELS[r.modal] || r.modal },
    { label: 'Etapa', get: r => STEP_LABELS[r.currentStep] || r.currentStep, sortVal: stepIdx },
    { label: 'ICMS desonerado', align:'right', firstDir: 'desc', get: r => UI.fmtMoney(r.valorIcmsDesonerado||0), sortVal: r => Number(r.valorIcmsDesonerado) || 0 },
    { label: 'Status', html: true, get: r => statusPill(r.status), sortVal: r => r.status },
    { label: '', html: true, get: r => `<button class="btn small" data-open="${r.id}">Abrir</button>` },
  ];
  function drawTable(rows) {
    const html = UI.table({
      cols: TABLE_COLS,
      rows: UI.sortRows(rows, TABLE_COLS, sortState),
      sort: sortState,
      empty: listCache.length ? 'Nenhuma desoneração com esses filtros.' : 'Nenhuma desoneração.',
    });
    const tbl = document.getElementById('des-table');
    tbl.innerHTML = html;
    UI.bindSort(tbl, sortState, () => drawTable(rows));
    tbl.onclick = e => {
      const id = e.target.getAttribute('data-open');
      if (id) openDetail(id);
    };
  }

  // ─────────────────────────────────────────────────────────────────────
  // Formulário de criação
  // ─────────────────────────────────────────────────────────────────────
  async function openCreateForm() {
    UI.openModal('Nova desoneração', `
      <form id="form-des" class="form-grid">
        <div class="full"><label>Cliente *</label>
          <select name="clienteId" required><option value="">—</option>
            ${clientesCache.map(c => `<option value="${c.id}">${UI.escapeHtml(c.nome)}</option>`).join('')}
          </select>
          <div class="muted small" style="margin-top:.2rem">O escritório responsável e o despachante são vinculados automaticamente pelo cadastro do cliente.</div>
        </div>
        <div><label>Modal *</label>
          <select name="modal" required>
            <option value="">—</option>
            <option value="MARITIMO">Marítimo</option>
            <option value="AEREO">Aéreo</option>
            <option value="RODOVIARIO">Rodoviário</option>
          </select>
        </div>
        <div><label>Tipo do documento *</label>
          <select name="tipoDocImport" required>
            <option value="">—</option>
            <option value="DUIMP">DUIMP</option>
            <option value="DI">DI (Declaração de Importação)</option>
          </select>
          <div class="muted small" style="margin-top:.2rem">Se DI, será necessário anexar também a declaração de justificativa na etapa 1.</div>
        </div>
        <div><label>DUIMP/DI *</label><input name="duimpDi" placeholder="ex: 26/0123456-7" required></div>
        <div><label>Nº Processo *</label><input name="numeroProcesso" placeholder="número de controle do cliente" required></div>
        <div><label>Valor mercadoria (R$)</label><input type="number" step="0.01" name="valorMercadoria" placeholder="opcional"></div>
        <div class="full muted small" style="border-top:1px solid var(--bd);padding-top:.4rem;margin-top:.2rem">
          ℹ O <strong>valor do ICMS a desonerar</strong> é lido automaticamente da <strong>DMI</strong> anexada na etapa <strong>Emissão DMI</strong> (campo "ICMS Comp. C/Gráfica"). Se a leitura falhar, é possível informá-lo na aprovação.
        </div>
        <div class="full form-actions">
          <button type="button" class="btn" id="des-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Criar</button>
        </div>
      </form>`);
    document.getElementById('des-cancel').onclick = UI.closeModal;
    document.getElementById('form-des').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        clienteId: Number(fd.get('clienteId')),
        modal: fd.get('modal'),
        duimpDi: fd.get('duimpDi') || null,
        numeroProcesso: fd.get('numeroProcesso') || null,
        valorMercadoria: fd.get('valorMercadoria') ? Number(fd.get('valorMercadoria')) : null,
        tipoDocImport: fd.get('tipoDocImport') || null,
      };
      try {
        const r = await API.post('/api/desoneracoes', payload);
        UI.toast('Desoneração criada'); UI.closeModal();
        await render();
        openDetail(r.id);
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }

  // ─────────────────────────────────────────────────────────────────────
  // Tela de detalhe (modal grande, stepper horizontal)
  // ─────────────────────────────────────────────────────────────────────
  // Cache dos tipos de documento (code → label) — usado pra mostrar rótulo
  // amigável em vez do código nas linhas de documento. Atualiza com TTL.
  let docTipoLabelMap = null;
  async function getDocTipoLabels() {
    if (docTipoLabelMap) return docTipoLabelMap;
    try {
      const tipos = await API.get('/api/desoneracoes/doc-tipos?all=1', null, { ttl: 60000 });
      docTipoLabelMap = Object.fromEntries((tipos || []).map(t => [t.code, t.label]));
    } catch { docTipoLabelMap = {}; }
    return docTipoLabelMap;
  }

  async function openDetail(id) {
    let d, tipoLabels;
    try {
      [d, tipoLabels] = await Promise.all([
        API.get(`/api/desoneracoes/${id}`),
        getDocTipoLabels(),
      ]);
    } catch (e) { return UI.toast(e.message, 'err'); }
    window._desoneracaoTipoLabels = tipoLabels;

    // ⚠ ATENÇÃO: isStaff aqui é só ADM/SAYGO. Antes incluía PARTNER ESCRITORIO,
    // o que vazava poderes que devem ser exclusivos do staff (excluir documento,
    // aprovar, trocar parceiro da etapa). Parceiros agem nas etapas deles via
    // `step.podeAtuar` retornado pelo backend.
    const isStaff = AUTH.isStaff();
    // Cliente dono do processo pode também cancelar e participar como solicitante.
    const isOwnerClient = AUTH.role() === 'CLIENT' && AUTH.user()?.clienteId === d.clienteId;
    const stepperHtml = renderStepperHorizontal(d);
    const painelHtml = renderPainel(d, isStaff, isOwnerClient);
    // NFs agora ficam integradas dentro de renderDocs (etapas 3-5).
    const docsHtml = renderDocs(d, isStaff);
    const histHtml = renderHistorico(d);

    UI.openModal(`Desoneração — ${UI.escapeHtml(d.cliente?.nome || '')}`, `
      <div class="muted small" style="margin-bottom:.6rem">
        ${UI.escapeHtml(d.cliente?.nome || '')} · DUIMP ${UI.escapeHtml(d.duimpDi || '—')} · Modal ${MODAL_LABELS[d.modal]} · ${statusPill(d.status)}
        ${d.valorIcmsDesonerado ? ` · ICMS desonerar: <strong>${UI.fmtMoney(d.valorIcmsDesonerado)}</strong>` : ''}
        ${d.cancelReason ? `<div class="err small" style="margin-top:.3rem">Cancelada: ${UI.escapeHtml(d.cancelReason)}</div>` : ''}
      </div>
      ${stepperHtml}
      <div style="display:flex;flex-direction:column;gap:1rem">
        ${painelHtml}
        ${docsHtml}
        ${histHtml}
      </div>`, { large: true });
    bindDetailActions(d, isStaff);
  }

  // Stepper horizontal — régua de etapas no topo
  function renderStepperHorizontal(d) {
    const all = [...STEP_ORDER, 'CONCLUIDO'];
    const items = all.map((etapa, i) => {
      const step = (d.steps || []).find(x => x.etapa === etapa);
      const done = step?.completedAt || (etapa === 'CONCLUIDO' && d.status === 'CONCLUIDA');
      const active = d.currentStep === etapa && d.status === 'EM_ANDAMENTO';
      const aguardando = etapa === 'CONCLUIDO' && d.status === 'AGUARDANDO_APROVACAO';
      const cls = done ? 'done' : (active || aguardando) ? 'active' : 'pending';
      const icon = done ? '✓' : (i + 1);
      const responsavel = renderRespLabel(d, step);
      return `<div class="step ${cls}">
        <div class="ico">${icon}</div>
        <div class="label">${STEP_LABELS[etapa]}</div>
        ${responsavel ? `<div class="sub">${responsavel}</div>` : ''}
      </div>`;
    }).join('');
    return `<div class="stepper-h">${items}</div>`;
  }

  function renderStepper(d) {
    const items = [...STEP_ORDER, 'CONCLUIDO'].map((s) => {
      const step = (d.steps || []).find(x => x.etapa === s);
      const done = step?.completedAt || (s === 'CONCLUIDO' && d.status === 'CONCLUIDA');
      const active = d.currentStep === s && d.status === 'EM_ANDAMENTO';
      const aguardando = s === 'CONCLUIDO' && d.status === 'AGUARDANDO_APROVACAO';
      const cor = done ? 'green' : (active || aguardando) ? 'blue' : 'gray';
      const icon = done ? '✓' : (active || aguardando) ? '●' : '○';
      const responsavelLabel = renderRespLabel(d, step);
      return `<div style="display:flex;gap:.5rem;padding:.4rem;align-items:flex-start">
        <div style="color:var(--${cor});font-weight:700">${icon}</div>
        <div style="flex:1;font-size:11px">
          <div style="font-weight:600">${STEP_LABELS[s]}</div>
          ${responsavelLabel ? `<div class="muted">👤 ${responsavelLabel}</div>` : ''}
          ${step?.completedAt ? `<div class="muted small">${UI.fmtDate(step.completedAt)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
    return `<div class="panel" style="padding:.4rem">${items}</div>`;
  }

  // Retorna o label do responsável: parceiro do step (se houver) ou "Cliente" se
  // a config diz que é o cliente.
  function renderRespLabel(d, step) {
    if (!step) return '';
    if (step.parceiro?.nome) return UI.escapeHtml(step.parceiro.nome);
    const cfg = step.config;
    if (cfg?.responsavelTipo === 'CLIENTE') return `Cliente: ${UI.escapeHtml(d.cliente?.nome || '')}`;
    if (cfg?.responsavelTipo === 'CLIENTE_OU_PARCEIRO') return `Cliente${cfg.kindCode ? ` ou ${cfg.kindCode}` : ''}`;
    return cfg?.label || '';
  }

  // Bloco "Voltar etapa": botão + formulário (etapa destino + motivo).
  // Permissão e etapas possíveis vêm do backend (d.podeRetornar / d.etapasRetornaveis).
  function renderRetorno(d) {
    if (!d.podeRetornar || !(d.etapasRetornaveis || []).length) return '';
    const opts = d.etapasRetornaveis.slice().reverse()
      .map(e => `<option value="${e}">${STEP_LABELS[e] || e}</option>`).join('');
    return `
      <div id="des-retorno-box" style="display:none;margin-top:.7rem;padding:.7rem;border:1px solid var(--amber, #f59e0b);border-radius:8px;background:rgba(245,158,11,.06)">
        <div style="font-weight:600;margin-bottom:.4rem">↩ Voltar o processo para uma etapa anterior</div>
        <div class="muted small" style="margin-bottom:.5rem">As etapas a partir do destino serão reabertas e precisarão ser concluídas novamente. Se o destino for a etapa 3 ou 4, as validações das NFs são zeradas para nova validação. Documentos já anexados são mantidos — o responsável exclui/substitui o que estiver errado.</div>
        <label class="small">Voltar para</label>
        <select id="des-retorno-etapa" style="width:100%;margin-bottom:.5rem">${opts}</select>
        <label class="small">Motivo (obrigatório)</label>
        <textarea id="des-retorno-motivo" rows="2" style="width:100%" placeholder="Ex.: NF de saída final emitida com CFOP errado"></textarea>
        <div class="form-actions" style="margin-top:.5rem">
          <button class="btn" id="des-retorno-cancel">Cancelar</button>
          <button class="btn warn" id="des-retorno-confirm" style="background:#f59e0b;color:#fff;border-color:#f59e0b">Confirmar retorno</button>
        </div>
      </div>`;
  }
  // Aviso quando a etapa atual foi reaberta por um retorno (mostra o motivo).
  function renderAvisoRetorno(d) {
    const ultimo = (d.eventos || []).find(e => e.acao === 'ETAPA_AVANCADA' || e.acao === 'ETAPA_RETORNADA');
    if (!ultimo || ultimo.acao !== 'ETAPA_RETORNADA' || ultimo.etapa !== d.currentStep) return '';
    return `<div class="small" style="margin:.4rem 0;padding:.5rem .7rem;border-left:3px solid #f59e0b;background:rgba(245,158,11,.08);border-radius:0 6px 6px 0">
      ↩ <strong>Etapa reaberta</strong> por ${UI.escapeHtml(ultimo.byUser?.name || '—')} em ${UI.fmtDateTime(ultimo.createdAt)}<br>
      <span class="muted">${UI.escapeHtml(ultimo.descricao || '')}</span>
    </div>`;
  }

  function renderPainel(d, isStaff, isOwnerClient = false) {
    const canCancel = isStaff || isOwnerClient;
    if (d.status === 'CONCLUIDA') {
      return `<div class="panel">
        <h3>Concluída em ${UI.fmtDateTime(d.concludedAt)}</h3>
        ${d.movimentacaoId ? `<div class="muted small">Movimentação #${d.movimentacaoId} criada no extrato do cliente.</div>` : ''}
      </div>`;
    }
    if (d.status === 'CANCELADA') {
      return `<div class="panel"><h3>Cancelada</h3>${d.cancelReason ? `<p>${UI.escapeHtml(d.cancelReason)}</p>` : ''}</div>`;
    }
    if (d.status === 'AGUARDANDO_APROVACAO') {
      // Aprovar: STAFF ou o próprio cliente dono. Parceiro NÃO aprova.
      const canApprove = isStaff || isOwnerClient;
      return `<div class="panel">
        <h3>Aguardando aprovação</h3>
        <p class="muted small">Todas as etapas foram concluídas. Confira os dados abaixo e aprove pra criar a movimentação no extrato do cliente.</p>
        <table class="table"><tbody>
          <tr><td>Cliente</td><td>${UI.escapeHtml(d.cliente?.nome)}</td></tr>
          <tr><td>DUIMP/DI</td><td>${UI.escapeHtml(d.duimpDi || '—')}</td></tr>
          <tr><td>Valor ICMS desonerado <span class="muted small">(lido da DMI)</span></td><td class="num">${
            (d.valorIcmsDesonerado && d.valorIcmsDesonerado > 0)
              ? UI.fmtMoney(d.valorIcmsDesonerado)
              : (canApprove
                  ? `<input id="des-icms-manual" type="number" step="0.01" min="0" placeholder="não lido — informe" style="width:200px;padding:6px 8px;background:var(--s1);border:1px solid var(--bd2);border-radius:6px">`
                  : '—')
          }</td></tr>
        </tbody></table>
        ${(!d.valorIcmsDesonerado || d.valorIcmsDesonerado <= 0) ? '<div class="muted small" style="color:var(--amber)">⚠ Não foi possível ler o "ICMS Comp. C/Gráfica" da DMI. Informe o valor manualmente para concluir.</div>' : ''}
        ${(canApprove || canCancel || d.podeRetornar) ? `
          <div class="form-actions" style="margin-top:.6rem">
            ${canCancel ? '<button class="btn danger" id="des-cancel-btn">Cancelar desoneração</button>' : ''}
            ${d.podeRetornar ? '<button class="btn" id="des-retorno-btn">↩ Voltar etapa</button>' : ''}
            ${canApprove ? '<button class="btn primary" id="des-approve-btn">✓ Aprovar e criar movimentação</button>' : ''}
          </div>` : ''}
        ${renderRetorno(d)}
      </div>`;
    }
    // EM_ANDAMENTO
    const cur = (d.steps || []).find(s => s.etapa === d.currentStep);
    const podeAvancar = !!cur?.podeAtuar;
    const respLabel = renderRespLabel(d, cur);
    return `<div class="panel">
      <h3>Etapa atual: ${STEP_LABELS[d.currentStep]}</h3>
      <div class="muted small" style="margin:.3rem 0">Responsável: <strong>${respLabel || '—'}</strong></div>
      ${renderAvisoRetorno(d)}
      ${isStaff ? `
        <div style="display:flex;gap:.6rem;align-items:center;margin:.5rem 0">
          <label class="muted small">Trocar parceiro:</label>
          <select id="step-parc" style="flex:1">
            <option value="">—</option>
            ${parceirosCache.map(p => `<option value="${p.id}" ${cur?.parceiroId===p.id?'selected':''}>${UI.escapeHtml(p.nome)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      <div class="form-actions">
        ${canCancel ? '<button class="btn danger" id="des-cancel-btn">Cancelar processo</button>' : ''}
        ${d.podeRetornar ? '<button class="btn" id="des-retorno-btn">↩ Voltar etapa</button>' : ''}
        ${podeAvancar ? '<button class="btn primary" id="des-advance-btn">Avançar etapa →</button>' : ''}
      </div>
      ${renderRetorno(d)}
      ${!podeAvancar ? `<div class="muted small" style="margin-top:.4rem">⚠ Esta etapa precisa ser avançada pelo responsável: <strong>${respLabel}</strong>.</div>` : ''}
      <div class="muted small" style="margin-top:.4rem">Documentos obrigatórios são verificados ao avançar.</div>
    </div>`;
  }

  function renderNotas(d, isStaff) {
    // Esta seção só faz sentido a partir da etapa EMISSAO_NF (etapa 3).
    // Antes disso, mostra apenas um aviso explicativo.
    const reached = isStepReached(d, 'EMISSAO_NF');
    if (!reached) {
      return `<div class="panel">
        <h3>Notas Fiscais</h3>
        <div class="muted small">⏳ Disponível após a etapa <strong>Emissão DMI</strong>. O cliente faz o upload das NFs aqui quando a DMI for devolvida pelo escritório.</div>
      </div>`;
    }

    const cur = (d.steps || []).find(s => s.etapa === d.currentStep);
    const podeAtuarAgora = !!cur?.podeAtuar || isStaff;
    const podeAdicionar = podeAtuarAgora && d.currentStep === 'EMISSAO_NF';
    const podeValidar   = podeAtuarAgora && d.currentStep === 'VALIDACAO_NF';
    // Exclusão: enquanto a etapa "Emissão NFs" estiver ativa (staff também)
    const podeRemover   = podeAtuarAgora && d.currentStep === 'EMISSAO_NF';
    // Etapa "NFs Finais": cliente anexa o PDF oficial de cada NF validada.
    const podeAnexarOficial = podeAtuarAgora && d.currentStep === 'ENVIO_NF_OFICIAL';

    const linhas = (d.notas || []).map(n => {
      const temOficial = !!(n.oficialBytes || n.oficialNome);
      const tipoNf = n.tipo === 'SAIDA' ? 'NF Saída' : (n.tipo === 'ENTRADA' ? 'NF Entrada' : 'NF');
      return `
      <div class="doc-row">
        <div class="doc-tipo">${tipoNf}</div>
        <div class="doc-file">
          <div class="doc-file-item">
            <span class="doc-name" title="${UI.escapeHtml(n.oficialNome || n.numero)}">📄 ${UI.escapeHtml(n.oficialNome || n.numero)}</span>
            ${temOficial ? `<a class="doc-download" href="/api/desoneracoes/notas/${n.id}/oficial?download=1" download="${UI.escapeHtml(n.oficialNome||'nf.pdf')}" title="Baixar">⬇</a>` : ''}
          </div>
          ${n.validada ? '<span class="pill green small" style="margin-top:.2rem">Validada</span>' : ''}
          ${podeAnexarOficial && n.validada && !temOficial ? '<span class="pill amber small" style="margin-top:.2rem">Falta NF final</span>' : ''}
        </div>
        <div class="doc-actions">
          ${temOficial ? `<button class="btn small" data-nf-view="${n.id}" data-nf-name="${UI.escapeHtml(n.oficialNome||'nf.pdf')}" title="Visualizar">👁</button>` : ''}
          ${podeValidar && !n.validada ? `<button class="btn small" data-nf-validar="${n.id}" title="Validar">✓</button>` : ''}
          ${podeRemover ? `<button class="btn small danger" data-nf-del="${n.id}" title="Excluir">✕</button>` : ''}
          ${podeAnexarOficial && n.validada ? `<label class="btn primary small btn-anexar" style="cursor:pointer" title="${temOficial?'Substituir':'Anexar'} NF final">📎 ${temOficial?'Substituir':'Anexar NF final'}<input type="file" data-nf-oficial="${n.id}" style="display:none" accept=".pdf,image/*"></label>` : ''}
        </div>
      </div>`;
    }).join('');
    return `<div class="panel">
      <h3>Notas Fiscais</h3>
      ${d.notas?.length
        ? `<div class="doc-grid">${linhas}</div>`
        : '<div class="muted small">Sem NFs anexadas.</div>'}
      ${podeAdicionar ? `<div style="margin-top:.6rem">
        <label class="btn primary btn-anexar" style="cursor:pointer">
          📎 Anexar NF(s)
          <input type="file" id="nf-upload" multiple accept=".pdf,.xml,image/*" style="display:none">
        </label>
        <div class="muted small" style="margin-top:.3rem">Selecione 1 ou mais arquivos de NF. O parceiro escritório vai conferir e validar.</div>
      </div>` : ''}
      ${podeAnexarOficial ? '<div class="muted small" style="margin-top:.6rem">Anexe o PDF final/oficial de cada NF validada. Todas precisam ter a NF final para avançar ao Protocolo ICMS.</div>' : ''}
    </div>`;
  }

  // Documentos previstos por ETAPA (linha-a-linha). CTE_AWB_BL unifica os
  // antigos BL e CCT — admin pode renomear/criar tipos novos em Parâmetros.
  // Etapa 1: DI/DUIMP é determinado pelo tipoDocImport da desoneração.
  const DOCS_PREVISTOS_POR_ETAPA = {
    DOCS_DESPACHANTE: ['PL','PI'],
    EMISSAO_DMI:      ['DMI'],
    ENVIO_NF_OFICIAL: ['NF_FINAL'],
    PROTOCOLO_ICMS:   ['DESPACHO','CONTA_GRAFICA'],
  };
  // Docs do despachante que variam conforme o modal de transporte.
  // AFRMM só é exigido no marítimo; o conhecimento de transporte muda: BL/AWB/CRT.
  function docsDespachantePorModal(modal) {
    if (modal === 'AEREO') return ['AWB'];
    if (modal === 'RODOVIARIO') return ['CRT'];
    return ['AFRMM','BL']; // MARITIMO (e fallback)
  }
  function renderDocs(d, isStaff) {
    const docs = d.documentos || [];
    const cur = (d.steps || []).find(s => s.etapa === d.currentStep);
    const podeAtuarAgora = (isStaff || cur?.podeAtuar) && d.status === 'EM_ANDAMENTO';

    const rowsByEtapa = {};
    for (const etapa of ['DOCS_DESPACHANTE','EMISSAO_DMI','ENVIO_NF_OFICIAL','PROTOCOLO_ICMS']) {
      rowsByEtapa[etapa] = [...DOCS_PREVISTOS_POR_ETAPA[etapa]];
    }
    // Docs que variam por modal (AFRMM só marítimo; transporte BL/AWB/CRT)
    rowsByEtapa.DOCS_DESPACHANTE.push(...docsDespachantePorModal(d.modal));
    // Etapa 1 ganha DUIMP ou DI+JUSTIFICATIVA conforme tipoDocImport
    if (d.tipoDocImport === 'DI') {
      rowsByEtapa.DOCS_DESPACHANTE.unshift('CI');
      rowsByEtapa.DOCS_DESPACHANTE.unshift('DI_JUSTIFICATIVA');
      rowsByEtapa.DOCS_DESPACHANTE.unshift('DI');
    } else if (d.tipoDocImport === 'DUIMP') {
      rowsByEtapa.DOCS_DESPACHANTE.unshift('DUIMP');
    } else {
      // Fallback (desonerações antigas sem tipoDocImport setado): mantém DUIMP
      rowsByEtapa.DOCS_DESPACHANTE.unshift('DUIMP');
    }

    function renderLinha(etapa, tipo) {
      const reached = isStepReached(d, etapa);
      const isCurrent = d.currentStep === etapa;
      const arquivos = docs.filter(x => x.tipo === tipo);
      const tem = arquivos.length > 0;
      const podeAnexarNessaEtapa = isCurrent && podeAtuarAgora;
      // Excluir: quem pode atuar na etapa atual também pode excluir o que ele
      // (ou outro responsável) anexou — enquanto a etapa não foi avançada.
      const podeExcluir = isCurrent && podeAtuarAgora && d.status === 'EM_ANDAMENTO';

      const disabled = !reached && !tem;
      const statusText = !reached ? (isCurrent ? 'Aguardando anexo' : '⏳ Aguardando etapa anterior')
                       : tem ? '' : (isCurrent ? 'Aguardando anexo' : 'Não anexado');

      // Bloco do(s) arquivo(s): nome + ícone de download inline
      const arquivosHtml = arquivos.length
        ? arquivos.map(a => `
            <div class="doc-file-item">
              <span class="doc-name" title="${UI.escapeHtml(a.nome)}">📄 ${UI.escapeHtml(a.nome)}</span>
              <a class="doc-download" href="/api/desoneracoes/documentos/${a.id}?download=1" download="${UI.escapeHtml(a.nome)}" title="Baixar">⬇</a>
            </div>`).join('')
        : `<span class="muted small">${statusText || '—'}</span>`;

      // Ações fixas à direita
      const acoesHtml = (() => {
        if (!reached) return ''; // etapa futura: nenhum botão
        const primeiro = arquivos[0];
        return `
          ${tem ? `<button class="btn small" data-doc-view="${primeiro.id}" data-doc-name="${UI.escapeHtml(primeiro.nome)}" title="Visualizar">👁</button>` : ''}
          ${tem && podeExcluir ? `<button class="btn small danger" data-doc-del="${primeiro.id}" title="Excluir">✕</button>` : ''}
          ${podeAnexarNessaEtapa ? `
            <label class="btn primary small btn-anexar" style="cursor:pointer" title="${tem?'Adicionar outro':'Anexar'} ${tipo}">
              📎 ${tem?'Adicionar':'Anexar'}
              <input type="file" data-doc-upload="${tipo}" style="display:none" accept=".pdf,.xml,image/*,.zip">
            </label>` : ''}`;
      })();

      const tipoRotulo = (window._desoneracaoTipoLabels?.[tipo]) || tipo;
      return `<div class="doc-row ${disabled?'disabled':''}">
        <div class="doc-tipo" title="${UI.escapeHtml(tipo)}">${UI.escapeHtml(tipoRotulo)}</div>
        <div class="doc-file">${arquivosHtml}</div>
        <div class="doc-actions">${acoesHtml}</div>
      </div>`;
    }

    // 5 etapas operacionais. EMISSAO_NF (3) e VALIDACAO_NF (4) ficam entre
    // EMISSAO_DMI e PROTOCOLO_ICMS. Re-anexo de NF rejeitada acontece dentro
    // da própria EMISSAO_NF — o fluxo volta pra etapa 3 quando o parceiro
    // rejeita alguma NF na etapa 4.
    const todasEtapas = [
      'DOCS_DESPACHANTE','EMISSAO_DMI',
      'EMISSAO_NF','VALIDACAO_NF','ENVIO_NF_OFICIAL',
      'PROTOCOLO_ICMS',
    ];
    const sections = todasEtapas.map(etapa => {
      const conteudo = ['EMISSAO_NF','VALIDACAO_NF'].includes(etapa)
        ? renderEtapaNotas(d, etapa, isStaff, podeAtuarAgora)
        : `<div class="doc-grid">${rowsByEtapa[etapa].map(t => renderLinha(etapa, t)).join('')}</div>`;
      return `<div style="margin-bottom:.6rem">
        <div class="muted small" style="text-transform:uppercase;font-weight:600;margin-bottom:.3rem">${STEP_LABELS[etapa]}</div>
        ${conteudo}
      </div>`;
    }).join('');

    return `<div class="panel">
      <h3>Documentos</h3>
      ${sections}
    </div>`;
  }

  // Renderiza uma etapa de NF como linha-padrão (mesmo visual dos docs).
  // EMISSAO_NF (3): cliente sobe NFs. Se voltou aqui depois da etapa 4 com
  //                 alguma NF rejeitada, mostra o motivo bem visível e
  //                 permite excluir as rejeitadas + anexar novas.
  // VALIDACAO_NF (4): parceiro escritório valida (✓) ou rejeita (✗) cada NF.
  //                   Rejeitar exige motivo (prompt) que fica visível.
  function renderEtapaNotas(d, etapa, isStaff, podeAtuarAgora) {
    const reached = isStepReached(d, etapa);
    if (!reached) {
      return `<div class="doc-grid"><div class="doc-row disabled">
        <div class="doc-tipo">NF</div>
        <div class="doc-file"><span class="muted small">⏳ Aguardando etapa anterior</span></div>
        <div class="doc-actions"></div>
      </div></div>`;
    }
    const cur = (d.steps || []).find(s => s.etapa === d.currentStep);
    const isCurrent = d.currentStep === etapa;
    const ativo = !!cur?.podeAtuar || isStaff;
    const notas = d.notas || [];
    const temRejeitada = notas.some(n => n.rejeitada);

    // Cliente / staff pode anexar e excluir só durante a EMISSAO_NF ativa.
    // Re-anexação após rejeição acontece DEPOIS do parceiro clicar
    // "Devolver pro cliente" (volta a etapa 3 explicitamente).
    const canEditNFsAgora = d.status === 'EM_ANDAMENTO' && etapa === 'EMISSAO_NF' && isCurrent && ativo;
    const podeAdicionar = canEditNFsAgora;
    const podeRemover   = canEditNFsAgora;
    const podeValidar   = ativo && etapa === 'VALIDACAO_NF' && isCurrent;
    const podeRejeitar  = ativo && etapa === 'VALIDACAO_NF' && isCurrent;
    // Etapa "NFs Finais": cliente anexa o PDF oficial de cada NF validada.
    const podeAnexarOficial = ativo && etapa === 'ENVIO_NF_OFICIAL' && isCurrent && d.status === 'EM_ANDAMENTO';

    if (!notas.length && !podeAdicionar) {
      return `<div class="doc-grid"><div class="doc-row disabled">
        <div class="doc-tipo">NF</div>
        <div class="doc-file"><span class="muted small">${etapa === 'EMISSAO_NF' ? 'Aguardando anexo' : 'Sem NFs anexadas'}</span></div>
        <div class="doc-actions"></div>
      </div></div>`;
    }

    const linhas = notas.map(n => {
      const temOficial = !!(n.oficialBytes || n.oficialNome);
      const statusBlock = n.rejeitada
        ? `<div style="margin-top:.3rem">
             <span class="pill red" style="font-size:10px">Rejeitada</span>
             ${n.rejeitadaMotivo ? `<div class="nf-motivo">⚠ <strong>Motivo:</strong> ${UI.escapeHtml(n.rejeitadaMotivo)}</div>` : ''}
           </div>`
        : n.validada
          ? `<span class="pill green" style="margin-top:.2rem;font-size:10px;display:inline-block">Validada</span>${podeAnexarOficial && !temOficial ? ' <span class="pill amber" style="font-size:10px">Falta NF final</span>' : ''}`
          : '';
      const tipoLabel = n.tipo === 'SAIDA' ? 'NF-S' : 'NF-E';
      return `
      <div class="doc-row ${n.rejeitada?'rejeitada':''}">
        <div class="doc-tipo">${tipoLabel}</div>
        <div class="doc-file">
          <div class="doc-file-item">
            <span class="doc-name" title="${UI.escapeHtml(n.oficialNome || n.numero)}">📄 ${UI.escapeHtml(n.oficialNome || n.numero)}</span>
            ${(n.oficialBytes || n.oficialNome) ? `<a class="doc-download" href="/api/desoneracoes/notas/${n.id}/oficial?download=1" download="${UI.escapeHtml(n.oficialNome||'nf.pdf')}" title="Baixar">⬇</a>` : ''}
          </div>
          ${statusBlock}
        </div>
        <div class="doc-actions">
          ${(n.oficialBytes || n.oficialNome) ? `<button class="btn small" data-nf-view="${n.id}" data-nf-name="${UI.escapeHtml(n.oficialNome||'nf.pdf')}" title="Visualizar">👁</button>` : ''}
          ${podeValidar && !n.validada ? `<button class="btn small" data-nf-validar="${n.id}" title="Validar">✓</button>` : ''}
          ${podeRejeitar && !n.rejeitada ? `<button class="btn small danger" data-nf-rejeitar="${n.id}" title="Rejeitar">✗</button>` : ''}
          ${podeRemover ? `<button class="btn small danger" data-nf-del="${n.id}" title="Excluir">✕</button>` : ''}
          ${podeAnexarOficial && n.validada ? `<label class="btn primary small btn-anexar" style="cursor:pointer" title="${temOficial?'Substituir':'Anexar'} NF final">📎 ${temOficial?'Substituir':'NF final'}<input type="file" data-nf-oficial="${n.id}" style="display:none" accept=".pdf,image/*"></label>` : ''}
        </div>
      </div>`;
    }).join('');

    // Aviso visível na etapa 3 quando o cliente voltou aqui por NFs rejeitadas
    const avisoRetorno = (etapa === 'EMISSAO_NF' && isCurrent && temRejeitada)
      ? `<div class="aviso-rejeicao">⚠ <strong>NFs rejeitadas pelo parceiro</strong> — exclua as rejeitadas e anexe as corretas antes de avançar.</div>`
      : '';
    const avisoBloqueio = '';
    const hint = etapa === 'EMISSAO_NF'
      ? (temRejeitada
          ? 'Substitua as NFs rejeitadas. Mínimo: 1 NF de Entrada e 1 NF de Saída.'
          : 'Anexe pelo menos 1 NF de Entrada e 1 NF de Saída.')
      : etapa === 'ENVIO_NF_OFICIAL'
        ? 'Anexe o PDF final/oficial de cada NF validada. Todas precisam ter a NF final para avançar ao Protocolo ICMS.'
        : 'Aprove (✓) ou rejeite (✗) cada NF. Ao rejeitar, o processo volta automaticamente pro cliente substituir.';

    // 2 botões dedicados (Entrada / Saída) na etapa 3
    const adicionarHtml = podeAdicionar ? `
      <div style="margin-top:.4rem;display:flex;gap:.4rem;flex-wrap:wrap">
        <label class="btn primary small btn-anexar" style="cursor:pointer">
          📎 Anexar NF de Entrada
          <input type="file" data-nf-upload-tipo="ENTRADA" multiple accept=".pdf,.xml,image/*" style="display:none">
        </label>
        <label class="btn primary small btn-anexar" style="cursor:pointer">
          📎 Anexar NF de Saída
          <input type="file" data-nf-upload-tipo="SAIDA" multiple accept=".pdf,.xml,image/*" style="display:none">
        </label>
      </div>
      <div class="muted small" style="margin-top:.3rem">${hint}</div>` : (isCurrent ? `<div class="muted small" style="margin-top:.3rem">${hint}</div>` : '');

    return `${avisoRetorno}${avisoBloqueio}<div class="doc-grid">${linhas || ''}</div>${adicionarHtml}`;
  }

  function renderHistorico(d) {
    const eventos = (d.eventos || []).slice(0, 50);
    if (!eventos.length) return '';
    // Mapeia tipo de evento pra ícone + cor — facilita escanear o histórico
    const ACAO_META = {
      CRIADA:             { ico: '➕', cor: '#3b82f6', label: 'Criada' },
      ETAPA_AVANCADA:     { ico: '→',  cor: '#3b82f6', label: 'Etapa avançada' },
      ETAPA_DEVOLVIDA:    { ico: '↩',  cor: '#f59e0b', label: 'Etapa devolvida' },
      ETAPA_RETORNADA:    { ico: '↩',  cor: '#f59e0b', label: 'Retornado para etapa anterior' },
      NF_ANEXADA:         { ico: '📎', cor: '#22c55e', label: 'NF anexada' },
      NF_VALIDADA:        { ico: '✓',  cor: '#22c55e', label: 'NF validada' },
      NF_REJEITADA:       { ico: '✗',  cor: '#ef4444', label: 'NF rejeitada' },
      NF_REMOVIDA:        { ico: '🗑', cor: '#94a3b8', label: 'NF excluída' },
      NF_OFICIAL_ANEXADA: { ico: '📄', cor: '#22c55e', label: 'NF oficial anexada' },
      DOC_ANEXADO:        { ico: '📎', cor: '#22c55e', label: 'Documento anexado' },
      DOC_REMOVIDO:       { ico: '🗑', cor: '#94a3b8', label: 'Documento removido' },
      CANCELADA:          { ico: '⛔', cor: '#ef4444', label: 'Cancelada' },
      APROVADA:           { ico: '✓',  cor: '#22c55e', label: 'Aprovada' },
    };
    return `<div class="panel">
      <h3>Histórico</h3>
      <div class="hist-list">
        ${eventos.map(e => {
          const meta = ACAO_META[e.acao] || { ico: '•', cor: 'var(--t2)', label: e.acao };
          return `<div class="hist-item">
            <span class="hist-ico" style="color:${meta.cor}">${meta.ico}</span>
            <div class="hist-body">
              <div><strong style="color:${meta.cor}">${UI.escapeHtml(meta.label)}</strong>
                <span class="muted small"> · ${UI.fmtDateTime(e.createdAt)} · ${UI.escapeHtml(e.byUser?.name||'—')}</span>
              </div>
              ${e.descricao ? `<div class="muted small">${UI.escapeHtml(e.descricao)}</div>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  function bindDetailActions(d, isStaff) {
    const id = d.id;
    // Avançar etapa
    document.getElementById('des-advance-btn')?.addEventListener('click', async () => {
      const parc = document.getElementById('step-parc')?.value || null;
      // A etapa Emissão DMI agora exige apenas o upload do documento da DMI
      // (o valor do ICMS não é mais informado aqui).
      try {
        await API.post(`/api/desoneracoes/${id}/advance`, { parceiroId: parc });
        UI.toast('Etapa avançada');
        // PERF: só re-abre o modal (a lista é atualizada quando o user fechar).
        // Antes era openDetail() + render() em paralelo — payload duplo a cada clique.
        openDetail(id);
      } catch (e) { UI.toast(e.message, 'err'); }
    });
    // Voltar etapa
    const retBox = document.getElementById('des-retorno-box');
    document.getElementById('des-retorno-btn')?.addEventListener('click', () => {
      if (!retBox) return;
      retBox.style.display = retBox.style.display === 'none' ? 'block' : 'none';
      if (retBox.style.display === 'block') document.getElementById('des-retorno-motivo')?.focus();
    });
    document.getElementById('des-retorno-cancel')?.addEventListener('click', () => { if (retBox) retBox.style.display = 'none'; });
    document.getElementById('des-retorno-confirm')?.addEventListener('click', async (ev) => {
      const etapaDestino = document.getElementById('des-retorno-etapa')?.value;
      const motivo = (document.getElementById('des-retorno-motivo')?.value || '').trim();
      if (!etapaDestino) return UI.toast('Escolha a etapa de destino', 'err');
      if (!motivo) return UI.toast('Informe o motivo do retorno', 'err');
      if (!confirm(`Voltar o processo para "${STEP_LABELS[etapaDestino]}"?\nAs etapas seguintes precisarão ser refeitas.`)) return;
      ev.target.disabled = true;
      try {
        await API.post(`/api/desoneracoes/${id}/retornar`, { etapaDestino, motivo });
        UI.toast('Processo retornado para ' + STEP_LABELS[etapaDestino]);
        openDetail(id);
      } catch (e) { ev.target.disabled = false; UI.toast(e.message, 'err'); }
    });
    // Cancelar
    document.getElementById('des-cancel-btn')?.addEventListener('click', async () => {
      const reason = prompt('Motivo do cancelamento (opcional):');
      if (reason === null) return;
      try { await API.post(`/api/desoneracoes/${id}/cancel`, { reason }); UI.toast('Cancelada'); UI.closeModal(); render(); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
    // Aprovar
    document.getElementById('des-approve-btn')?.addEventListener('click', async () => {
      // Plano B: se o ICMS não foi lido da DMI, exige o valor manual aqui.
      const inp = document.getElementById('des-icms-manual');
      let body = {};
      if (inp) {
        const v = Number(inp.value);
        if (!v || v <= 0) { UI.toast('Informe o valor do ICMS a desonerar', 'err'); return; }
        body = { valorIcmsManual: v };
      }
      if (!confirm('Aprovar e criar a movimentação de Débito de Liquidação no extrato do cliente?')) return;
      try {
        await API.post(`/api/desoneracoes/${id}/approve`, body);
        UI.toast('Movimentação criada — desoneração concluída'); UI.closeModal(); render();
      } catch (e) { UI.toast(e.message, 'err'); }
    });
    // Upload de NFs por tipo (Entrada / Saída). Cada input tem data-nf-upload-tipo.
    // IMPORTANTE: o campo `tipo` precisa ser appendado ANTES do `file` no
    // FormData — multer processa multipart em ordem, e popula req.body apenas
    // com os campos texto que vêm antes do arquivo no stream.
    document.querySelectorAll('[data-nf-upload-tipo]').forEach(inp => inp.addEventListener('change', async e => {
      const files = [...(e.target.files || [])];
      if (!files.length) return;
      const tipo = e.target.dataset.nfUploadTipo || 'ENTRADA';
      const tipoLabel = tipo === 'SAIDA' ? 'NF de Saída' : 'NF de Entrada';
      let ok = 0, fail = 0;
      for (let i = 0; i < files.length; i++) {
        UI.toast(`Enviando ${tipoLabel} ${i+1}/${files.length}: ${files[i].name}`);
        const fd = new FormData();
        fd.append('tipo', tipo);         // ← tipo PRIMEIRO
        fd.append('file', files[i]);      // ← file por último
        try {
          const r = await fetch(`/api/desoneracoes/${id}/notas/upload`, { method: 'POST', credentials: 'include', body: fd });
          if (!r.ok) throw new Error(await r.text() || 'Falha no upload');
          ok++;
        } catch (er) { fail++; UI.toast(`Falhou ${files[i].name}: ${er.message}`, 'err'); }
      }
      UI.toast(fail === 0 ? `✓ ${ok} ${tipoLabel} anexada(s)` : `${ok} ok, ${fail} falha(s)`, fail === 0 ? 'ok' : 'err');
      // Reset do input pra permitir re-selecionar o mesmo arquivo
      e.target.value = '';
      openDetail(id);
    }));
    // Após rejeitar uma NF, o backend já volta o processo pra etapa 3 — o
    // handler de rejeição abaixo dispara o reload do modal, então o cliente
    // vê imediatamente o estado novo.
    // Validar NF
    document.querySelectorAll('[data-nf-validar]').forEach(b => b.onclick = async () => {
      try { await API.post(`/api/desoneracoes/notas/${b.dataset.nfValidar}/validar`); openDetail(id); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
    // Rejeitar NF (parceiro escritório na etapa VALIDACAO_NF).
    // Ao rejeitar, o backend automaticamente devolve o processo pra etapa 3.
    document.querySelectorAll('[data-nf-rejeitar]').forEach(b => b.onclick = async () => {
      const motivo = prompt('Motivo da rejeição (ajuda o cliente a corrigir):', '');
      if (motivo === null) return;
      try {
        await API.post(`/api/desoneracoes/notas/${b.dataset.nfRejeitar}/rejeitar`, { motivo: motivo || null });
        UI.toast('NF rejeitada — processo devolvido pro cliente');
        // PERF: só re-abre o modal — lista atualiza ao fechar
        openDetail(id);
      } catch (e) { UI.toast(e.message, 'err'); }
    });
    // Excluir NF
    document.querySelectorAll('[data-nf-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir NF?')) return;
      try { await API.del(`/api/desoneracoes/notas/${b.dataset.nfDel}`); openDetail(id); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
    // Anexar oficial em NF
    document.querySelectorAll('[data-nf-oficial]').forEach(inp => inp.onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append('file', file);
      try {
        const resp = await fetch(`/api/desoneracoes/notas/${inp.dataset.nfOficial}/oficial`, { method: 'POST', credentials: 'include', body: fd });
        if (!resp.ok) throw new Error(await resp.text());
        UI.toast('PDF oficial anexado'); openDetail(id);
      } catch (e2) { UI.toast(e2.message, 'err'); }
    });
    // Upload documento — agora cada linha tem seu próprio input com data-doc-upload="TIPO"
    document.querySelectorAll('[data-doc-upload]').forEach(inp => inp.onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const tipo = inp.dataset.docUpload;
      const fd = new FormData();
      fd.append('file', file); fd.append('tipo', tipo);
      try {
        const resp = await fetch(`/api/desoneracoes/${id}/documentos`, { method: 'POST', credentials: 'include', body: fd });
        if (!resp.ok) {
          const txt = await resp.text();
          let msg = txt;
          try { msg = JSON.parse(txt).error || msg; } catch {}
          throw new Error(msg);
        }
        UI.toast(`${tipo} anexado`); openDetail(id);
      } catch (e2) { UI.toast(e2.message, 'err'); }
    });
    // Excluir doc
    document.querySelectorAll('[data-doc-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir documento?')) return;
      try { await API.del(`/api/desoneracoes/documentos/${b.dataset.docDel}`); openDetail(id); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
    // Visualizar doc inline (usa o VIEWER do viewer.js — overlay com iframe pra PDF)
    document.querySelectorAll('[data-doc-view]').forEach(b => b.onclick = () => {
      VIEWER.open({
        url: `/api/desoneracoes/documentos/${b.dataset.docView}`,
        filename: b.dataset.docName,
      });
    });
    // Visualizar NF oficial inline
    document.querySelectorAll('[data-nf-view]').forEach(b => b.onclick = () => {
      VIEWER.open({
        url: `/api/desoneracoes/notas/${b.dataset.nfView}/oficial`,
        filename: b.dataset.nfName,
      });
    });
    // Mudar parceiro responsável da etapa atual (auto-save ao mudar)
    document.getElementById('step-parc')?.addEventListener('change', async e => {
      try { await API.post(`/api/desoneracoes/${id}/step/${d.currentStep}`, { parceiroId: e.target.value || null }); UI.toast('Parceiro atualizado'); }
      catch (er) { UI.toast(er.message, 'err'); }
    });
  }

  return { render };
})();
