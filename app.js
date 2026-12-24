(() => {
  'use strict';

  // ---------- Config ----------
  const KEY = 'cerebro.v1';
  const MAX_ACTIVE = 2;
  const STATUS = {
    activo: { label: 'Activo' },
    pausa: { label: 'En pausa' },
    idea: { label: 'Idea' },
    terminado: { label: 'Terminado' },
  };
  const COLORS = ['#7c9cff', '#5ee0b0', '#ff8fab', '#ffc46b', '#b18cff', '#5ccfe6', '#ff9f6b'];

  const $app = document.getElementById('app');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const now = () => Date.now();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

  // UI state (not persisted)
  const ui = { modal: null, editingTask: null, docMode: 'split', showDone: false };

  // ---------- Storage ----------
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.projects)) return normalize(d);
      }
    } catch (e) { console.error(e); }
    const s = seed();
    localStorage.setItem(KEY, JSON.stringify(s));
    return s;
  }

  function normalize(d) {
    d.version = 1;
    d.inbox = Array.isArray(d.inbox) ? d.inbox : [];
    d.projects.forEach((p, i) => {
      p.id = p.id || uid();
      p.name = p.name || 'Sin nombre';
      p.emoji = p.emoji || '📦';
      p.color = p.color || COLORS[i % COLORS.length];
      p.description = p.description || '';
      p.status = STATUS[p.status] ? p.status : 'idea';
      p.createdAt = p.createdAt || now();
      p.updatedAt = p.updatedAt || now();
      ['tasks', 'docs', 'ideas', 'links'].forEach((k) => { p[k] = Array.isArray(p[k]) ? p[k] : []; });
    });
    // Enforce the focus rule even on imported data
    let active = 0;
    d.projects.forEach((p) => { if (p.status === 'activo' && ++active > MAX_ACTIVE) p.status = 'pausa'; });
    return d;
  }

  function seed() {
    const t = now();
    return normalize({
      inbox: [],
      projects: [{
        id: uid(), name: 'ELFO text editor', emoji: '🧝', color: '#5ee0b0', status: 'activo',
        description: 'Editor web de archivos para servidores: como nano o vim, pero desde el navegador.',
        createdAt: t, updatedAt: t,
        tasks: [
          { id: uid(), text: 'Escribir aquí las próximas tareas de ELFO', done: false, createdAt: t },
          { id: uid(), text: 'Pegar una lista de varias líneas para crear muchas tareas de golpe', done: false, createdAt: t },
          { id: uid(), text: 'Conocer Cerebro', done: true, createdAt: t },
        ],
        docs: [{
          id: uid(), title: 'Resumen', updatedAt: t,
          content: '# ELFO text editor\n\nEditor web independiente y visual para gestionar archivos en servidores. Perfecto para editar configuraciones (Minecraft, apps Node.js, etc.) **sin SSH** ni editores de terminal.\n\n## Características\n\n- Editor con syntax highlighting (Monaco Editor)\n- Explorador de archivos con navegación de directorios\n- Autenticación con usuario y contraseña\n- Guardado con `Ctrl+S`\n- Interfaz con Tailwind CSS\n- Sanitización de rutas\n\n## Stack\n\n- Frontend: Vite\n- Backend: Node.js 18+\n\n## Pendiente de documentar\n\n- [ ] Arquitectura\n- [ ] Decisiones técnicas\n- [ ] Roadmap\n',
        }],
        ideas: [],
        links: [{ id: uid(), title: 'Repositorio en GitHub', url: 'https://github.com/Jussef/elfo-editor' }],
      }],
    });
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('⚠️ No se pudo guardar: ' + e.message); }
    scheduleSync();
  }
  const touch = (p) => { p.updatedAt = now(); };

  // ---------- Helpers ----------
  const getP = (id) => state.projects.find((p) => p.id === id);
  const activeProjects = () => state.projects.filter((p) => p.status === 'activo');
  const progress = (p) => {
    const t = p.tasks.length, d = p.tasks.filter((x) => x.done).length;
    return { t, d, pct: t ? Math.round((d / t) * 100) : 0 };
  };
  function ago(ts) {
    const s = (now() - ts) / 1000;
    if (s < 60) return 'justo ahora';
    const m = Math.floor(s / 60); if (m < 60) return `hace ${m} min`;
    const h = Math.floor(m / 60); if (h < 24) return `hace ${h} h`;
    const d = Math.floor(h / 24); if (d < 30) return `hace ${d} día${d === 1 ? '' : 's'}`;
    const mo = Math.floor(d / 30); return `hace ${mo} mes${mo === 1 ? '' : 'es'}`;
  }
  const todayStr = () => new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });

  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- Markdown (mini) ----------
  function safeHref(u) {
    u = String(u).trim();
    if (u.startsWith('#')) return u;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    return /^(https?|mailto):/i.test(u) ? u : '#';
  }
  const linkTag = (href, text) => `<a href="${esc(safeHref(href))}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  function inlineMd(s) {
    const codes = [];
    let out = esc(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    out = out
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => linkTag(unesc(u), t))
      .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, (_, pre, u) => pre + linkTag(unesc(u), u))
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  }

  function md(src) {
    const L = String(src || '').replace(/\r/g, '').split('\n');
    const listRe = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
    const isBlockStart = (l) => /^(#{1,6}\s|```|>)/.test(l) || listRe.test(l) || /^(\*\*\*|---|___)\s*$/.test(l);
    let i = 0, out = '';
    while (i < L.length) {
      const l = L[i];
      if (/^```/.test(l)) {
        const buf = []; i++;
        while (i < L.length && !/^```/.test(L[i])) buf.push(L[i++]);
        i++; out += `<pre><code>${esc(buf.join('\n'))}</code></pre>`; continue;
      }
      const h = /^(#{1,6})\s+(.*)$/.exec(l);
      if (h) { out += `<h${h[1].length}>${inlineMd(h[2])}</h${h[1].length}>`; i++; continue; }
      if (/^(\*\*\*|---|___)\s*$/.test(l)) { out += '<hr>'; i++; continue; }
      if (/^>/.test(l)) {
        const buf = [];
        while (i < L.length && /^>/.test(L[i])) buf.push(L[i++].replace(/^>\s?/, ''));
        out += `<blockquote>${md(buf.join('\n'))}</blockquote>`; continue;
      }
      const m = listRe.exec(l);
      if (m) {
        const ordered = /\d/.test(m[1]); const items = [];
        while (i < L.length) {
          const mm = listRe.exec(L[i]);
          if (!mm || /\d/.test(mm[1]) !== ordered) break;
          items.push(mm[2]); i++;
        }
        const tag = ordered ? 'ol' : 'ul';
        out += `<${tag}>${items.map((it) => {
          const c = /^\[([ xX])\]\s+(.*)$/.exec(it);
          return c ? `<li class="md-check"><input type="checkbox" disabled ${c[1] !== ' ' ? 'checked' : ''}> ${inlineMd(c[2])}</li>` : `<li>${inlineMd(it)}</li>`;
        }).join('')}</${tag}>`;
        continue;
      }
      if (!l.trim()) { i++; continue; }
      const buf = [];
      while (i < L.length && L[i].trim() && !(buf.length && isBlockStart(L[i]))) buf.push(L[i++]);
      out += `<p>${buf.map(inlineMd).join('<br>')}</p>`;
    }
    return out || '<p class="muted">Nada que mostrar todavía.</p>';
  }

  // ---------- Router ----------
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    if (parts[0] === 'proyectos') return { view: 'projects' };
    if (parts[0] === 'p' && parts[1]) return { view: 'project', id: parts[1], tab: parts[2] || 'checklist', docId: parts[3] };
    return { view: 'home' };
  }

  // ---------- Views ----------
  function viewHome() {
    const act = activeProjects();
    const bench = state.projects.filter((p) => p.status === 'pausa' || p.status === 'idea').sort((a, b) => b.updatedAt - a.updatedAt);
    const slots = [0, 1].map((i) => (act[i] ? focusCard(act[i]) : emptySlot(bench))).join('');
    return `
      <section class="hero">
        <p class="eyebrow">${esc(todayStr())}</p>
        <h1>Tu foco</h1>
        <p class="muted">Máximo ${MAX_ACTIVE} proyectos activos. Todo lo demás espera en la banca.</p>
      </section>
      <div class="focus-grid">${slots}</div>
      ${capture()}
      ${benchSection(bench)}`;
  }

  function focusCard(p) {
    const pr = progress(p);
    const pending = p.tasks.filter((t) => !t.done).slice(0, 5);
    return `
      <article class="focus-card" style="--c:${p.color}">
        <header class="fc-head">
          <span class="emoji">${esc(p.emoji)}</span>
          <div>
            <h2><a href="#/p/${p.id}">${esc(p.name)}</a></h2>
            <p class="muted small">${esc(p.description || 'Sin descripción')}</p>
          </div>
        </header>
        <div class="progress"><div style="width:${pr.pct}%"></div></div>
        <p class="small muted">${pr.d}/${pr.t} tareas · ${pr.pct}%</p>
        <h4 class="label">Siguiente</h4>
        <ul class="tasks compact">${pending.map((t) => taskRow(p, t, true)).join('') || '<li class="empty small muted">Sin tareas pendientes 🎉</li>'}</ul>
        <form data-form="add-task" data-pid="${p.id}" class="inline-add">
          <input name="text" data-fk="ft-${p.id}" placeholder="+ Agregar tarea" autocomplete="off">
        </form>
        <footer class="fc-foot">
          <a class="btn" href="#/p/${p.id}">Abrir proyecto →</a>
          <button class="btn ghost" data-action="set-status" data-pid="${p.id}" data-status="pausa">Pausar</button>
          <button class="btn ghost" data-action="set-status" data-pid="${p.id}" data-status="terminado">Terminar</button>
        </footer>
      </article>`;
  }

  function emptySlot(bench) {
    return `
      <article class="focus-card empty-slot">
        <div class="slot-icon">＋</div>
        <h2>Slot libre</h2>
        <p class="muted small">¿Qué merece tu foco ahora?</p>
        ${bench.length ? `<div class="slot-pick">${bench.slice(0, 6).map((p) =>
          `<button class="chip" style="--c:${p.color}" data-action="set-status" data-pid="${p.id}" data-status="activo">${esc(p.emoji)} ${esc(p.name)}</button>`).join('')}</div>` : ''}
        <button class="btn ghost" data-action="new-project" data-status="activo">+ Nuevo proyecto</button>
      </article>`;
  }

  function capture() {
    const targets = state.projects.filter((p) => p.status !== 'terminado');
    return `
      <section class="card capture">
        <div class="section-head"><h3>🧠 Descarga tu cerebro</h3><span class="small muted">Atajo: <kbd>/</kbd></span></div>
        <form data-form="inbox">
          <input name="text" data-fk="inbox" placeholder="Escribe una idea y Enter… (pega varias líneas para varias ideas)" autocomplete="off">
        </form>
        ${state.inbox.length ? `<ul class="inbox">${state.inbox.map((i) => `
          <li>
            <span class="grow">${inlineMd(i.text)}</span>
            <span class="small muted nowrap">${ago(i.createdAt)}</span>
            <div class="row-actions">
              <select data-change="inbox-move" data-iid="${i.id}" title="Mover a un proyecto">
                <option value="">Mover a…</option>
                ${targets.map((p) => `<option value="${p.id}">${esc(p.emoji)} ${esc(p.name)}</option>`).join('')}
              </select>
              <button class="icon-btn" title="Convertir en proyecto nuevo" data-action="inbox-to-project" data-iid="${i.id}">🚀</button>
              <button class="icon-btn" title="Borrar" data-action="inbox-del" data-iid="${i.id}">✕</button>
            </div>
          </li>`).join('')}</ul>`
          : '<p class="muted small">Inbox vacío. Suelta aquí cualquier idea; luego la mueves a un proyecto o la conviertes en uno nuevo.</p>'}
      </section>`;
  }

  function benchSection(bench) {
    if (!bench.length) return '';
    return `
      <section>
        <div class="section-head"><h3>En la banca <span class="count">${bench.length}</span></h3><a href="#/proyectos" class="small">Ver todos →</a></div>
        <div class="bench">${bench.map(miniCard).join('')}</div>
      </section>`;
  }

  function miniCard(p) {
    const pr = progress(p);
    return `
      <a class="mini-card s-${p.status}" href="#/p/${p.id}" style="--c:${p.color}">
        <span class="emoji">${esc(p.emoji)}</span>
        <span class="mini-body">
          <strong>${esc(p.name)}</strong>
          <span class="small muted">${STATUS[p.status].label} · ${pr.d}/${pr.t} tareas · ${ago(p.updatedAt)}</span>
        </span>
      </a>`;
  }

  function viewProjects() {
    return `
      <section class="hero">
        <h1>Proyectos</h1>
        <form data-form="new-project" class="inline-add big">
          <input name="name" data-fk="newp" placeholder="Nombre del nuevo proyecto (entra como Idea)" autocomplete="off">
          <button class="btn">Crear</button>
        </form>
      </section>
      ${Object.keys(STATUS).map((s) => {
        const list = state.projects.filter((p) => p.status === s).sort((a, b) => b.updatedAt - a.updatedAt);
        return `
          <section>
            <div class="section-head"><h3>${STATUS[s].label} <span class="count">${list.length}${s === 'activo' ? ' / ' + MAX_ACTIVE : ''}</span></h3></div>
            ${list.length ? `<div class="bench">${list.map(miniCard).join('')}</div>` : '<p class="muted small">—</p>'}
          </section>`;
      }).join('')}`;
  }

  const TABS = [
    ['checklist', 'Checklist', (p) => p.tasks.filter((t) => !t.done).length],
    ['docs', 'Docs', (p) => p.docs.length],
    ['ideas', 'Ideas', (p) => p.ideas.length],
    ['links', 'Links', (p) => p.links.length],
  ];

  function viewProject(p, r) {
    const tab = TABS.some((t) => t[0] === r.tab) ? r.tab : 'checklist';
    const pr = progress(p);
    const body = { checklist: tabChecklist, docs: tabDocs, ideas: tabIdeas, links: tabLinks }[tab](p, r);
    return `
      <div class="project" style="--c:${p.color}">
        <a href="#/" class="small muted back">← Inicio</a>
        <header class="p-head">
          <input class="emoji-input" data-field="emoji" data-pid="${p.id}" value="${esc(p.emoji)}" maxlength="8" aria-label="Emoji del proyecto">
          <div class="p-titles">
            <input class="title-input" data-field="name" data-pid="${p.id}" value="${esc(p.name)}" aria-label="Nombre del proyecto">
            <textarea class="desc-input" data-field="description" data-pid="${p.id}" rows="2" placeholder="¿De qué trata este proyecto?">${esc(p.description)}</textarea>
          </div>
        </header>
        <div class="p-meta">
          <div class="seg status-seg">${Object.entries(STATUS).map(([k, v]) =>
            `<button class="${p.status === k ? 'on' : ''} s-${k}" data-action="set-status" data-pid="${p.id}" data-status="${k}">${v.label}</button>`).join('')}</div>
          <div class="colors">${COLORS.map((c) =>
            `<button class="swatch ${p.color === c ? 'on' : ''}" style="background:${c}" data-action="set-color" data-pid="${p.id}" data-color="${c}" aria-label="Color ${c}"></button>`).join('')}</div>
        </div>
        <div class="progress big"><div style="width:${pr.pct}%"></div></div>
        <p class="small muted">${pr.d}/${pr.t} tareas completadas · actualizado ${ago(p.updatedAt)}</p>
        <nav class="tabs">${TABS.map(([k, l, c]) =>
          `<a href="#/p/${p.id}/${k}" class="${k === tab ? 'on' : ''}">${l}<span class="count">${c(p)}</span></a>`).join('')}</nav>
        <div class="tab-body">${body}</div>
        <footer class="danger-zone">
          <button class="btn danger" data-action="del-project" data-pid="${p.id}">Eliminar proyecto</button>
        </footer>
      </div>`;
  }

  function taskRow(p, t, compact) {
    const ids = `data-pid="${p.id}" data-tid="${t.id}"`;
    if (!compact && ui.editingTask === t.id) {
      return `<li class="task editing"><form data-form="edit-task" ${ids}><input name="text" data-fk="edit-${t.id}" value="${esc(t.text)}" autocomplete="off"></form></li>`;
    }
    return `
      <li class="task ${t.done ? 'done' : ''}">
        <label class="check"><input type="checkbox" ${t.done ? 'checked' : ''} data-action="toggle-task" ${ids}><span></span></label>
        <span class="task-text" ${compact ? '' : `data-action="edit-task" data-tid="${t.id}" title="Clic para editar"`}>${inlineMd(t.text)}</span>
        ${compact ? '' : `
        <div class="row-actions">
          <button class="icon-btn" title="Subir" data-action="move-task" data-dir="-1" ${ids}>↑</button>
          <button class="icon-btn" title="Bajar" data-action="move-task" data-dir="1" ${ids}>↓</button>
          <button class="icon-btn" title="Borrar" data-action="del-task" ${ids}>✕</button>
        </div>`}
      </li>`;
  }

  function tabChecklist(p) {
    const pend = p.tasks.filter((t) => !t.done), done = p.tasks.filter((t) => t.done);
    return `
      <form data-form="add-task" data-pid="${p.id}" class="inline-add">
        <input name="text" data-fk="task-${p.id}" placeholder="Agregar tarea y Enter… (pega varias líneas para crear varias)" autocomplete="off">
      </form>
      <ul class="tasks">${pend.map((t) => taskRow(p, t)).join('')}</ul>
      ${pend.length ? '' : '<p class="muted small empty">No hay tareas pendientes.</p>'}
      ${done.length ? `
        <details class="done-list" ${ui.showDone ? 'open' : ''}>
          <summary>Completadas (${done.length})</summary>
          <ul class="tasks">${done.map((t) => taskRow(p, t)).join('')}</ul>
          <button class="btn ghost small" data-action="clear-done" data-pid="${p.id}">Limpiar completadas</button>
        </details>` : ''}`;
  }

  function tabDocs(p, r) {
    const doc = p.docs.find((d) => d.id === r.docId) || p.docs[0];
    return `
      <div class="docs">
        <aside class="doc-list">
          <button class="btn small" data-action="new-doc" data-pid="${p.id}">+ Nuevo doc</button>
          <ul>${p.docs.map((d) =>
            `<li><a href="#/p/${p.id}/docs/${d.id}" class="${doc && d.id === doc.id ? 'on' : ''}" data-doc-link="${d.id}">${esc(d.title || 'Sin título')}</a></li>`).join('')}</ul>
        </aside>
        <div class="doc-main">${doc ? docEditor(p, doc) : '<p class="muted empty">Aún no hay documentación. Crea el primer doc: arquitectura, decisiones, roadmap…</p>'}</div>
      </div>`;
  }

  function docEditor(p, d) {
    const mode = ui.docMode;
    const ids = `data-pid="${p.id}" data-did="${d.id}"`;
    return `
      <div class="doc-toolbar">
        <input class="doc-title" data-doc-field="title" ${ids} value="${esc(d.title)}" placeholder="Título del doc">
        <div class="seg">${[['edit', 'Editar'], ['split', 'Dividido'], ['view', 'Vista']].map(([k, l]) =>
          `<button class="${mode === k ? 'on' : ''}" data-action="doc-mode" data-mode="${k}">${l}</button>`).join('')}</div>
        <button class="icon-btn" title="Borrar doc" data-action="del-doc" ${ids}>🗑</button>
      </div>
      <div class="doc-panes mode-${mode}">
        ${mode !== 'view' ? `<textarea class="doc-content" data-doc-field="content" ${ids} placeholder="Escribe en Markdown…  # Título, - lista, - [ ] checklist, **negritas**, \`código\`">${esc(d.content)}</textarea>` : ''}
        ${mode !== 'edit' ? `<div class="md" id="md-preview">${md(d.content)}</div>` : ''}
      </div>
      <p class="small muted" id="doc-saved">Markdown · guardado automático · ${ago(d.updatedAt)}</p>`;
  }

  function tabIdeas(p) {
    return `
      <form data-form="add-idea" data-pid="${p.id}" class="inline-add">
        <input name="text" data-fk="idea-${p.id}" placeholder="Idea suelta para este proyecto y Enter…" autocomplete="off">
      </form>
      ${p.ideas.length ? `<ul class="inbox">${p.ideas.map((i) => `
        <li>
          <span class="grow">${inlineMd(i.text)}</span>
          <span class="small muted nowrap">${ago(i.createdAt)}</span>
          <div class="row-actions">
            <button class="btn ghost small" data-action="idea-to-task" data-pid="${p.id}" data-iid="${i.id}" title="Convertir en tarea">→ Tarea</button>
            <button class="icon-btn" title="Borrar" data-action="del-idea" data-pid="${p.id}" data-iid="${i.id}">✕</button>
          </div>
        </li>`).join('')}</ul>` : '<p class="muted small empty">Sin ideas todavía. Las ideas son cosas "algún día"; cuando estén listas, conviértelas en tarea.</p>'}`;
  }

  function tabLinks(p) {
    return `
      <form data-form="add-link" data-pid="${p.id}" class="link-form">
        <input name="title" placeholder="Título (opcional)" autocomplete="off">
        <input name="url" data-fk="link-${p.id}" placeholder="https://…" autocomplete="off" required>
        <button class="btn">Agregar</button>
      </form>
      ${p.links.length ? `<ul class="links">${p.links.map((l) => `
        <li>
          <a href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">
            <strong>${esc(l.title || l.url)}</strong>
            <span class="small muted">${esc(l.url)}</span>
          </a>
          <button class="icon-btn" title="Borrar" data-action="del-link" data-pid="${p.id}" data-lid="${l.id}">✕</button>
        </li>`).join('')}</ul>` : '<p class="muted small empty">Repo, diseños en Figma, referencias, docs externas…</p>'}`;
  }

  function viewMissing() {
    return `<section class="hero"><h1>Proyecto no encontrado</h1><p><a href="#/">← Volver al inicio</a></p></section>`;
  }

  function viewModal() {
    const m = ui.modal;
    if (!m) return '';
    if (m.type === 'swap') {
      const target = getP(m.pid);
      if (!target) return '';
      return `
        <div class="modal-back">
          <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
            <h3 id="mt">Ya tienes ${MAX_ACTIVE} proyectos activos</h3>
            <p class="muted">Para darle foco a <strong>${esc(target.emoji)} ${esc(target.name)}</strong>, elige cuál pasa a pausa:</p>
            <div class="swap-list">${activeProjects().map((a) => `
              <button class="swap-btn" style="--c:${a.color}" data-action="swap" data-out="${a.id}" data-in="${target.id}">
                <span class="emoji">${esc(a.emoji)}</span>
                <span class="grow"><strong>${esc(a.name)}</strong><br><span class="small muted">${progress(a).pct}% · ${ago(a.updatedAt)}</span></span>
                <span class="small swap-cta">Pausar</span>
              </button>`).join('')}
            </div>
            <div class="modal-actions"><button class="btn ghost" data-action="close-modal">Cancelar</button></div>
          </div>
        </div>`;
    }
    if (m.type === 'new') {
      return `
        <div class="modal-back">
          <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
            <h3 id="mt">Nuevo proyecto${m.status === 'activo' ? ' activo' : ''}</h3>
            <form data-form="modal-new-project" data-status="${m.status}">
              <input name="name" data-fk="modal-new" placeholder="Nombre del proyecto" autocomplete="off" required>
              <div class="modal-actions">
                <button type="button" class="btn ghost" data-action="close-modal">Cancelar</button>
                <button class="btn">Crear</button>
              </div>
            </form>
          </div>
        </div>`;
    }
    return '';
  }

  // ---------- Render ----------
  function render(focusKey) {
    const r = route();
    const fk = focusKey || document.activeElement?.dataset?.fk;
    let html;
    if (r.view === 'projects') html = viewProjects();
    else if (r.view === 'project') { const p = getP(r.id); html = p ? viewProject(p, r) : viewMissing(); }
    else html = viewHome();
    $app.innerHTML = html + viewModal();

    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === r.view));
    const n = activeProjects().length;
    const pill = document.getElementById('focus-pill');
    pill.textContent = `Foco ${n}/${MAX_ACTIVE}`;
    pill.classList.toggle('full', n >= MAX_ACTIVE);
    const p = r.view === 'project' && getP(r.id);
    document.title = p ? `${p.emoji} ${p.name} · Cerebro` : 'Cerebro · Foco de proyectos';

    const target = (ui.modal && $app.querySelector('.modal [data-fk]')) || (fk && $app.querySelector(`[data-fk="${CSS.escape(fk)}"]`));
    if (target) { target.focus(); if (target.select && fk && fk.startsWith('edit-')) target.select(); }
  }

  // ---------- Actions ----------
  function commit(p) { if (p) touch(p); save(); render(); }

  function setStatus(pid, s) {
    const p = getP(pid);
    if (!p || p.status === s) return;
    if (s === 'activo' && activeProjects().length >= MAX_ACTIVE) {
      ui.modal = { type: 'swap', pid }; render(); return;
    }
    p.status = s; commit(p);
    toast(s === 'activo' ? `🎯 ${p.name} ahora está en foco` : `${p.name} → ${STATUS[s].label}`);
  }

  function createProject(name, status) {
    name = name.trim(); if (!name) return null;
    const t = now();
    const p = {
      id: uid(), name, emoji: '💡', color: COLORS[state.projects.length % COLORS.length],
      description: '', status: 'idea', createdAt: t, updatedAt: t, tasks: [], docs: [], ideas: [], links: [],
    };
    state.projects.push(p);
    if (status === 'activo' && activeProjects().length < MAX_ACTIVE) p.status = 'activo';
    save();
    return p;
  }

  const splitLines = (text) => text.split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*+]|\d+[.)])?\s*(?:\[[ xX]\]\s*)?/, '').trim()).filter(Boolean);

  function addItems(form, lines) {
    const p = form.dataset.pid && getP(form.dataset.pid);
    const t = now();
    switch (form.dataset.form) {
      case 'inbox': lines.forEach((text) => state.inbox.unshift({ id: uid(), text, createdAt: t })); commit(); break;
      case 'add-task': lines.forEach((text) => p.tasks.push({ id: uid(), text, done: false, createdAt: t })); commit(p); break;
      case 'add-idea': lines.forEach((text) => p.ideas.unshift({ id: uid(), text, createdAt: t })); commit(p); break;
      default: return false;
    }
    if (lines.length > 1) toast(`✓ ${lines.length} elementos agregados`);
    return true;
  }

  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-back')) { ui.modal = null; render(); return; }
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const d = el.dataset;
    const p = d.pid ? getP(d.pid) : null;
    const task = p && d.tid ? p.tasks.find((t) => t.id === d.tid) : null;

    switch (d.action) {
      case 'set-status': setStatus(d.pid, d.status); break;
      case 'set-color': p.color = d.color; commit(p); break;
      case 'swap': {
        const out = getP(d.out), inn = getP(d.in);
        out.status = 'pausa'; inn.status = 'activo'; touch(out); touch(inn);
        ui.modal = null; commit();
        toast(`⏸ ${out.name} en pausa · 🎯 ${inn.name} en foco`);
        break;
      }
      case 'close-modal': ui.modal = null; render(); break;
      case 'new-project': ui.modal = { type: 'new', status: d.status || 'idea' }; render(); break;
      case 'del-project':
        if (confirm(`¿Eliminar "${p.name}" con todas sus tareas, docs, ideas y links? No se puede deshacer.`)) {
          state.projects = state.projects.filter((x) => x !== p); save(); location.hash = '#/'; toast('Proyecto eliminado');
        }
        break;
      case 'toggle-task': task.done = !task.done; commit(p); break;
      case 'edit-task': if (e.target.closest('a')) return; ui.editingTask = d.tid; render(`edit-${d.tid}`); break;
      case 'del-task': p.tasks = p.tasks.filter((t) => t !== task); commit(p); break;
      case 'move-task': {
        const i = p.tasks.indexOf(task), dir = +d.dir;
        for (let j = i + dir; j >= 0 && j < p.tasks.length; j += dir) {
          if (p.tasks[j].done === task.done) { [p.tasks[i], p.tasks[j]] = [p.tasks[j], p.tasks[i]]; break; }
        }
        commit(p); break;
      }
      case 'clear-done': p.tasks = p.tasks.filter((t) => !t.done); commit(p); break;
      case 'new-doc': {
        const doc = { id: uid(), title: 'Nuevo doc', content: '', updatedAt: now() };
        p.docs.push(doc); touch(p); save(); ui.docMode = 'split';
        location.hash = `#/p/${p.id}/docs/${doc.id}`;
        break;
      }
      case 'del-doc': {
        const doc = p.docs.find((x) => x.id === d.did);
        if (confirm(`¿Eliminar el doc "${doc.title || 'Sin título'}"?`)) {
          p.docs = p.docs.filter((x) => x !== doc); touch(p); save(); location.hash = `#/p/${p.id}/docs`; render();
        }
        break;
      }
      case 'doc-mode': ui.docMode = d.mode; render(); break;
      case 'idea-to-task': {
        const idea = p.ideas.find((x) => x.id === d.iid);
        p.ideas = p.ideas.filter((x) => x !== idea);
        p.tasks.push({ id: uid(), text: idea.text, done: false, createdAt: now() });
        commit(p); toast('✓ Idea convertida en tarea'); break;
      }
      case 'del-idea': p.ideas = p.ideas.filter((x) => x.id !== d.iid); commit(p); break;
      case 'del-link': p.links = p.links.filter((x) => x.id !== d.lid); commit(p); break;
      case 'inbox-del': state.inbox = state.inbox.filter((x) => x.id !== d.iid); commit(); break;
      case 'inbox-to-project': {
        const item = state.inbox.find((x) => x.id === d.iid);
        const np = createProject(item.text, 'idea');
        state.inbox = state.inbox.filter((x) => x !== item); save();
        location.hash = `#/p/${np.id}`; toast('🚀 Proyecto creado como Idea');
        break;
      }
      case 'export': exportData(); break;
      case 'import': document.getElementById('import-file').click(); break;
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const fd = new FormData(form);
    const p = form.dataset.pid && getP(form.dataset.pid);
    switch (form.dataset.form) {
      case 'inbox': case 'add-task': case 'add-idea': {
        const text = String(fd.get('text') || '').trim();
        if (text) addItems(form, [text]);
        break;
      }
      case 'edit-task': {
        const task = p.tasks.find((t) => t.id === form.dataset.tid);
        const text = String(fd.get('text') || '').trim();
        ui.editingTask = null;
        if (task && text) task.text = text;
        commit(p); break;
      }
      case 'add-link': {
        const url = String(fd.get('url') || '').trim();
        if (!url) return;
        p.links.push({ id: uid(), title: String(fd.get('title') || '').trim(), url });
        commit(p); break;
      }
      case 'new-project': {
        const np = createProject(String(fd.get('name') || ''), 'idea');
        if (np) location.hash = `#/p/${np.id}`;
        break;
      }
      case 'modal-new-project': {
        const np = createProject(String(fd.get('name') || ''), form.dataset.status);
        ui.modal = null;
        if (np) { location.hash = `#/p/${np.id}`; if (np.status === 'activo') toast(`🎯 ${np.name} en foco`); }
        else render();
        break;
      }
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.change === 'inbox-move' && el.value) {
      const p = getP(el.value);
      const item = state.inbox.find((x) => x.id === el.dataset.iid);
      state.inbox = state.inbox.filter((x) => x !== item);
      p.ideas.unshift({ id: uid(), text: item.text, createdAt: item.createdAt });
      commit(p); toast(`→ Movida a ideas de ${p.name}`);
    }
    if (el.id === 'import-file' && el.files[0]) importData(el.files[0]);
  });

  // Text fields save silently (no re-render) so typing is never interrupted
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.field) {
      const p = getP(el.dataset.pid);
      p[el.dataset.field] = el.value; touch(p); save();
      if (el.dataset.field !== 'description') document.title = `${p.emoji} ${p.name} · Cerebro`;
    } else if (el.dataset.docField) {
      const p = getP(el.dataset.pid);
      const doc = p.docs.find((x) => x.id === el.dataset.did);
      doc[el.dataset.docField] = el.value; doc.updatedAt = now(); touch(p); save();
      if (el.dataset.docField === 'content') {
        const prev = document.getElementById('md-preview');
        if (prev) prev.innerHTML = md(el.value);
      } else {
        const link = document.querySelector(`[data-doc-link="${doc.id}"]`);
        if (link) link.textContent = el.value || 'Sin título';
      }
      const saved = document.getElementById('doc-saved');
      if (saved) saved.textContent = 'Markdown · guardado automático · justo ahora';
    }
  });

  // Paste multiple lines => multiple items (brain dump!)
  document.addEventListener('paste', (e) => {
    const form = e.target.closest?.('[data-form="inbox"],[data-form="add-task"],[data-form="add-idea"]');
    if (!form) return;
    const text = e.clipboardData.getData('text');
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    addItems(form, splitLines(text));
  });

  document.addEventListener('toggle', (e) => {
    if (e.target.classList?.contains('done-list')) ui.showDone = e.target.open;
  }, true);

  // Leaving the edit input saves it
  document.addEventListener('focusout', (e) => {
    const form = e.target.closest?.('[data-form="edit-task"]');
    if (form && ui.editingTask) form.requestSubmit();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (ui.modal) { ui.modal = null; render(); }
      else if (ui.editingTask) { ui.editingTask = null; render(); }
      return;
    }
    // Tab inside the doc editor inserts spaces
    if (e.key === 'Tab' && e.target.classList.contains('doc-content')) {
      e.preventDefault();
      const ta = e.target, s = ta.selectionStart;
      ta.setRangeText('  ', s, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (route().view !== 'home') location.hash = '#/';
      setTimeout(() => document.querySelector('[data-fk="inbox"]')?.focus(), 0);
    }
  });

  // ---------- Backup ----------
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cerebro-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('⤓ Respaldo exportado');
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!d || !Array.isArray(d.projects)) throw new Error('El archivo no parece un respaldo de Cerebro');
        if (!confirm(`Importar ${d.projects.length} proyecto(s) reemplazará tus datos actuales. ¿Continuar?`)) return;
        state = normalize(d); save(); location.hash = '#/'; render(); toast('⤒ Respaldo importado');
      } catch (err) { alert('No se pudo importar: ' + err.message); }
      finally { document.getElementById('import-file').value = ''; }
    };
    reader.readAsText(file);
  }

  // ---------- Conexión Depredador (Mis Proyectos API) ----------
  // Depredador es la fuente de verdad de los proyectos. Lo que la API no
  // conoce (emoji, color, ideas, links extra, docs extra, inbox) se guarda
  // local en este navegador y se mezcla por id al sincronizar.
  // El token nunca va en el código: se pega una vez con el botón ⚙.
  const API_KEY = 'cerebro.api.v1';
  const EXTRAS_KEY = 'cerebro.extras.v1';
  const SYNCED_KEY = 'cerebro.synced.v1';
  const apiCfg = () => { try { return JSON.parse(localStorage.getItem(API_KEY)) || {}; } catch (e) { return {}; } };
  const apiOn = () => { const c = apiCfg(); return !!(c.base && c.token); };
  let syncing = false, syncTimer = null, suppressSync = false;

  const loadJSON = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } };
  const extrasAll = () => loadJSON(EXTRAS_KEY, {});
  const syncedAll = () => loadJSON(SYNCED_KEY, {});

  function apiFetch(path, opts = {}) {
    const c = apiCfg();
    return fetch(c.base.replace(/\/$/, '') + path, {
      ...opts,
      headers: { 'Authorization': 'Bearer ' + c.token, 'Content-Type': 'application/json', ...(opts.headers || {}) },
    }).then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('API ' + r.status + (data.error ? ' ' + data.error : ''));
      return data;
    });
  }

  // Cerebro -> API
  function toApi(p, i) {
    const ex = extrasAll()[p.id] || {};
    return {
      name: p.name,
      status: p.status === 'activo' || p.status === 'pausa' ? 'en_curso' : p.status,
      focus: p.status === 'activo',
      description: p.description || '',
      documentation: (p.docs[0] && p.docs[0].content) || '',
      notes: ex.notes || '',
      next_step: ex.next_step || '',
      link: (p.links[0] && p.links[0].url) || '',
      sort_order: i,
      checklist: p.tasks.map((t) => ({ id: t.id, text: t.text, done: !!t.done, createdAt: t.createdAt })),
    };
  }

  // API -> Cerebro (mezcla extras locales por id)
  function toCerebro(a, i) {
    const ex = extrasAll()[a.id] || {};
    const local = state.projects.find((p) => p.id === a.id);
    const docs = [];
    if (a.documentation) docs.push({ id: (local && local.docs[0] && local.docs[0].id) || uid(), title: 'Documentación', content: a.documentation, updatedAt: a.updated_at * 1000 });
    (ex.docsExtra || []).forEach((d) => docs.push(d));
    const links = (ex.links || []).slice();
    if (a.link && !links.some((l) => l.url === a.link)) links.unshift({ id: uid(), title: 'Enlace', url: a.link });
    return {
      id: a.id,
      name: a.name,
      emoji: ex.emoji || (local && local.emoji) || '📦',
      color: ex.color || (local && local.color) || COLORS[i % COLORS.length],
      description: a.description || '',
      status: a.status === 'en_curso' ? (a.focus ? 'activo' : 'pausa') : a.status,
      createdAt: a.created_at * 1000,
      updatedAt: a.updated_at * 1000,
      tasks: (a.checklist || []).map((t) => ({
        id: t.id || uid(),
        text: t.text || t.label || t.title || '',
        done: !!(t.done ?? t.checked ?? t.completed),
        createdAt: t.createdAt || a.created_at * 1000,
      })),
      docs,
      ideas: ex.ideas || [],
      links,
    };
  }

  function saveExtras() {
    const all = {};
    state.projects.forEach((p) => {
      const prev = extrasAll()[p.id] || {};
      all[p.id] = {
        emoji: p.emoji, color: p.color, ideas: p.ideas, links: p.links,
        docsExtra: p.docs.slice(1), notes: prev.notes || '', next_step: prev.next_step || '',
      };
    });
    try { localStorage.setItem(EXTRAS_KEY, JSON.stringify(all)); } catch (e) { /* sin espacio */ }
  }

  function setSyncPill(txt, title) {
    const el = document.getElementById('sync-pill');
    if (el) { el.textContent = txt; el.title = title || ''; }
  }

  async function apiPull() {
    const data = await apiFetch('/api/projects');
    const remote = data.projects || [];
    // Primera conexión: adoptar el id de Depredador en proyectos locales
    // con el mismo nombre, para no duplicarlos al subir.
    if (!Object.keys(syncedAll()).length) {
      remote.forEach((a) => {
        const local = state.projects.find((p) => p.id !== a.id && p.name.trim().toLowerCase() === a.name.trim().toLowerCase());
        if (local) {
          const all = extrasAll();
          all[a.id] = { emoji: local.emoji, color: local.color, ideas: local.ideas, links: local.links, docsExtra: local.docs.slice(1) };
          localStorage.setItem(EXTRAS_KEY, JSON.stringify(all));
        }
      });
    }
    // Guardar notes/next_step que vienen de Depredador en extras
    const all = extrasAll();
    remote.forEach((a) => { all[a.id] = { ...(all[a.id] || {}), notes: a.notes || '', next_step: a.next_step || '' }; });
    localStorage.setItem(EXTRAS_KEY, JSON.stringify(all));

    const inbox = state.inbox;
    state = normalize({ version: 1, inbox, projects: remote.map(toCerebro) });
    const synced = {};
    state.projects.forEach((p, i) => { synced[p.id] = JSON.stringify(toApi(p, i)); });
    localStorage.setItem(SYNCED_KEY, JSON.stringify(synced));
    suppressSync = true; save(); suppressSync = false;
    saveExtras();
    render();
  }

  async function apiPush() {
    if (!apiOn() || syncing) return;
    syncing = true; setSyncPill('⟳', 'Sincronizando con Depredador…');
    try {
      saveExtras();
      const synced = syncedAll();
      const currentIds = new Set(state.projects.map((p) => p.id));
      // Borrados
      for (const id of Object.keys(synced)) {
        if (!currentIds.has(id)) { await apiFetch('/api/projects/' + id, { method: 'DELETE' }); delete synced[id]; }
      }
      // Nuevos y editados
      for (let i = 0; i < state.projects.length; i++) {
        const p = state.projects[i];
        const payload = toApi(p, i);
        const hash = JSON.stringify(payload);
        if (!(p.id in synced)) {
          const created = await apiFetch('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
          const oldId = p.id;
          p.id = created.project.id;
          const all = extrasAll(); all[p.id] = all[oldId]; delete all[oldId];
          localStorage.setItem(EXTRAS_KEY, JSON.stringify(all));
          if (location.hash.includes(oldId)) location.hash = location.hash.replace(oldId, p.id);
          synced[p.id] = JSON.stringify(toApi(p, i));
        } else if (synced[p.id] !== hash) {
          await apiFetch('/api/projects/' + p.id, { method: 'PATCH', body: JSON.stringify(payload) });
          synced[p.id] = hash;
        }
      }
      localStorage.setItem(SYNCED_KEY, JSON.stringify(synced));
      suppressSync = true; save(); suppressSync = false;
      setSyncPill('✓', 'Sincronizado con Depredador');
    } catch (e) {
      console.error(e);
      setSyncPill('⚠️', 'No se pudo sincronizar: ' + e.message);
      toast('⚠️ Depredador: ' + e.message);
    } finally { syncing = false; }
  }

  function scheduleSync() {
    if (!apiOn() || suppressSync) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(apiPush, 800);
  }

  async function apiConnect() {
    const c = apiCfg();
    const base = prompt('URL de la API en Depredador:', c.base || 'https://proyectos.depredador.app');
    if (base === null) return;
    const token = prompt('Token de escritura (se guarda solo en este navegador, nunca en el repo).\nDéjalo vacío para desconectar:', c.token || '');
    if (token === null) return;
    if (!token.trim()) {
      localStorage.removeItem(API_KEY);
      setSyncPill('○', 'Sin conexión a Depredador');
      toast('Desconectado de Depredador, sigues en modo local');
      return;
    }
    localStorage.setItem(API_KEY, JSON.stringify({ base: base.trim(), token: token.trim() }));
    setSyncPill('⟳', 'Conectando…');
    try {
      await apiPull();
      await apiPush();
      toast('✓ Conectado a Depredador: ' + state.projects.length + ' proyectos');
    } catch (e) {
      setSyncPill('⚠️', 'Error: ' + e.message);
      toast('⚠️ No se pudo conectar: ' + e.message);
    }
  }

  function apiBoot() {
    const right = document.querySelector('.topbar-right');
    if (right && !document.getElementById('sync-btn')) {
      const pill = document.createElement('span');
      pill.id = 'sync-pill'; pill.className = 'focus-pill';
      pill.textContent = apiOn() ? '⟳' : '○';
      pill.title = apiOn() ? 'Conectado a Depredador' : 'Sin conexión a Depredador';
      const btn = document.createElement('button');
      btn.id = 'sync-btn'; btn.className = 'icon-btn';
      btn.title = 'Conexión a Depredador (API de proyectos)';
      btn.textContent = '⚙';
      btn.addEventListener('click', apiConnect);
      right.prepend(pill, btn);
    }
    if (apiOn()) {
      apiPull()
        .then(() => { setSyncPill('✓', 'Sincronizado con Depredador'); return apiPush(); })
        .catch((e) => { setSyncPill('⚠️', 'Sin conexión: ' + e.message); toast('⚠️ Depredador no respondió, modo local'); });
    }
  }
  // ---------- Boot ----------
  window.addEventListener('hashchange', () => { ui.editingTask = null; ui.modal = null; render(); window.scrollTo(0, 0); });
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    if (document.activeElement?.matches('textarea, input[data-field], input[data-doc-field]')) return;
    state = load(); render();
  });
  render(); apiBoot();
})();
