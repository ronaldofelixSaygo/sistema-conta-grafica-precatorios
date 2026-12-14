window.VIEW_parametros = (() => {
  let perms = [], permsMeta = null;
  let stages = [];
  // Persiste a aba selecionada entre re-renders e re-aberturas de tela
  const TAB_STORAGE_KEY = 'vision.parametros.activeTab';
  const VALID_TABS = ['permissoes', 'etapas', 'tipos', 'desoneracoes', 'sla', 'feriados', 'email', 'ia', 'teste-leitura', 'ncm', 'storage'];
  let activeTab = (() => {
    try {
      const v = localStorage.getItem(TAB_STORAGE_KEY);
      return VALID_TABS.includes(v) ? v : 'permissoes';
    } catch { return 'permissoes'; }
  })();
  function setActiveTab(t) {
    if (!VALID_TABS.includes(t)) return;
    activeTab = t;
    try { localStorage.setItem(TAB_STORAGE_KEY, t); } catch {}
  }

  // Mapa de campos disponíveis para "restringir" por entidade.
  // Adicione aqui campos sensíveis que o Adm poderá ocultar para cada perfil.
  const SENSITIVE_FIELDS_BY_MODULE = {
    clientes: [
      { key: 'cnpj',                label: 'CNPJ' },
      { key: 'cnpjFilial',          label: 'CNPJ filial' },
      { key: 'percentualComissao',  label: '% Comissão' },
      { key: 'diaFechamento',       label: 'Dia fechamento' },
      { key: 'observacoes',         label: 'Observações' },
      { key: 'parceiroSala',        label: 'Interveniente sala' },
      { key: 'parceiroFilial',      label: 'Interveniente filial' },
      { key: 'parceiroIe',          label: 'Interveniente IE' },
      { key: 'locacaoSala',         label: 'Status locação sala' },
      { key: 'aberturaFilial',      label: 'Status filial/empresa' },
      { key: 'reativacaoIe',        label: 'Status reativação IE' },
      { key: 'contaGrafica',        label: 'Status conta gráfica' },
      { key: 'clienteCertificado',  label: 'Cliente certificado' },
    ],
    movimentacoes: [
      { key: 'percentual',     label: '%' },
      { key: 'valor',          label: 'Valor bruto' },
      { key: 'valorAjustado',  label: 'Valor ajustado' },
      { key: 'parceiro',       label: 'Interveniente' },
    ],
  };

  async function render() {
    const el = document.getElementById('view-parametros');
    el.innerHTML = `
      <div style="display:flex;gap:.4rem;margin-bottom:1rem;border-bottom:1px solid var(--bd);padding-bottom:.5rem;flex-wrap:wrap">
        <button class="btn ${activeTab==='permissoes'?'primary':''}" data-tab="permissoes">Permissões</button>
        <button class="btn ${activeTab==='etapas'?'primary':''}"     data-tab="etapas">Etapas e Atividades</button>
        <button class="btn ${activeTab==='tipos'?'primary':''}"       data-tab="tipos">Tipos de Interveniente</button>
        <button class="btn ${activeTab==='desoneracoes'?'primary':''}" data-tab="desoneracoes">Docs Desonerações</button>
        <button class="btn ${activeTab==='sla'?'primary':''}"         data-tab="sla">SLA</button>
        <button class="btn ${activeTab==='feriados'?'primary':''}"    data-tab="feriados">Feriados & Expediente</button>
        <button class="btn ${activeTab==='email'?'primary':''}"      data-tab="email">E-mail</button>
        <button class="btn ${activeTab==='ia'?'primary':''}"          data-tab="ia">IA (extração de invoice)</button>
        <button class="btn ${activeTab==='teste-leitura'?'primary':''}" data-tab="teste-leitura">Testar leitura</button>
        <button class="btn ${activeTab==='ncm'?'primary':''}"         data-tab="ncm">NCM / Anuentes</button>
        <button class="btn ${activeTab==='storage'?'primary':''}"     data-tab="storage">Storage</button>
      </div>
      <div id="param-content"></div>`;
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { setActiveTab(b.dataset.tab); render(); });
    if (activeTab === 'permissoes') return loadPerms();
    if (activeTab === 'tipos')      return loadKinds();
    if (activeTab === 'desoneracoes') return loadDesonConfig();
    if (activeTab === 'sla')        return loadSlaConfig();
    if (activeTab === 'feriados')   return loadFeriados();
    if (activeTab === 'email')      return loadEmail();
    if (activeTab === 'ia')         return loadIa();
    if (activeTab === 'teste-leitura') return loadTesteLeitura();
    if (activeTab === 'ncm')        return loadNcm();
    if (activeTab === 'storage')    return loadStorage();
    return loadStages();
  }

  // ===== Tipos de Interveniente =====
  const BEHAVIOR_LABEL = {
    ESCRITORIO:        'Escritório (acesso completo: clientes, movs, comissões)',
    ARMADOR_LOGISTICO: 'Armador Logístico (apenas Kanban)',
    OUTRO:             'Outro (apenas Kanban)',
  };
  async function loadKinds() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando...</div>';
    let list;
    try { list = await API.get('/api/partner-kinds'); }
    catch (e) { c.innerHTML = `<div class="err">Falha ao carregar: ${UI.escapeHtml(e.message)}</div>`; return; }
    c.innerHTML = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.8rem">
          <h3 style="margin:0">🏷️ Tipos de Interveniente Aduaneiro</h3>
          <button class="btn primary" id="kind-new">+ Novo tipo</button>
        </div>
        <p class="muted small" style="margin-bottom:1rem">
          Cada tipo herda as permissões de um <strong>comportamento</strong> (Escritório, Armador ou Outro).
          Adicione tipos personalizados (ex.: Contabilidade, Despachante) e atribua aos seus intervenientes
          em <strong>Intervenientes Aduaneiros</strong>. Os 3 tipos padrão não podem ser excluídos, só desativados.
        </p>
        <table class="table">
          <thead><tr>
            <th>Código</th><th>Nome amigável</th><th>Comportamento</th><th>Status</th><th></th>
          </tr></thead>
          <tbody>${list.map(k => `
            <tr>
              <td><code style="font-size:11px">${UI.escapeHtml(k.code)}</code> ${k.isBuiltin?'<span class="muted small">(padrão)</span>':''}</td>
              <td>${UI.escapeHtml(k.label)}</td>
              <td><span class="pill ${k.behavior}">${UI.escapeHtml(BEHAVIOR_LABEL[k.behavior]||k.behavior)}</span></td>
              <td>${k.active?'<span class="pill green">Ativo</span>':'<span class="pill" style="background:var(--s3)">Inativo</span>'}</td>
              <td><div class="actions">
                <button class="btn small" data-edit="${k.id}">Editar</button>
                ${k.isBuiltin?'':`<button class="btn small danger" data-del="${k.id}">x</button>`}
              </div></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    document.getElementById('kind-new').onclick = () => openKindForm();
    c.addEventListener('click', e => {
      const eid = e.target.getAttribute('data-edit');
      const did = e.target.getAttribute('data-del');
      if (eid) openKindForm(list.find(k => k.id === eid));
      if (did) removeKind(did);
    });
  }
  function openKindForm(k = {}) {
    const isNew = !k.id;
    const readonlyCode = k.isBuiltin ? 'readonly' : '';
    UI.openModal(isNew?'Novo tipo de interveniente':'Editar tipo', `
      <form id="form-kind" class="form-grid">
        <div><label>Código *</label>
          <input name="code" required ${readonlyCode} value="${UI.escapeHtml(k.code||'')}" placeholder="CONTABILIDADE">
          <div class="muted small" style="margin-top:.2rem">Maiúsculas + underscore. Ex.: CONTABILIDADE, DESPACHANTE.</div>
        </div>
        <div><label>Nome amigável *</label>
          <input name="label" required value="${UI.escapeHtml(k.label||'')}" placeholder="Contabilidade">
        </div>
        <div class="full"><label>Comportamento *</label>
          <select name="behavior" required ${k.isBuiltin?'disabled':''}>
            ${['ESCRITORIO','ARMADOR_LOGISTICO','OUTRO'].map(b =>
              `<option value="${b}" ${k.behavior===b?'selected':''}>${BEHAVIOR_LABEL[b]}</option>`
            ).join('')}
          </select>
          <div class="muted small" style="margin-top:.2rem">${k.isBuiltin?'Comportamento dos tipos padrão é fixo.':'Define as permissões herdadas. Pode ajustar depois em Permissões.'}</div>
        </div>
        <div class="full"><label>Descrição (opcional)</label>
          <textarea name="description" rows="2">${UI.escapeHtml(k.description||'')}</textarea>
        </div>
        <div><label><input type="checkbox" name="active" ${k.active!==false?'checked':''}> Ativo</label></div>
        <div><label>Ordem</label><input type="number" name="sort" value="${k.sort ?? 99}"></div>
        <div class="full form-actions">
          <button type="button" class="btn" id="kind-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`);
    document.getElementById('kind-cancel').onclick = UI.closeModal;
    document.getElementById('form-kind').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const data = {
        code: fd.get('code'),
        label: fd.get('label'),
        behavior: fd.get('behavior') || k.behavior || 'OUTRO',
        description: fd.get('description'),
        active: !!fd.get('active'),
        sort: parseInt(fd.get('sort'), 10) || 0,
      };
      try {
        if (isNew) await API.post('/api/partner-kinds', data);
        else       await API.put(`/api/partner-kinds/${k.id}`, data);
        UI.toast('Tipo salvo'); UI.closeModal(); loadKinds();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }
  async function removeKind(id) {
    if (!confirm('Excluir esse tipo? Só funciona se nenhum interveniente estiver usando.')) return;
    try { await API.del(`/api/partner-kinds/${id}`); UI.toast('Excluído'); loadKinds(); }
    catch (e) { UI.toast(e.message, 'err'); }
  }

  // ===== Docs obrigatórios de Desonerações =====
  const DESON_ETAPAS = [
    { code: 'DOCS_DESPACHANTE', label: '1. Docs do Despachante' },
    { code: 'EMISSAO_DMI',      label: '2. Emissão DMI' },
    { code: 'PROTOCOLO_ICMS',   label: '6. Protocolo ICMS' },
  ];
  const DESON_MODAIS = ['TODOS','MARITIMO','AEREO','RODOVIARIO'];
  // DESON_TIPOS é puxado dinamicamente do backend (tabela DesoneracaoDocTipo).
  // Mantemos esta variável como cache pra reuso no form de docs.
  let DESON_TIPOS_CACHE = [];

  async function loadDesonConfig() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando…</div>';
    let docList, stepList, docTipos;
    try {
      [docList, stepList, docTipos] = await Promise.all([
        API.get('/api/desoneracoes/doc-configs'),
        API.get('/api/desoneracoes/step-configs'),
        API.get('/api/desoneracoes/doc-tipos?all=1'),
      ]);
      DESON_TIPOS_CACHE = docTipos || [];
    } catch (e) { c.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`; return; }

    const TIPO_LABEL = {
      CLIENTE: 'Cliente',
      PARCEIRO_KIND: 'Parceiro (tipo X)',
      CLIENTE_OU_PARCEIRO: 'Cliente OU Parceiro',
      SAYGO: 'Saygo / Admin',
    };

    c.innerHTML = `
      <div class="panel">
        <h3>👤 Responsável por etapa</h3>
        <p class="muted small" style="margin-bottom:.6rem">
          Quem pode avançar cada etapa do processo. Saygo/ADM sempre podem avançar como override.
        </p>
        <table class="table">
          <thead><tr><th>Etapa</th><th>Tipo de responsável</th><th>Tipo de parceiro</th><th>SLA (h)</th><th></th></tr></thead>
          <tbody>${stepList.map(r => `<tr>
            <td><strong>${UI.escapeHtml(r.etapa)}</strong></td>
            <td>${UI.escapeHtml(TIPO_LABEL[r.responsavelTipo] || r.responsavelTipo)}</td>
            <td>${r.kindCode ? `<span class="pill">${UI.escapeHtml(r.kindCode)}</span>` : '—'}</td>
            <td class="num">${r.slaHours ?? 48}</td>
            <td><button class="btn small" data-step-edit="${r.id}" data-etapa="${r.etapa}" data-tipo="${r.responsavelTipo}" data-kind="${r.kindCode||''}" data-sla="${r.slaHours ?? 48}">Editar</button></td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.6rem">
          <h3 style="margin:0">🏷 Tipos de documento</h3>
          <button class="btn primary" id="dtipo-new">+ Novo tipo</button>
        </div>
        <p class="muted small" style="margin-bottom:.6rem">
          Catálogo de tipos de documento usados em "Documentos obrigatórios por etapa".
          Tipos <em>builtin</em> não podem ser excluídos, só desativados.
        </p>
        <table class="table">
          <thead><tr><th>Código</th><th>Rótulo</th><th>Origem</th><th>Status</th><th class="num">Ordem</th><th></th></tr></thead>
          <tbody>${(docTipos||[]).map(t => `<tr>
            <td><code>${UI.escapeHtml(t.code)}</code></td>
            <td>${UI.escapeHtml(t.label)}</td>
            <td>${t.isBuiltin ? '<span class="pill" style="background:var(--s3)">builtin</span>' : '<span class="pill green">custom</span>'}</td>
            <td>${t.active ? '<span class="pill green">Ativo</span>' : '<span class="pill amber">Inativo</span>'}</td>
            <td class="num">${t.sort}</td>
            <td>
              <button class="btn small" data-tipo-edit="${t.id}">Editar</button>
              ${t.isBuiltin ? '' : `<button class="btn small danger" data-tipo-del="${t.id}">x</button>`}
            </td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.6rem">
          <h3 style="margin:0">📋 Documentos obrigatórios por etapa</h3>
          <button class="btn primary" id="dcfg-new">+ Adicionar regra</button>
        </div>
        <p class="muted small" style="margin-bottom:1rem">
          Define quais documentos são obrigatórios pra avançar cada etapa. Se há regra customizada,
          ela substitui o padrão. Modal "TODOS" vale pra qualquer transporte.
        </p>
        <table class="table">
          <thead><tr><th>Etapa</th><th>Modal</th><th>Documento</th><th>Status</th><th>Ordem</th><th></th></tr></thead>
          <tbody>${docList.map(r => `<tr>
            <td>${UI.escapeHtml(r.etapa)}</td>
            <td>${UI.escapeHtml(r.modal)}</td>
            <td><strong>${UI.escapeHtml(r.tipoDocumento)}</strong></td>
            <td>${r.obrigatorio?'<span class="pill amber">Obrigatório</span>':'<span class="pill" style="background:var(--s3)">Opcional</span>'}</td>
            <td class="num">${r.sort}</td>
            <td><button class="btn small danger" data-cfg-del="${r.id}">x</button></td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`;
    document.getElementById('dcfg-new').onclick = () => openDesonCfgForm();
    c.querySelectorAll('[data-cfg-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir regra?')) return;
      try { await API.del(`/api/desoneracoes/doc-configs/${b.dataset.cfgDel}`); UI.toast('Excluído'); loadDesonConfig(); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
    c.querySelectorAll('[data-step-edit]').forEach(b => b.onclick = () => openStepConfigForm({
      etapa: b.dataset.etapa, responsavelTipo: b.dataset.tipo, kindCode: b.dataset.kind, slaHours: Number(b.dataset.sla) || 48,
    }));
    // Tipos de documento
    document.getElementById('dtipo-new').onclick = () => openDocTipoForm();
    c.querySelectorAll('[data-tipo-edit]').forEach(b => b.onclick = () => {
      const t = (docTipos || []).find(x => x.id === b.dataset.tipoEdit);
      if (t) openDocTipoForm(t);
    });
    c.querySelectorAll('[data-tipo-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir tipo? Tipos builtin não são excluídos, só desativados.')) return;
      try { await API.del(`/api/desoneracoes/doc-tipos/${b.dataset.tipoDel}`); UI.toast('Excluído'); loadDesonConfig(); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
  }
  function openDocTipoForm(tipo = {}) {
    const isEdit = !!tipo.id;
    UI.openModal(isEdit ? `Editar tipo: ${tipo.code}` : 'Novo tipo de documento', `
      <form id="form-doc-tipo" class="form-grid">
        <input type="hidden" name="id" value="${tipo.id || ''}">
        <div><label>Código *</label>
          <input name="code" value="${UI.escapeHtml(tipo.code||'')}" required maxlength="40" ${tipo.isBuiltin?'readonly':''} placeholder="EX: CTE_AWB_BL">
          <div class="muted small">Identificador interno. Maiúsculas e underline. ${tipo.isBuiltin?'<strong>Builtin: não pode mudar.</strong>':''}</div>
        </div>
        <div><label>Ordem</label>
          <input type="number" name="sort" value="${tipo.sort ?? 0}" min="0" max="999">
        </div>
        <div class="full"><label>Rótulo *</label>
          <input name="label" value="${UI.escapeHtml(tipo.label||'')}" required placeholder="Ex: Conhecimento (CTE/AWB/BL)">
        </div>
        <div class="full"><label>Descrição (opcional)</label>
          <textarea name="descricao" rows="2">${UI.escapeHtml(tipo.descricao||'')}</textarea>
        </div>
        <div class="full"><label><input type="checkbox" name="active" ${tipo.active !== false ? 'checked':''}> Ativo (aparece nos selects)</label></div>
        <div class="full form-actions">
          <button type="button" class="btn" id="dtipo-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`);
    document.getElementById('dtipo-cancel').onclick = UI.closeModal;
    document.getElementById('form-doc-tipo').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        code: fd.get('code'),
        label: fd.get('label'),
        descricao: fd.get('descricao') || null,
        sort: Number(fd.get('sort')) || 0,
        active: !!fd.get('active'),
      };
      try {
        if (isEdit) await API.put(`/api/desoneracoes/doc-tipos/${tipo.id}`, payload);
        else        await API.post('/api/desoneracoes/doc-tipos', payload);
        UI.toast('Tipo salvo'); UI.closeModal(); loadDesonConfig();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }
  function openStepConfigForm(cfg) {
    UI.openModal(`Responsável: ${cfg.etapa}`, `
      <form id="form-step-cfg" class="form-grid">
        <input type="hidden" name="etapa" value="${cfg.etapa}">
        <div class="full"><label>Tipo de responsável *</label>
          <select name="responsavelTipo" required>
            <option value="CLIENTE"             ${cfg.responsavelTipo==='CLIENTE'?'selected':''}>Cliente</option>
            <option value="PARCEIRO_KIND"       ${cfg.responsavelTipo==='PARCEIRO_KIND'?'selected':''}>Parceiro (de um tipo específico)</option>
            <option value="CLIENTE_OU_PARCEIRO" ${cfg.responsavelTipo==='CLIENTE_OU_PARCEIRO'?'selected':''}>Cliente OU Parceiro (fallback no cliente)</option>
            <option value="SAYGO"               ${cfg.responsavelTipo==='SAYGO'?'selected':''}>Saygo / Admin</option>
          </select>
        </div>
        <div><label>Tipo de parceiro (kindCode) — só quando aplicável</label>
          <input name="kindCode" value="${UI.escapeHtml(cfg.kindCode||'')}" placeholder="ex: ESCRITORIO, DESPACHANTE">
        </div>
        <div><label>SLA da etapa (horas)</label>
          <input type="number" min="0" name="slaHours" value="${cfg.slaHours ?? 48}">
          <div class="muted small" style="margin-top:.2rem">Tempo previsto pra concluir a etapa antes de aparecer como "fora do SLA" no Painel.</div>
        </div>
        <div class="full form-actions">
          <button type="button" class="btn" id="step-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`);
    document.getElementById('step-cancel').onclick = UI.closeModal;
    document.getElementById('form-step-cfg').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await API.post('/api/desoneracoes/step-configs', {
          etapa: fd.get('etapa'),
          responsavelTipo: fd.get('responsavelTipo'),
          kindCode: fd.get('kindCode') || null,
          slaHours: fd.get('slaHours'),
        });
        UI.toast('Atualizado'); UI.closeModal(); loadDesonConfig();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }
  function openDesonCfgForm() {
    UI.openModal('Nova regra de documento', `
      <form id="form-cfg" class="form-grid">
        <div><label>Etapa *</label>
          <select name="etapa" required>${DESON_ETAPAS.map(e => `<option value="${e.code}">${e.label}</option>`).join('')}</select>
        </div>
        <div><label>Modal *</label>
          <select name="modal" required>${DESON_MODAIS.map(m => `<option value="${m}">${m}</option>`).join('')}</select>
        </div>
        <div><label>Tipo de documento *</label>
          <select name="tipoDocumento" required>${
            (DESON_TIPOS_CACHE || [])
              .filter(t => t.active)
              .map(t => `<option value="${UI.escapeHtml(t.code)}">${UI.escapeHtml(t.code)} — ${UI.escapeHtml(t.label)}</option>`)
              .join('')
          }</select>
        </div>
        <div><label>Ordem</label><input type="number" name="sort" value="0"></div>
        <div class="full"><label><input type="checkbox" name="obrigatorio" checked> Obrigatório (bloqueia o avanço se não anexado)</label></div>
        <div class="full form-actions">
          <button type="button" class="btn" id="cfg-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`);
    document.getElementById('cfg-cancel').onclick = UI.closeModal;
    document.getElementById('form-cfg').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await API.post('/api/desoneracoes/doc-configs', {
          etapa: fd.get('etapa'),
          modal: fd.get('modal'),
          tipoDocumento: fd.get('tipoDocumento'),
          obrigatorio: !!fd.get('obrigatorio'),
          sort: parseInt(fd.get('sort')||'0',10),
        });
        UI.toast('Regra salva'); UI.closeModal(); loadDesonConfig();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }

  // ===== SLA (Crédito + atalho Desonerações) =====
  async function loadSlaConfig() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando…</div>';
    let creditFases, desonSteps;
    try {
      [creditFases, desonSteps] = await Promise.all([
        API.get('/api/credit-requests/sla-config'),
        API.get('/api/desoneracoes/step-configs'),
      ]);
    } catch (e) { c.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`; return; }

    c.innerHTML = `
      <div class="panel">
        <h3>⏱ SLA — Solicitação de Crédito</h3>
        <p class="muted small" style="margin-bottom:.8rem">
          Tempo previsto pra cada transição da solicitação. Quando o prazo estoura,
          o processo aparece como "fora do SLA" no Painel.
        </p>
        <form id="form-sla-credit" class="form-grid">
          ${creditFases.map(f => `
            <div class="full">
              <label>${UI.escapeHtml(f.label || f.fase)}</label>
              <input type="number" min="0" name="${UI.escapeHtml(f.fase)}" value="${f.slaHours}" style="max-width:180px">
              <span class="muted small" style="margin-left:.5rem">horas</span>
            </div>`).join('')}
          <div class="full form-actions" style="justify-content:flex-end">
            <button type="submit" class="btn primary">Salvar SLAs de Crédito</button>
          </div>
        </form>
      </div>

      <div class="panel">
        <h3>⏱ SLA — Desonerações (por etapa)</h3>
        <p class="muted small" style="margin-bottom:.8rem">
          SLA de cada etapa do processo. Para editar, acesse a aba <strong>Docs Desonerações</strong> e clique em <em>Editar</em> na etapa desejada.
        </p>
        <table class="table">
          <thead><tr><th>Etapa</th><th>Responsável</th><th class="num">SLA (h)</th></tr></thead>
          <tbody>${desonSteps.map(s => `
            <tr>
              <td><strong>${UI.escapeHtml(s.etapa)}</strong></td>
              <td>${UI.escapeHtml(s.label || s.responsavelTipo || '—')}</td>
              <td class="num">${s.slaHours ?? 48}</td>
            </tr>`).join('')}
          </tbody>
        </table>
        <div style="margin-top:.6rem">
          <button class="btn small" id="goto-deson-tab">→ Ir pra Docs Desonerações</button>
        </div>
      </div>
    `;

    document.getElementById('goto-deson-tab').onclick = () => {
      setActiveTab('desoneracoes'); render();
    };

    document.getElementById('form-sla-credit').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = creditFases.map(f => ({
        fase: f.fase,
        label: f.label || null,
        slaHours: Number(fd.get(f.fase)) || 0,
      }));
      try {
        await API.put('/api/credit-requests/sla-config', payload);
        UI.toast('SLA de Crédito salvo');
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }

  // ===== Feriados & Expediente (SLA em dias úteis) =====
  async function loadFeriados() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando…</div>';
    let cfg, feriados;
    try {
      [cfg, feriados] = await Promise.all([
        API.get('/api/sla/config'),
        API.get('/api/sla/feriados'),
      ]);
    } catch (e) { c.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`; return; }

    const fmtData = (d, rec) => {
      const dt = new Date(d);
      return rec
        ? dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }) + ' (todo ano)'
        : dt.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    };

    c.innerHTML = `
      <div class="panel">
        <h3>🕐 Expediente (dias úteis)</h3>
        <p class="muted small" style="margin-bottom:.8rem">
          Janela usada no cálculo de SLA das etapas do Kanban. O prazo conta apenas
          horas dentro do expediente, de segunda a sexta, pulando os feriados abaixo.
        </p>
        <form id="form-exped" class="form-grid">
          <div><label>Início</label><input type="number" min="0" max="23" name="horaInicio" value="${cfg.horaInicio}" style="max-width:120px"> <span class="muted small">h</span></div>
          <div><label>Fim</label><input type="number" min="1" max="24" name="horaFim" value="${cfg.horaFim}" style="max-width:120px"> <span class="muted small">h</span></div>
          <div class="full form-actions" style="justify-content:flex-end">
            <button type="submit" class="btn primary">Salvar expediente</button>
          </div>
        </form>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 .8rem">📅 Feriados</h3>
        <form id="form-feriado" class="form-grid" style="margin-bottom:1rem">
          <div><label>Data</label><input type="date" name="data" required></div>
          <div><label>Nome</label><input name="nome" required placeholder="Ex.: Natal"></div>
          <div><label>UF (opcional)</label><input name="uf" maxlength="2" placeholder="AL" style="max-width:100px;text-transform:uppercase"></div>
          <div><label style="display:flex;align-items:center;gap:.4rem;margin-top:1.4rem"><input type="checkbox" name="recorrente"> Repete todo ano</label></div>
          <div class="full form-actions" style="justify-content:flex-end">
            <button type="submit" class="btn primary">+ Adicionar feriado</button>
          </div>
        </form>
        <table class="table">
          <thead><tr><th>Data</th><th>Nome</th><th>UF</th><th></th></tr></thead>
          <tbody>${feriados.length ? feriados.map(f => `
            <tr>
              <td>${fmtData(f.data, f.recorrente)}</td>
              <td>${UI.escapeHtml(f.nome)}</td>
              <td>${UI.escapeHtml(f.uf || '—')}</td>
              <td><button class="btn small danger" data-del="${f.id}">x</button></td>
            </tr>`).join('') : '<tr><td colspan="4" class="muted small" style="padding:1rem">Nenhum feriado cadastrado.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    document.getElementById('form-exped').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await API.put('/api/sla/config', { horaInicio: Number(fd.get('horaInicio')), horaFim: Number(fd.get('horaFim')) });
        UI.toast('Expediente salvo');
      } catch (e) { UI.toast(e.message, 'err'); }
    };
    document.getElementById('form-feriado').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await API.post('/api/sla/feriados', {
          data: fd.get('data'), nome: fd.get('nome'),
          uf: fd.get('uf'), recorrente: !!fd.get('recorrente'),
        });
        UI.toast('Feriado adicionado'); loadFeriados();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
    c.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir feriado?')) return;
      try { await API.del(`/api/sla/feriados/${b.dataset.del}`); UI.toast('Excluído'); loadFeriados(); }
      catch (e) { UI.toast(e.message, 'err'); }
    });
  }

  // ===== Storage (uso de espaço no banco) =====
  function fmtBytes(b) {
    if (b == null || isNaN(b)) return '—';
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + ' MB';
    return (b / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }
  async function loadStorage() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Calculando…</div>';
    let stats;
    try {
      stats = await API.get('/api/admin/storage-stats');
    } catch (e) { c.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`; return; }

    const used = stats.databaseSize || 0;
    const limit = stats.limitBytes || (500 * 1024 * 1024);
    const pct = Math.min(100, Math.round((used / limit) * 100));
    const pctCls = pct >= 90 ? 'sla-bad' : (pct >= 70 ? 'sla-warn' : 'sla-good');
    const sortedBreakdown = [...stats.breakdown].sort((a,b) => b.bytes - a.bytes);
    const maxBlob = Math.max(1, ...sortedBreakdown.map(b => b.bytes));

    c.innerHTML = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h3 style="margin-top:0">💾 Storage Neon (plano Free)</h3>
            <p class="muted small" style="margin:0 0 .4rem">
              Limite do plano Free: <strong>${fmtBytes(limit)}</strong> por branch. Quando estourar, é preciso fazer upgrade (a partir de $5/mês com $0,35/GB·mês).
            </p>
          </div>
          <div class="sla-pill ${pctCls}" title="${fmtBytes(used)} de ${fmtBytes(limit)}">
            <div class="sla-pct">${pct}%</div>
            <div class="sla-label">do limite</div>
          </div>
        </div>
        <div style="margin-top:.8rem;background:var(--s2);border-radius:99px;height:22px;overflow:hidden">
          <div style="height:100%;width:${pct}%;background:${pct>=90?'#ef4444':(pct>=70?'#f59e0b':'#22c55e')};transition:width .3s ease"></div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:.3rem">
          <span class="muted small">Usado: <strong style="color:var(--t1)">${fmtBytes(used)}</strong></span>
          <span class="muted small">Disponível: <strong style="color:var(--t1)">${fmtBytes(Math.max(0, limit - used))}</strong></span>
        </div>
        <div class="muted small" style="margin-top:.6rem">
          ℹ Total do banco inclui índices, metadados e overhead. Os blocos abaixo são só dos arquivos anexados.
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">📦 Arquivos anexados — por tipo</h3>
        <p class="muted small" style="margin-bottom:.8rem">
          Total de bytes ocupado por <strong>${fmtBytes(stats.blobsTotal || 0)}</strong> em
          ${sortedBreakdown.reduce((s,b)=>s+(b.count||0),0)} arquivo(s).
        </p>
        <table class="table">
          <thead><tr><th>Tipo</th><th class="num">Qtd.</th><th class="num">Tamanho</th><th>%</th></tr></thead>
          <tbody>${sortedBreakdown.map(b => {
            const w = Math.round((b.bytes / maxBlob) * 100);
            return `<tr>
              <td>${UI.escapeHtml(b.label)}<br><span class="muted small">${UI.escapeHtml(b.table)}.${UI.escapeHtml(b.column)}</span></td>
              <td class="num">${b.count}</td>
              <td class="num"><strong>${fmtBytes(b.bytes)}</strong></td>
              <td>
                <div style="background:var(--s2);height:10px;border-radius:99px;overflow:hidden">
                  <div style="height:100%;width:${w}%;background:var(--ac);transition:width .3s"></div>
                </div>
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table>
        <div class="muted small" style="margin-top:.6rem">
          Última leitura: ${UI.escapeHtml(new Date(stats.generatedAt).toLocaleString('pt-BR'))}
        </div>
        <div style="margin-top:.6rem">
          <button class="btn small" id="storage-refresh">🔄 Recalcular</button>
        </div>
      </div>

      ${pct >= 70 ? `
        <div class="panel" style="border-left:3px solid ${pct>=90?'#ef4444':'#f59e0b'}">
          <h3 style="margin-top:0">⚠ Recomendação</h3>
          <p class="muted small">
            ${pct >= 90
              ? 'Você está próximo do limite. Considere fazer upgrade do plano Neon ou migrar os arquivos pra storage externo (Cloudflare R2, S3) antes de bloquear novos uploads.'
              : 'Já passou de 70% do limite. Monitore o crescimento e planeje a migração antes de chegar a 90%.'}
          </p>
        </div>` : ''}
    `;
    document.getElementById('storage-refresh').onclick = loadStorage;
  }

  // ===== Testar leitura (sandbox de extração por IA) =====
  async function loadTesteLeitura() {
    const c = document.getElementById('param-content');
    c.innerHTML = `
      <div class="panel">
        <h3>🔎 Testar leitura por IA</h3>
        <p class="muted small" style="margin-bottom:.8rem">
          Suba um documento de exemplo e veja o que a IA consegue extrair — sem criar
          nenhuma solicitação. Use para validar/ajustar antes de mexer no
          <strong>AI_SYSTEM_PROMPT</strong> (aba IA). Requer IA habilitada e, para PDFs
          escaneados/imagem, um provedor com visão (Anthropic ou Gemini).
        </p>
        <div class="form-grid">
          <div><label>Tipo de documento</label>
            <select id="tl-tipo">
              <option value="invoice">Invoice (extração de itens/NCM)</option>
              <option value="comprovante">Comprovante de depósito (valor/data/pagador)</option>
              <option value="dmi">DMI (ICMS Comp. C/Gráfica)</option>
            </select>
          </div>
          <div><label>Arquivo (PDF ou imagem)</label>
            <input type="file" id="tl-file" accept="application/pdf,image/*">
          </div>
          <div class="full form-actions" style="justify-content:flex-start">
            <button class="btn primary" id="tl-run">Analisar com IA</button>
          </div>
        </div>
        <div id="tl-out" style="margin-top:.6rem"></div>
      </div>`;

    document.getElementById('tl-run').onclick = async () => {
      const file = document.getElementById('tl-file')?.files?.[0];
      const tipo = document.getElementById('tl-tipo').value;
      const out = document.getElementById('tl-out');
      if (!file) { UI.toast('Selecione um arquivo', 'err'); return; }
      out.innerHTML = '<div class="muted">Analisando com a IA…</div>';
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('tipo', tipo);
        const resp = await fetch('/api/credit-requests/analyze-test', { method: 'POST', credentials: 'include', body: fd });
        const j = await resp.json().catch(() => null);
        if (!resp.ok) throw new Error(j?.error || `HTTP ${resp.status}`);
        // Resumo amigável por tipo
        let resumo = '';
        const r = j.resultado || {};
        if (tipo === 'comprovante') {
          resumo = `<div class="muted small">Valor: <strong>${r.valor != null ? UI.fmtMoney(r.valor) : '—'}</strong> · Data: <strong>${r.data || '—'}</strong> · Pagador: <strong>${UI.escapeHtml(r.pagador || '—')}</strong></div>`;
        } else if (tipo === 'dmi') {
          resumo = `<div class="muted small">ICMS Comp. C/Gráfica: <strong>${r.valor != null ? UI.fmtMoney(r.valor) : '— (não encontrado)'}</strong></div>`;
        } else {
          const n = (r.fields?.ncmGroups || []).length;
          resumo = `<div class="muted small">NCMs extraídos: <strong>${n}</strong> · Importador: <strong>${UI.escapeHtml(r.fields?.importadorNome || '—')}</strong> · Câmbio: <strong>${r.fields?.taxa_cambio ?? '—'}</strong></div>`;
        }
        out.innerHTML = `
          <div style="padding:.5rem .7rem;border:1px solid var(--green);background:rgba(31,160,102,.10);border-radius:8px;margin-bottom:.5rem">${resumo}</div>
          <div class="muted small" style="margin-bottom:.2rem">Resposta completa (JSON):</div>
          <pre style="background:var(--s2);padding:.7rem;border-radius:8px;font-size:11px;max-height:340px;overflow:auto">${UI.escapeHtml(JSON.stringify(j.resultado, null, 2))}</pre>`;
      } catch (e) {
        out.innerHTML = `<div style="padding:.6rem .8rem;border-radius:8px;background:rgba(220,50,50,.12);border:1px solid var(--red);color:var(--red);font-weight:600;font-size:14px">${UI.escapeHtml(e.message)}</div>`;
      }
    };
  }

  // ===== NCM / Anuentes =====
  async function loadNcm() {
    const c = document.getElementById('param-content');
    c.innerHTML = `
      <div class="panel">
        <h3>📋 Dataset de NCM, Anuentes e ICMS por UF</h3>
        <p class="muted small" style="margin-bottom:1rem">
          O sistema usa um dataset starter com ~40 NCMs comuns + ~46 regras de anuentes (ANATEL, ANVISA, MAPA, INMETRO, IBAMA, ANP, Exército) e alíquota interna de ICMS para 27 UFs.
          O lookup faz fallback hierárquico (8→6→4→2 dígitos), então um NCM não cadastrado cai na regra do capítulo dele.
        </p>
        <div id="ncm-counts" class="muted small" style="margin-bottom:1rem">Carregando contagens...</div>
        <div class="form-actions">
          <button class="btn primary" id="ncm-seed-btn">🌱 Popular dataset (starter ~40)</button>
          <button class="btn" id="ncm-test-btn">🔍 Testar lookup</button>
        </div>

        <div style="border-top:1px solid var(--bd);padding-top:.8rem;margin-top:1rem">
          <h4 style="margin:0 0 .4rem">📤 Importar dados oficiais</h4>
          <p class="muted small" style="margin-bottom:.6rem">
            Faça upload de CSV ou XLSX com dados oficiais. Detecta colunas automaticamente.
          </p>

          <div style="background:var(--s2);padding:.8rem;border-radius:6px;margin-bottom:.6rem">
            <strong style="font-size:13px">📦 TIPI (IPI por NCM)</strong>
            <div class="muted small" style="margin:4px 0 8px">
              Colunas esperadas: <code>ncm, descricao, ipi_aliq</code> (+ pis_aliq, cofins_aliq opcional). Substitui IPI/Descrição mantendo II existente.
              <a href="https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/documentos-e-arquivos/tipi.xlsx" target="_blank">↗ Baixar TIPI oficial</a>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <input type="file" id="ncm-import-tributos-file" accept=".csv,.xlsx,.xls,.tsv" style="max-width:280px">
              <button class="btn primary" data-import="tributos">Importar TIPI</button>
            </div>
          </div>

          <div style="background:var(--s2);padding:.8rem;border-radius:6px;margin-bottom:.6rem">
            <strong style="font-size:13px">🌎 TEC (II por NCM)</strong>
            <div class="muted small" style="margin:4px 0 8px">
              Colunas: <code>ncm, ii_aliq</code> (ou ncm, tec). Atualiza apenas o II (Imposto de Importação) sem mexer em IPI/PIS/COFINS.
              <a href="https://www.gov.br/siscomex/pt-br/informacoes/tarifa-externa-comum-tec" target="_blank">↗ TEC Mercosul</a>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <input type="file" id="ncm-import-tec-file" accept=".csv,.xlsx,.xls,.tsv" style="max-width:280px">
              <button class="btn primary" data-import="tec">Importar TEC (II)</button>
            </div>
          </div>

          <div style="background:var(--s2);padding:.8rem;border-radius:6px;margin-bottom:.6rem">
            <strong style="font-size:13px">🏛 Anuentes (Tratamento Administrativo)</strong>
            <div class="muted small" style="margin:4px 0 8px">
              Colunas: <code>ncm, anuente, descricao, obrigatorio</code>. ⚠ Substitui completamente a tabela de anuentes.
              <a href="https://siscomex.desenvolvimento.gov.br/tratamento/" target="_blank">↗ Tratamento Administrativo</a>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <input type="file" id="ncm-import-anuentes-file" accept=".csv,.xlsx,.xls,.tsv" style="max-width:280px">
              <button class="btn primary" data-import="anuentes">Importar Anuentes</button>
            </div>
          </div>
        </div>

        <div id="ncm-out" style="margin-top:.6rem"></div>
      </div>`;

    // contagens iniciais
    refreshNcmCounts();

    document.getElementById('ncm-seed-btn').onclick = async () => {
      if (!confirm('Popular o dataset de NCM/anuentes/UF? Operação idempotente — não sobrescreve NCMs já editados, mas recria a tabela de anuentes.')) return;
      const out = document.getElementById('ncm-out');
      out.innerHTML = '<div class="muted">Populando dataset (até 30s)...</div>';
      try {
        const r = await API.post('/api/admin/seed-ncm');
        out.innerHTML = `
          <div class="pill green">✓ Dataset populado</div>
          <pre style="background:var(--s2);padding:.6rem;border-radius:6px;font-size:11px;margin-top:.4rem">${UI.escapeHtml(JSON.stringify(r, null, 2))}</pre>`;
        refreshNcmCounts();
      } catch (e) {
        out.innerHTML = `<div class="err">Falhou: ${UI.escapeHtml(e.message)}</div>`;
      }
    };

    document.getElementById('ncm-test-btn').onclick = async () => {
      const ncm = prompt('NCM (ex: 8517.62.59):', '85176259');
      if (!ncm) return;
      const uf = prompt('UF (ex: AL):', 'AL') || 'AL';
      const out = document.getElementById('ncm-out');
      out.innerHTML = '<div class="muted">Consultando...</div>';
      try {
        const r = await API.get(`/api/ncm/${ncm.replace(/\D/g,'')}`, { uf });
        out.innerHTML = `<pre style="background:var(--s2);padding:.6rem;border-radius:6px;font-size:11px">${UI.escapeHtml(JSON.stringify(r, null, 2))}</pre>`;
      } catch (e) {
        out.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`;
      }
    };

    // Handler genérico pra os 3 imports
    document.querySelectorAll('[data-import]').forEach(btn => {
      btn.onclick = async () => {
        const modo = btn.dataset.import; // tributos | tec | anuentes
        const inputId = `ncm-import-${modo}-file`;
        const file = document.getElementById(inputId)?.files[0];
        if (!file) return UI.toast('Selecione um arquivo CSV ou XLSX', 'err');
        const out = document.getElementById('ncm-out');
        out.innerHTML = `<div class="muted">Importando ${modo}... pode levar até 1 minuto</div>`;
        const fd = new FormData();
        fd.append('file', file);
        fd.append('modo', modo);
        try {
          const resp = await fetch('/api/admin/ncm-import', {
            method: 'POST', credentials: 'include', body: fd,
          });
          if (!resp.ok) {
            const errText = await resp.text();
            throw new Error(errText || `HTTP ${resp.status}`);
          }
          const r = await resp.json();
          out.innerHTML = `
            <div class="pill green">✓ Import (${modo}) concluído</div>
            <pre style="background:var(--s2);padding:.6rem;border-radius:6px;font-size:11px;margin-top:.4rem">${UI.escapeHtml(JSON.stringify(r, null, 2))}</pre>`;
        } catch (e) {
          out.innerHTML = `<div class="err">${UI.escapeHtml(e.message)}</div>`;
        }
      };
    });
  }

  async function refreshNcmCounts() {
    const div = document.getElementById('ncm-counts');
    if (!div) return;
    try {
      const r = await API.get('/api/ncm/00');  // qualquer; só pra forçar conexão
      div.innerHTML = `Pronto. (Use "Testar lookup" pra consultar um NCM específico.)`;
    } catch {
      div.innerHTML = `<span class="err">Erro ao acessar /api/ncm — pode estar com tabelas vazias. Clique em "Popular dataset".</span>`;
    }
  }

  // ===== IA (provider / model / apiKey / systemPrompt + versões do prompt) =====
  async function loadIa() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando...</div>';
    try {
      const [s, versions] = await Promise.all([
        API.get('/api/credit-requests/ai/settings'),
        API.get('/api/credit-requests/ai/prompt/versions').catch(() => []),
      ]);
      drawIa(s, versions);
    } catch (e) { c.innerHTML = `<div class="err">${e.message}</div>`; }
  }

  function drawIa(s, versions) {
    const c = document.getElementById('param-content');
    c.innerHTML = `
      <div class="panel">
        <h3>🤖 IA — Configuração</h3>
        <p class="muted small" style="margin-bottom:1rem">
          Provedor de IA usado para ler PDFs de invoice e extrair os dados de cálculo.
          Suporta múltiplos provedores (Anthropic, OpenAI etc.) — escolha o ativo e cole a API key.
        </p>
        <form id="ia-form" class="form-grid" autocomplete="off">
          <input type="text" style="display:none" autocomplete="username">
          <input type="password" style="display:none" autocomplete="new-password">
          <div class="full">
            <label><strong>ai_provider</strong></label>
            <select name="provider" id="ia-provider-select">
              <option value="anthropic" ${s.provider==='anthropic'?'selected':''}>anthropic</option>
              <option value="openai"    ${s.provider==='openai'?'selected':''}>openai</option>
              <option value="gemini"    ${s.provider==='gemini'?'selected':''}>gemini</option>
              <option value="groq"      ${s.provider==='groq'?'selected':''}>groq</option>
            </select>
            <small class="muted">Provedor de IA. <span id="ia-provider-hint"></span></small>
          </div>
          <div class="full">
            <label><strong>ai_model</strong></label>
            <input name="model" value="${UI.escapeHtml(s.model||'')}" placeholder="ex: claude-sonnet-4-5, gpt-4o-mini, gemini-2.5-flash, llama-3.3-70b-versatile" autocomplete="off">
            <small class="muted">Modelo (vazio = padrão do provider).</small>
          </div>
          <div class="full">
            <label><strong>ai_api_key</strong>
              ${s.hasApiKey
                ? `<span class="pill green" style="margin-left:.4rem">✓ key salva${s.updatedAt ? ` em ${UI.fmtDateTime(s.updatedAt)}` : ''}</span>`
                : '<span class="pill amber" style="margin-left:.4rem">não configurada</span>'}
            </label>
            <input type="password" id="ia-apikey-input" name="apiKey" value="" placeholder="${s.hasApiKey?'(deixe em branco para manter a atual)':'cole a API key'}" autocomplete="new-password">
            <small class="muted">API key do provedor (sensível). <span id="ia-apikey-hint"></span></small>
            <div id="ia-apikey-warn" class="err small" style="display:none;margin-top:4px"></div>
          </div>
          <div class="full">
            <label class="ai-toggle">
              <input type="checkbox" name="enabled" ${s.enabled?'checked':''}>
              <span><strong>Ativar IA</strong></span>
            </label>
          </div>

          <div class="full form-actions">
            <button type="submit" class="btn primary">Salvar</button>
          </div>
          <div class="full" id="ia-feedback"></div>
        </form>
      </div>

      <div class="panel">
        <h3>📝 ai_system_prompt</h3>
        <p class="muted small" style="margin-bottom:1rem">
          Prompt usado para extrair os campos da invoice. Edite e clique em "Salvar como nova versão" — o sistema mantém histórico.
        </p>
        <div id="ia-prompt"></div>
      </div>

      <div class="panel">
        <h3>Versões do prompt</h3>
        <div id="ia-versions"></div>
      </div>`;

    // Dicas e validação dinâmicas: provider × formato esperado de key
    const PROVIDER_KEY_INFO = {
      anthropic: { prefix: 'sk-ant-', label: 'Anthropic Claude', example: 'sk-ant-api03-...' },
      openai:    { prefix: 'sk-',     label: 'OpenAI',           example: 'sk-... ou sk-proj-...' },
      gemini:    { prefix: 'AIzaSy',  label: 'Google Gemini',    example: 'AIzaSy...' },
      groq:      { prefix: 'gsk_',    label: 'Groq',             example: 'gsk_...' },
    };
    const providerSel = document.getElementById('ia-provider-select');
    const hintEl = document.getElementById('ia-provider-hint');
    const keyHintEl = document.getElementById('ia-apikey-hint');
    const keyWarnEl = document.getElementById('ia-apikey-warn');
    const keyInput = document.getElementById('ia-apikey-input');
    const refreshHints = () => {
      const info = PROVIDER_KEY_INFO[providerSel.value] || PROVIDER_KEY_INFO.anthropic;
      hintEl.textContent = `(${info.label} — chave começa com "${info.prefix}")`;
      keyHintEl.textContent = `Formato esperado: ${info.example}`;
      // Valida key digitada (se houver) contra o prefix do provider
      const k = (keyInput.value || '').trim();
      if (k && !k.startsWith(info.prefix)) {
        keyWarnEl.style.display = 'block';
        keyWarnEl.textContent = `⚠ Esta key não parece ser do provider "${info.label}" (esperado prefixo "${info.prefix}"). Confira o provider acima.`;
      } else {
        keyWarnEl.style.display = 'none';
      }
    };
    providerSel.addEventListener('change', refreshHints);
    keyInput.addEventListener('input', refreshHints);
    refreshHints();

    document.getElementById('ia-form').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const keyVal = (fd.get('apiKey') || '').trim();
      const provider = fd.get('provider');
      const data = {
        provider,
        model:    (fd.get('model') || '').trim(),
        enabled:  !!fd.get('enabled'),
      };
      if (keyVal) data.apiKey = keyVal; // só envia se foi digitada nova; vazio = mantém
      // Validação client-side: prevent salvar provider+key incompatíveis
      const info = PROVIDER_KEY_INFO[provider];
      if (keyVal && info && !keyVal.startsWith(info.prefix)) {
        const ok = confirm(`A key não parece ser do provider "${info.label}" (esperado começar com "${info.prefix}").\n\nSalvar mesmo assim?`);
        if (!ok) return;
      }
      const fb = document.getElementById('ia-feedback');
      fb.innerHTML = '';
      try { await API.put('/api/credit-requests/ai/settings', data); UI.toast('IA salva'); loadIa(); }
      catch (e) {
        UI.toast(e.message, 'err');
        fb.innerHTML = `<div class="err" style="margin-top:.5rem">Erro ao salvar: ${UI.escapeHtml(e.message)}</div>`;
      }
    };

    drawPromptEditor();
    drawVersions(versions);
  }

  async function drawPromptEditor() {
    const cur = await API.get('/api/credit-requests/ai/prompt/active').catch(() => ({ content: '' }));
    const div = document.getElementById('ia-prompt');
    div.innerHTML = `
      <textarea id="ia-prompt-text" rows="14" style="width:100%;font-family:ui-monospace,monospace;font-size:12px">${UI.escapeHtml(cur.content||'')}</textarea>
      <div class="full"><label>Notas (opcional, ex.: "ajuste pra invoice da China")</label>
        <input id="ia-prompt-notes" placeholder="">
      </div>
      <div class="form-actions" style="margin-top:.5rem">
        <button class="btn primary" id="ia-prompt-save">Salvar como nova versão</button>
        ${cur.version ? `<span class="muted small">Versão ativa: <strong>v${cur.version}</strong></span>` : '<span class="muted small">(nenhuma versão salva — usando default)</span>'}
      </div>`;
    document.getElementById('ia-prompt-save').onclick = async () => {
      const content = document.getElementById('ia-prompt-text').value;
      const notes   = document.getElementById('ia-prompt-notes').value;
      if (!content.trim()) return UI.toast('Prompt vazio','err');
      try { await API.post('/api/credit-requests/ai/prompt', { content, notes }); UI.toast('Nova versão ativa'); loadIa(); }
      catch (e) { UI.toast(e.message, 'err'); }
    };
  }

  function drawVersions(versions) {
    const div = document.getElementById('ia-versions');
    if (!versions.length) { div.innerHTML = '<div class="muted small">Nenhuma versão criada — usando o prompt padrão do sistema.</div>'; return; }
    div.innerHTML = UI.table({
      cols: [
        { label: 'v', get: r => 'v' + r.version },
        { label: 'Data', get: r => UI.fmtDateTime(r.createdAt) },
        { label: 'Por', get: r => r.createdBy?.name || '—' },
        { label: 'Notas', get: r => r.notes || '—' },
        { label: 'Ativa?', html: true, get: r => r.active ? '<span class="pill green">Ativa</span>' : '<span class="pill">—</span>' },
        { label: 'Trecho', html: true, get: r => `<span class="muted small">${UI.escapeHtml((r.content||'').slice(0, 100))}${(r.content||'').length>100?'…':''}</span>` },
        { label: '', html: true, get: r => r.active ? '' : `<button class="btn small" data-act="${r.id}">Ativar</button>` },
      ],
      rows: versions,
    });
    div.onclick = async e => {
      const id = e.target.getAttribute('data-act');
      if (!id) return;
      try { await API.post(`/api/credit-requests/ai/prompt/${id}/activate`); UI.toast('Ativada'); loadIa(); }
      catch (er) { UI.toast(er.message, 'err'); }
    };
  }

  // ===== E-MAIL (SMTP) =====
  async function loadEmail() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando...</div>';
    try {
      const s = await API.get('/api/email/settings');
      const logs = await API.get('/api/email/logs').catch(() => []);
      drawEmail(s, logs);
    } catch (e) { c.innerHTML = `<div class="err">${e.message}</div>`; }
  }
  function drawEmail(s, logs) {
    const c = document.getElementById('param-content');
    const ROLES = ['ADM','SAYGO','PARTNER','CLIENT'];
    const ROLE_LABELS = { ADM:'Admin', SAYGO:'Saygo', PARTNER:'Interveniente', CLIENT:'Cliente' };
    const rolesRow = (groupKey, current = []) => `
      <div class="full" style="display:flex;flex-wrap:wrap;gap:8px;padding-left:1.2rem;margin-top:-2px">
        ${ROLES.map(r => `<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:2px 8px;background:var(--s2);border:1px solid var(--bd);border-radius:6px">
          <input type="checkbox" name="${groupKey}" value="${r}" ${current.includes(r)?'checked':''}> ${ROLE_LABELS[r]}
        </label>`).join('')}
      </div>`;
    c.innerHTML = `
      <div class="panel">
        <h3>📧 E-mail</h3>
        <p class="muted small" style="margin-bottom:1rem">
          O sistema dispara e-mails automáticos via API interna Saygo.
        </p>
        <form id="email-form" class="form-grid">
          <div class="full">
            <label><strong>email_enabled</strong></label>
            <select name="enabled">
              <option value="true"  ${s.enabled?'selected':''}>Sim</option>
              <option value="false" ${!s.enabled?'selected':''}>Não</option>
            </select>
            <small class="muted">Envio de e-mail ligado/desligado.</small>
          </div>

          <div class="full">
            <label><strong>email_api_url</strong></label>
            <input name="apiUrl" value="${UI.escapeHtml(s.apiUrl||'')}" placeholder="https://fn4lvdgkug.execute-api.sa-east-1.amazonaws.com/v1/send">
            <small class="muted">URL da API interna Saygo de envio de e-mail.</small>
          </div>

          <div class="full">
            <label><strong>email_api_token</strong>
              ${s.hasApiToken
                ? `<span class="pill green" style="margin-left:.4rem">✓ token salvo${s.updatedAt ? ` em ${UI.fmtDateTime(s.updatedAt)}` : ''}</span>`
                : '<span class="pill amber" style="margin-left:.4rem">não configurado</span>'}
            </label>
            <input type="password" name="apiToken" value="" placeholder="${s.hasApiToken ? '(deixe em branco para manter o atual)' : 'cole o x-access-token'}" autocomplete="new-password">
            <small class="muted">x-access-token da API de e-mail Saygo. Para trocar, digite o novo. Para manter, deixe em branco.</small>
          </div>

          <div class="full">
            <label><strong>email_sender</strong></label>
            <input name="sender" value="${UI.escapeHtml(s.sender||'')}" placeholder="ronaldo.felix@saygogroup.com.br">
            <small class="muted">Remetente do e-mail (campo "sender" da API Saygo).</small>
          </div>

          <div class="full">
            <label><strong>email_briefing_recipients</strong></label>
            <textarea name="briefingRecipients" rows="2" placeholder="ronaldo.felix@saygogroup.com.br; outro@exemplo.com">${UI.escapeHtml(s.briefingRecipients||'')}</textarea>
            <small class="muted">Lista fixa de destinatários para briefing diário. Separe por ; ou , .</small>
          </div>

          <div class="full" style="border-top:1px solid var(--bd);padding-top:.6rem;margin-top:.4rem">
            <strong style="font-size:11px;color:var(--t3);text-transform:uppercase">Triggers de notificação</strong>
            <div class="muted small" style="margin-top:.2rem">Marque os perfis que devem receber cada tipo de alerta.</div>
          </div>

          <div class="full"><label><input type="checkbox" name="notifyKanbanStageChange" ${s.notifyKanbanStageChange?'checked':''}> <strong>Mudança de etapa no Kanban</strong></label></div>
          ${rolesRow('notifyKanbanStageChangeRoles', s.notifyKanbanStageChangeRoles||[])}

          <div class="full"><label><input type="checkbox" name="notifyKanbanStageDone" ${s.notifyKanbanStageDone?'checked':''}> <strong>Conclusão de etapa no Kanban</strong></label></div>
          ${rolesRow('notifyKanbanStageDoneRoles', s.notifyKanbanStageDoneRoles||[])}

          <div class="full"><label><input type="checkbox" name="notifyPartnerRequest" ${s.notifyPartnerRequest?'checked':''}> <strong>Acionamento de interveniente</strong></label></div>
          ${rolesRow('notifyPartnerRequestRoles', s.notifyPartnerRequestRoles||[])}

          <div class="full"><label><input type="checkbox" name="notifyCreditRequest" ${s.notifyCreditRequest?'checked':''}> <strong>Solicitação de Créditos</strong></label></div>
          ${rolesRow('notifyCreditRequestRoles', s.notifyCreditRequestRoles||[])}

          <div class="full"><label><input type="checkbox" name="notifyDesoneracaoStepChange" ${s.notifyDesoneracaoStepChange!==false?'checked':''}> <strong>Avanço de etapa em Desoneração</strong></label></div>
          ${rolesRow('notifyDesoneracaoStepChangeRoles', s.notifyDesoneracaoStepChangeRoles||['ADM','SAYGO','PARTNER','CLIENT'])}

          <div class="full"><label><input type="checkbox" name="notifyChat" ${s.notifyChat!==false?'checked':''}> <strong>Chat — avisar destinatário por e-mail</strong></label></div>
          <div class="full" style="display:flex;align-items:center;gap:.6rem">
            <label style="margin:0">Lembrete</label>
            <input type="number" name="chatNotifyMaxReminders" min="0" max="5" step="1" value="${s.chatNotifyMaxReminders ?? 1}" style="width:70px">
            <span class="muted small">vez(es) por mensagem não lida (0 = só o aviso imediato), enviado</span>
            <input type="number" name="chatNotifyMinutes" min="5" max="1440" step="1" value="${s.chatNotifyMinutes||15}" style="width:90px">
            <span class="muted small">minutos após o aviso anterior — agrupado em 1 e-mail por destinatário</span>
          </div>
          <div class="full"><label><input type="checkbox" name="chatNotifyBusinessHours" ${s.chatNotifyBusinessHours!==false?'checked':''}> Enviar e-mails de chat só em horário comercial (seg–sex, 8h–18h)</label></div>

          <div class="full form-actions">
            <button type="button" class="btn" id="email-test">Enviar e-mail de teste</button>
            <span style="flex:1"></span>
            <button type="submit" class="btn primary">Salvar</button>
          </div>
          <div class="full" id="email-feedback"></div>
        </form>
      </div>

      <div class="panel">
        <h3>Histórico de envios</h3>
        ${UI.table({
          cols: [
            { label: 'Quando', get: r => UI.fmtDateTime(r.createdAt) },
            { label: 'Para', key: 'to' },
            { label: 'Assunto', key: 'subject' },
            { label: 'Status', html: true, get: r => r.status==='sent'
              ? '<span class="pill green">Enviado</span>'
              : `<span class="pill red" title="${UI.escapeHtml(r.error||'')}">Erro</span>` },
            { label: 'Contexto', key: 'context' },
          ],
          rows: logs.slice(0, 50),
          empty: 'Nenhum e-mail enviado ainda.',
        })}
      </div>`;

    document.getElementById('email-form').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      // Token: se vazio, NÃO envia (mantém o atual). Se preenchido, envia o novo.
      const tokenVal = (fd.get('apiToken') || '').trim();
      const data = {
        enabled: fd.get('enabled') === 'true',
        apiUrl:   fd.get('apiUrl') || '',
        sender:   fd.get('sender') || '',
        briefingRecipients: fd.get('briefingRecipients') || '',
        notifyKanbanStageChange: !!fd.get('notifyKanbanStageChange'),
        notifyKanbanStageDone:   !!fd.get('notifyKanbanStageDone'),
        notifyPartnerRequest:    !!fd.get('notifyPartnerRequest'),
        notifyCreditRequest:     !!fd.get('notifyCreditRequest'),
        notifyKanbanStageChangeRoles: fd.getAll('notifyKanbanStageChangeRoles'),
        notifyKanbanStageDoneRoles:   fd.getAll('notifyKanbanStageDoneRoles'),
        notifyPartnerRequestRoles:    fd.getAll('notifyPartnerRequestRoles'),
        notifyCreditRequestRoles:     fd.getAll('notifyCreditRequestRoles'),
        notifyDesoneracaoStepChange:  !!fd.get('notifyDesoneracaoStepChange'),
        notifyDesoneracaoStepChangeRoles: fd.getAll('notifyDesoneracaoStepChangeRoles'),
        notifyChat:                   !!fd.get('notifyChat'),
        chatNotifyMinutes:            Number(fd.get('chatNotifyMinutes')) || 15,
        chatNotifyMaxReminders:       Number(fd.get('chatNotifyMaxReminders')) || 0,
        chatNotifyBusinessHours:      !!fd.get('chatNotifyBusinessHours'),
      };
      if (tokenVal) data.apiToken = tokenVal;
      const fb = document.getElementById('email-feedback');
      fb.innerHTML = '';
      try { await API.put('/api/email/settings', data); UI.toast('Configuração salva'); loadEmail(); }
      catch (e) {
        UI.toast(e.message, 'err');
        fb.innerHTML = `<div class="err" style="margin-top:.5rem">Erro ao salvar: ${UI.escapeHtml(e.message)}</div>`;
      }
    };
    document.getElementById('email-test').onclick = async () => {
      const to = prompt('Enviar e-mail de teste para:', AUTH.user()?.email || '');
      if (!to) return;
      const fb = document.getElementById('email-feedback');
      fb.innerHTML = `<div class="muted small" style="margin-top:.5rem">Enviando teste...</div>`;
      try {
        const r = await API.post('/api/email/test', { to });
        UI.toast('E-mail enviado');
        fb.innerHTML = `<div class="pill green" style="margin-top:.5rem">✓ Enviado para ${UI.escapeHtml(to)}</div>
          ${r?.response ? `<pre style="background:var(--s2);padding:.5rem;border-radius:6px;font-size:11px;margin-top:.4rem;max-height:120px;overflow:auto">${UI.escapeHtml(r.response)}</pre>` : ''}`;
        loadEmail();
      }
      catch (e) {
        UI.toast('Falhou — veja detalhes abaixo', 'err');
        fb.innerHTML = `<div class="err" style="margin-top:.5rem">❌ Erro: ${UI.escapeHtml(e.message)}</div>`;
      }
    };
  }



  // ===== PERMISSOES =====
  async function loadPerms() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando...</div>';
    try {
      const r = await API.get('/api/permissions');
      perms = r.items; permsMeta = r.meta;
      drawPerms();
    } catch (e) { c.innerHTML = `<div class="err">${e.message}</div>`; }
  }

  function findPerm(profile, mod) {
    return perms.find(p => p.role === profile.role
      && (p.partnerKindCode || null) === (profile.partnerKindCode || null)
      && p.module === mod);
  }

  function drawPerms() {
    const c = document.getElementById('param-content');
    const moduleLabels = {
      dashboard:'Painel', clientes:'Clientes', movimentacoes:'Movimentações',
      saldos:'Saldos', comissoes:'Comissões', relatorios:'Relatórios',
      alertas:'Alertas', kanban:'Kanban', acionamentos:'Acionamentos',
      'credit-requests':'Solicitação de Créditos',
      parceiros:'Intervenientes Aduaneiros', usuarios:'Usuários', auditoria:'Auditoria',
      chat:'Chat', parametros:'Parâmetros',
    };
    const profiles = permsMeta.PROFILES || [];
    // Label de cada coluna: usa a label vinda do backend (suporta kinds custom como Contabilidade).
    // Pra ESCRITORIO, ARMADOR, OUTRO, separa em duas linhas pra ficar compacto.
    const renderProfileLabel = (p) => {
      if (p.role === 'PARTNER') {
        return `Interveniente<br><small>${UI.escapeHtml(p.label || p.key)}</small>`;
      }
      return UI.escapeHtml(p.label || p.key);
    };
    c.innerHTML = `
      <div class="panel">
        <h3>Matriz de permissões por perfil</h3>
        <p class="muted small" style="margin-bottom:1rem">
          Marque o que cada perfil pode fazer em cada módulo. Cada tipo de Interveniente
          cadastrado em <strong>Tipos de Interveniente</strong> aparece como coluna própria —
          assim Escritório, Contabilidade e outros tipos podem ter permissões distintas.
          Para módulos com campos sensíveis (Clientes, Movimentações), use o botão
          <strong>"Campos sensíveis"</strong> ao lado do nome do módulo.
        </p>
        <div class="perms-table-wrap">
          <table class="table perms-table">
            <thead>
              <tr>
                <th rowspan="2" class="perms-corner">Módulo</th>
                ${profiles.map(p => `<th colspan="4" class="perms-th-group" style="border-left:1px solid var(--bd2)">${renderProfileLabel(p)}</th>`).join('')}
              </tr>
              <tr>
                ${profiles.map(() => `
                  <th class="perms-th-action perms-th-row2" style="border-left:1px solid var(--bd2)">VER</th>
                  <th class="perms-th-action perms-th-row2">CRIAR</th>
                  <th class="perms-th-action perms-th-row2">EDIT</th>
                  <th class="perms-th-action perms-th-row2">EXCL</th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              ${permsMeta.MODULES.map(mod => {
                const cells = profiles.map(p => {
                  const r = findPerm(p, mod);
                  if (!r) return '<td>--</td>'.repeat(4);
                  const cb = (k) => `<input type="checkbox" data-pid="${r.id}" data-k="${k}" ${r[k]?'checked':''} ${p.key==='ADM'?'disabled':''}>`;
                  return `
                    <td style="text-align:center;border-left:1px solid var(--bd2)">${cb('canView')}</td>
                    <td style="text-align:center">${cb('canCreate')}</td>
                    <td style="text-align:center">${cb('canEdit')}</td>
                    <td style="text-align:center">${cb('canDelete')}</td>`;
                }).join('');
                const sensitiveBtn = SENSITIVE_FIELDS_BY_MODULE[mod]
                  ? `<button class="btn small ghost" data-sens-mod="${mod}" style="font-size:10px;margin-left:.4rem">Campos sensíveis</button>`
                  : '';
                return `<tr>
                  <td class="perms-row-label"><strong>${moduleLabels[mod]||mod}</strong>${sensitiveBtn}</td>
                  ${cells}
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div style="margin-top:1rem;display:flex;gap:.5rem">
          <button class="btn primary" id="pe-save">Salvar alterações</button>
          <button class="btn" id="pe-reset">Restaurar padrões</button>
        </div>
      </div>`;
    document.getElementById('pe-save').onclick = savePerms;
    document.getElementById('pe-reset').onclick = async () => {
      if (!confirm('Restaurar permissões padrão?')) return;
      try { await API.post('/api/permissions/reset'); UI.toast('Restaurado'); loadPerms(); }
      catch (e) { UI.toast(e.message, 'err'); }
    };
    // Botões "Campos sensíveis"
    c.querySelectorAll('[data-sens-mod]').forEach(b => {
      b.onclick = () => openSensitiveModal(b.dataset.sensMod);
    });
  }

  async function savePerms() {
    const btn = document.getElementById('pe-save');
    if (!btn) return;
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    // Coleta apenas checkboxes que NÃO estão disabled (ADM são fixos)
    const checks = document.querySelectorAll('[data-pid]:not([disabled])');
    const byPid = {};
    checks.forEach(c => {
      byPid[c.dataset.pid] = byPid[c.dataset.pid] || {};
      byPid[c.dataset.pid][c.dataset.k] = c.checked;
    });
    const entries = Object.entries(byPid);

    let ok = 0, fail = 0, errors = [];
    // Paraleliza em lotes de 10 pra não congestionar
    for (let i = 0; i < entries.length; i += 10) {
      const batch = entries.slice(i, i + 10);
      const results = await Promise.all(batch.map(([pid, body]) =>
        API.put(`/api/permissions/${pid}`, body)
          .then(() => ({ ok: true }))
          .catch(e => ({ ok: false, msg: e.message }))
      ));
      for (const r of results) {
        if (r.ok) ok++;
        else { fail++; errors.push(r.msg); }
      }
      // Atualiza progresso no botão
      btn.textContent = `Salvando ${Math.min(i + 10, entries.length)}/${entries.length}...`;
    }

    btn.disabled = false;
    btn.textContent = original;
    if (fail > 0) {
      console.error('Erros de salvamento:', errors);
      UI.toast(`${ok} salvo, ${fail} falha(s) — veja console`, 'err');
    } else {
      UI.toast(`${ok} permissões salvas com sucesso!`, 'ok');
    }
    // Recarrega a matriz para confirmar visualmente
    await loadPerms();
  }

  // ===== Campos Sensíveis (modal) =====
  function openSensitiveModal(mod) {
    const fields = SENSITIVE_FIELDS_BY_MODULE[mod] || [];
    const profiles = permsMeta.PROFILES || [];
    const labelOf = (p) => p.label || p.key;
    const rows = fields.map(f => {
      const cells = profiles.map(p => {
        const r = findPerm(p, mod);
        if (!r) return '<td>--</td>';
        const restricted = (r.restrictedFields || []).includes(f.key);
        const disabled = p.key === 'ADM' ? 'disabled' : '';
        return `<td style="text-align:center;border-left:1px solid var(--bd2)">
          <input type="checkbox" data-sf-pid="${r.id}" data-sf-field="${f.key}" ${restricted?'checked':''} ${disabled}>
        </td>`;
      }).join('');
      return `<tr><td><strong>${UI.escapeHtml(f.label)}</strong> <span class="muted small">${f.key}</span></td>${cells}</tr>`;
    }).join('');

    UI.openModal(`Campos sensíveis: ${mod}`, `
      <p class="muted small" style="margin-bottom:.6rem">
        Marque para <strong>ocultar</strong> o campo no retorno da API para o perfil.
        Útil quando o perfil pode ver a lista mas não deve ver certas colunas (ex.: % comissão).
      </p>
      <div style="overflow-x:auto">
        <table class="table">
          <thead>
            <tr>
              <th>Campo</th>
              ${profiles.map(p => `<th style="text-align:center;border-left:1px solid var(--bd2);min-width:120px">${UI.escapeHtml(labelOf(p))}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="form-actions" style="margin-top:.8rem">
        <button class="btn" id="sf-cancel">Cancelar</button>
        <button class="btn primary" id="sf-save">Salvar restrições</button>
      </div>`);
    document.getElementById('sf-cancel').onclick = UI.closeModal;
    document.getElementById('sf-save').onclick = async () => {
      const byPid = {};
      document.querySelectorAll('[data-sf-pid]').forEach(c => {
        const pid = c.dataset.sfPid;
        byPid[pid] = byPid[pid] || [];
        if (c.checked) byPid[pid].push(c.dataset.sfField);
      });
      let ok=0, fail=0;
      for (const [pid, fields] of Object.entries(byPid)) {
        try { await API.put(`/api/permissions/${pid}`, { restrictedFields: fields }); ok++; }
        catch { fail++; }
      }
      // pra perms que não tinham checkbox (sem campos selecionados), também precisa enviar []
      // No loop acima, byPid só tem pids cujos checkboxes apareceram. Como todos os pids
      // dessa página apareceram (mesmo que vazios), o loop é completo.
      UI.toast(`${ok} salvo${fail?`, ${fail} falha(s)`:''}`, fail?'err':'ok');
      UI.closeModal();
      loadPerms();
    };
  }

  // ===== ETAPAS E ATIVIDADES =====
  async function loadStages() {
    const c = document.getElementById('param-content');
    c.innerHTML = '<div class="muted">Carregando...</div>';
    try {
      stages = await API.get('/api/kanban/stages');
      drawStages();
    } catch (e) { c.innerHTML = `<div class="err">${e.message}</div>`; }
  }
  function drawStages() {
    const c = document.getElementById('param-content');
    c.innerHTML = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.5rem">
          <h3>Etapas e atividades do Kanban</h3>
          <button class="btn primary" id="add-stage">+ Nova etapa</button>
        </div>
        <p class="muted small" style="margin-bottom:1rem">
          Etapas inativas não aparecem no Kanban. Atividades inativas também ficam ocultas em novos cards.
          Excluir uma etapa só é possível se não houver cards usando ela.
        </p>
        ${stages.map(stageCard).join('')}
      </div>`;
    document.getElementById('add-stage').onclick = () => openStageForm();
    c.addEventListener('click', stageHandler);
  }
  function stageCard(s) {
    const acts = (s.activities || []).map(a => `
      <li class="param-act ${a.active?'':'inactive'}">
        <input type="text" data-cl-stage="${s.id}" data-act-edit="${a.id}" value="${UI.escapeHtml(a.label)}">
        <button class="btn small" data-act-save="${a.id}">Salvar</button>
        <button class="btn small ${a.active?'':'primary'}" data-act-toggle="${a.id}" data-active="${a.active}">${a.active?'Desativar':'Ativar'}</button>
        <button class="btn small danger" data-act-del="${a.id}">x</button>
      </li>`).join('');
    return `
      <div class="param-stage ${s.active?'':'inactive'}">
        <div class="param-stage-head">
          <div>
            <span class="param-stage-order">${s.order}</span>
            <strong>${UI.escapeHtml(s.label)}</strong>
            <span class="muted small" style="margin-left:.4rem">[${s.key}]</span>
            ${s.isFinal?'<span class="badge-final">FINAL</span>':''}
            ${s.active?'':'<span class="badge-inactive">INATIVA</span>'}
          </div>
          <div style="display:flex;gap:.3rem;flex-wrap:wrap">
            <button class="btn small" data-stage-edit="${s.id}">Editar</button>
            <button class="btn small ${s.active?'':'primary'}" data-stage-toggle="${s.id}" data-active="${s.active}">${s.active?'Desativar':'Ativar'}</button>
            <button class="btn small danger" data-stage-del="${s.id}">Excluir</button>
          </div>
        </div>
        <div class="muted small" style="margin:.3rem 0 .6rem">
          SLA: ${s.slaHours}h * Responsável padrão: ${s.defaultResponsibleRole || '--'}
        </div>
        <ul class="param-act-list">${acts}</ul>
        <div class="param-act-add">
          <input type="text" id="add-act-${s.id}" placeholder="Nova atividade...">
          <button class="btn small primary" data-act-add="${s.id}">+ Adicionar atividade</button>
        </div>
      </div>`;
  }
  function openStageForm(stage = null) {
    const isNew = !stage;
    UI.openModal(isNew ? 'Nova etapa' : `Editar etapa "${stage.label}"`, `
      <form id="form-stg" class="form-grid">
        <div class="full"><label>Nome (label) *</label><input name="label" required value="${UI.escapeHtml(stage?.label||'')}"></div>
        ${isNew ? '<div class="full"><label>Chave (auto, opcional)</label><input name="key" placeholder="Ex: ONBOARDING (deixar vazio gera automaticamente)"></div>' : ''}
        <div><label>Ordem</label><input type="number" name="order" value="${stage?.order ?? 0}"></div>
        <div><label>SLA (horas)</label><input type="number" min="0" name="slaHours" value="${stage?.slaHours ?? 72}"></div>
        <div class="full"><label>Responsável padrão</label>
          <select name="defaultResponsibleRole">
            <option value=""        ${!stage?.defaultResponsibleRole?'selected':''}>--</option>
            <option value="SAYGO"   ${stage?.defaultResponsibleRole==='SAYGO'?'selected':''}>Saygo</option>
            <option value="PARTNER" ${stage?.defaultResponsibleRole==='PARTNER'?'selected':''}>Interveniente</option>
            <option value="CLIENT"  ${stage?.defaultResponsibleRole==='CLIENT'?'selected':''}>Cliente</option>
            <option value="ADM"     ${stage?.defaultResponsibleRole==='ADM'?'selected':''}>Adm</option>
          </select>
        </div>
        <div class="full"><label><input type="checkbox" name="isFinal" ${stage?.isFinal?'checked':''}> Etapa final (Concluido)</label></div>
        <div class="full"><label><input type="checkbox" name="active" ${stage===null||stage.active?'checked':''}> Ativa</label></div>
        <div class="full form-actions">
          <button type="button" class="btn" id="stg-cancel">Cancelar</button>
          <button type="submit" class="btn primary">Salvar</button>
        </div>
      </form>`);
    document.getElementById('stg-cancel').onclick = UI.closeModal;
    document.getElementById('form-stg').onsubmit = async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const data = {
        label: fd.get('label'),
        key:   fd.get('key') || undefined,
        order: Number(fd.get('order')) || 0,
        slaHours: Number(fd.get('slaHours')) || 72,
        defaultResponsibleRole: fd.get('defaultResponsibleRole') || null,
        isFinal: !!fd.get('isFinal'),
        active:  !!fd.get('active'),
      };
      try {
        if (isNew) await API.post('/api/kanban/stages', data);
        else       await API.put(`/api/kanban/stages/${stage.id}`, data);
        UI.toast('Etapa salva'); UI.closeModal(); loadStages();
      } catch (e) { UI.toast(e.message, 'err'); }
    };
  }
  async function stageHandler(ev) {
    const t = ev.target;
    const id = t.dataset.stageEdit || t.dataset.stageDel || t.dataset.stageToggle
            || t.dataset.actAdd || t.dataset.actSave || t.dataset.actDel || t.dataset.actToggle;
    if (!id) return;
    if (t.dataset.stageEdit) {
      const s = stages.find(x => x.id === id); openStageForm(s);
    } else if (t.dataset.stageDel) {
      if (!confirm('Excluir essa etapa?')) return;
      try { await API.del(`/api/kanban/stages/${id}`); UI.toast('Etapa excluída'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    } else if (t.dataset.stageToggle) {
      const isActive = t.dataset.active === 'true';
      try { await API.put(`/api/kanban/stages/${id}`, { active: !isActive }); UI.toast(isActive?'Inativada':'Ativada'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    } else if (t.dataset.actAdd) {
      const inp = document.getElementById('add-act-' + id);
      const label = inp.value.trim();
      if (!label) return;
      try { await API.post(`/api/kanban/stages/${id}/activities`, { label }); UI.toast('Atividade adicionada'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    } else if (t.dataset.actSave) {
      const inp = document.querySelector(`[data-act-edit="${id}"]`);
      const label = inp.value.trim();
      try { await API.put(`/api/kanban/activities/${id}`, { label }); UI.toast('Atividade atualizada'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    } else if (t.dataset.actDel) {
      if (!confirm('Excluir essa atividade?')) return;
      try { await API.del(`/api/kanban/activities/${id}`); UI.toast('Atividade excluída'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    } else if (t.dataset.actToggle) {
      const isActive = t.dataset.active === 'true';
      try { await API.put(`/api/kanban/activities/${id}`, { active: !isActive }); UI.toast(isActive?'Inativada':'Ativada'); loadStages(); }
      catch (e) { UI.toast(e.message, 'err'); }
    }
  }

  return { render };
})();
