/* =====================================================
   BUILDMYSTORE — Cost Tracker  |  script.js
   Full-Stack Edition: Vanilla JS + REST API + MongoDB
   ===================================================== */
'use strict';

/* ── API base URL ── */
// For Vanilla JS / direct deployment on Render
let API = 'https://<my-backend>.onrender.com/api'; 
// If using React or a bundler, utilize REACT_APP_API_URL:
// API = process.env.REACT_APP_API_URL || 'https://<my-backend>.onrender.com/api';

// For local development fallback:
if (window.location.hostname === 'localhost') {
  API = 'http://localhost:3001/api';
}

const USERS_KEY  = 'bms_users_v2';   // auth stays localStorage
const SESSION_KEY= 'bms_session_v2'; // current user session

/* ── Cascading catalog: Section → Category → Items ── */
const CATALOG = {
  'Materials': {
    'Carpentry':   ['Plywood 19mm','Plywood 12mm','Plywood 6mm','MDF Board','Laminate Sheet','Veneer','Fevicol / Adhesive','Hardware & Fittings','Wooden Frames','Shelving Units','Other Carpentry'],
    'Electrical':  ['Wiring (Cable Roll)','MCB / Distribution Board','LED Fixtures','Switches & Sockets','Conduit Pipes','UPS / Inverter','Electrical Accessories','Other Electrical'],
    'Gypsum':      ['Gypsum Boards','Gypsum Grid','Ceiling Tiles','False Ceiling Frame','Cornice / Coving','Other Gypsum'],
    'Plumbing':    ['PVC Pipes','CP Fittings','Water Tank','Faucets & Taps','Drainage Work','Water Heater','Valves & Couplings','Other Plumbing'],
    'Flooring':    ['Ceramic Tiles','Vitrified Tiles','Marble','Granite','Vinyl / PVC Flooring','Epoxy Coating','Grouting Material','Anti-slip Mat','Other Flooring'],
    'Paint':       ['Interior Paint','Exterior Paint','Wall Primer','Wall Putty','Texture Paint','Paint Polish / PU','Distemper','Other Paint'],
    'IT Infra':    ['Network Cabling','Router / Switch','CCTV System','POS Terminal','Server Rack / NAS','UPS for IT','Barcode Scanner','Other IT'],
    'VM / Glass':  ['Toughened Glass','Glass Partition','Mirror','ACP Sheet','Acrylic Sheet','Polycarbonate Sheet','Other VM'],
    'Civil Work':  ['Cement Bags','Sand (Cubic Feet)','Aggregates','Steel / TMT Bars','Blocks / Bricks','RCC Work','Waterproofing','Other Civil'],
    'HVAC':        ['Split AC (1 Ton)','Split AC (1.5 Ton)','Split AC (2 Ton)','Cassette AC','Exhaust Fan','Ventilation Grills','Ducting Material','Other HVAC'],
    'Security':    ['CCTV Cameras','DVR / NVR','Access Control System','Security Alarm','Biometric System','Fire Extinguisher','Panic Button','Other Security'],
    'Signage':     ['LED Signboard','Neon Sign','Acrylic Letter Sign','Backlit Panel','Digital Display','Flex Board','Other Signage'],
    'Furniture':   ['Checkout Counter','Display Racks','Storage Shelves','Gondola Shelving','Office Desk & Chair','Cashier Cabin','Waiting Bench','Other Furniture'],
    'Miscellaneous':['Cleaning Supplies','Safety Equipment','Power Tools','Hand Tools','Site Storage','Other Materials'],
  },
  'Labour': {
    'Carpentry Labour':  ['Carpenter (per day)','Carpenter (lump sum)','Modular Fitting Labour','Furniture Assembly'],
    'Electrical Labour': ['Electrician (per day)','Electrician (lump sum)','Panel Wiring Labour','Fixture Installation Labour'],
    'Mason':             ['Mason (per day)','Mason (lump sum)','Plastering Labour','Tiling Labour','RCC Casting Labour'],
    'Plumbing Labour':   ['Plumber (per day)','Plumber (lump sum)','Sanitary Fitting Labour'],
    'Painter':           ['Painter (per day)','Painter (lump sum)','Polish / PU Labour'],
    'Helper':            ['Helper (per day)','Unskilled Labour (lump sum)','Site Cleaning Labour'],
    'Housekeeping':      ['Housekeeping (monthly)','Post-construction Cleaning'],
  },
  'One-time Cost': {
    'Permits':          ['Trade License Fee','Fire NOC Fee','Building Permit','Signage Permission','Health / Sanitation Certificate'],
    'Equipment Rental': ['Scaffolding Rental','Concrete Mixer Rental','Drilling Machine Rental','Welding Machine Rental','Generator Rental'],
    'Logistics':        ['Material Transport','Crane / Hydra Charges','Labour Transport','Storage / Warehousing'],
    'Miscellaneous':    ['Site Supervision Charges','Architect / Design Fee','Consultant Fee','Legal / Documentation','Insurance Premium','Other One-time Cost'],
  },
};

const CAT_ICONS = {
  'Carpentry':'🪚','Electrical':'⚡','Gypsum':'🧱','Plumbing':'🔧','Flooring':'🪵',
  'Paint':'🖌️','IT Infra':'💻','VM / Glass':'🪟','Civil Work':'🏗️','HVAC':'❄️',
  'Security':'🔒','Signage':'🪧','Furniture':'🛋️','Carpentry Labour':'🪚',
  'Electrical Labour':'⚡','Mason':'🧱','Plumbing Labour':'🔧','Painter':'🖌️',
  'Helper':'👷','Housekeeping':'🧹','Permits':'📜','Equipment Rental':'🚜',
  'Logistics':'🚚','Miscellaneous':'📦',
};

/* ═══════════════════════════════
   STATE
═══════════════════════════════ */
const state = {
  user: null,
  projects: [],
  purchases: [],
  currentPage: 'home',
  purchaseFilter: 'all',
};

/* ═══════════════════════════════
   UTILITIES
═══════════════════════════════ */
function normalize(doc) {
  // Map MongoDB _id → id for consistent frontend use
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.id = String(obj._id || obj.id || '');
  return obj;
}

function fmt(n) {
  n = Number(n) || 0;
  if (n >= 100000) return '₹' + (n / 100000).toFixed(1) + 'L';
  if (n >= 1000)   return '₹' + (n / 1000).toFixed(1) + 'k';
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

function fmtDate(s) {
  if (!s) return '—';
  return new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
}

function today() { return new Date().toISOString().slice(0, 10); }

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function projectSpent(pid) {
  return state.purchases.filter(p => p.projectId === pid || String(p.projectId) === pid)
                        .reduce((s, p) => s + (p.amount || 0), 0);
}

/* Toast */
let _toastTimer;
function toast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}

/* Confirm dialog */
function confirmDlg(title, msg) {
  return new Promise(resolve => {
    const ov = document.getElementById('modalConfirm');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMsg').textContent   = msg;
    ov.classList.remove('hidden');
    const ok = document.getElementById('confirmOk');
    const cn = document.getElementById('confirmCancel');
    function cleanup(v) {
      ov.classList.add('hidden');
      ok.removeEventListener('click', onOk);
      cn.removeEventListener('click', onNo);
      resolve(v);
    }
    function onOk() { cleanup(true);  }
    function onNo() { cleanup(false); }
    ok.addEventListener('click', onOk);
    cn.addEventListener('click', onNo);
  });
}

function showErr(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('hidden', !msg);
}

/* ═══════════════════════════════
   API HELPER
═══════════════════════════════ */
async function apiFetch(url, opts = {}) {
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } catch (err) {
    toast(err.message || 'Network error — is the backend running?', 'err');
    throw err;
  }
}

/* ═══════════════════════════════
   AUTH
═══════════════════════════════ */
const Auth = {
  showTab(tab) {
    const si = tab === 'signin';
    document.getElementById('tabSignin').classList.toggle('active', si);
    document.getElementById('tabSignup').classList.toggle('active', !si);
    document.getElementById('formSignin').classList.toggle('hidden', !si);
    document.getElementById('formSignup').classList.toggle('hidden', si);
    showErr('siError', ''); showErr('suError', '');
  },
  init() {
    document.getElementById('formSignin').addEventListener('submit', async e => {
      e.preventDefault();
      const email = document.getElementById('siEmail').value.trim();
      const pass  = document.getElementById('siPassword').value;
      showErr('siError', '');
      if (!email || !pass) { showErr('siError', 'Fill in all fields.'); return; }
      const btn = document.getElementById('siBtn');
      btn.textContent = 'Signing in…'; btn.disabled = true;
      setTimeout(() => {
        const users = JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
        const user  = users.find(u => u.email === email);
        if (!user) {
          state.user = { name: email.split('@')[0], email };
        } else if (user.password !== pass) {
          showErr('siError', 'Incorrect password.'); btn.textContent = 'Sign In'; btn.disabled = false; return;
        } else {
          state.user = { name: user.name, email: user.email };
        }
        localStorage.setItem(SESSION_KEY, JSON.stringify(state.user));
        Auth.enterApp();
        btn.textContent = 'Sign In'; btn.disabled = false;
      }, 500);
    });

    document.getElementById('formSignup').addEventListener('submit', async e => {
      e.preventDefault();
      const name  = document.getElementById('suName').value.trim();
      const email = document.getElementById('suEmail').value.trim();
      const pass  = document.getElementById('suPassword').value;
      showErr('suError', '');
      if (!name || !email || !pass) { showErr('suError', 'Fill in all fields.'); return; }
      if (pass.length < 6)          { showErr('suError', 'Password min 6 chars.'); return; }
      const btn = document.getElementById('suBtn');
      btn.textContent = 'Creating…'; btn.disabled = true;
      setTimeout(() => {
        const users = JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
        if (users.find(u => u.email === email)) {
          showErr('suError', 'Email already registered.'); btn.textContent = 'Create Account'; btn.disabled = false; return;
        }
        users.push({ name, email, password: pass });
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
        state.user = { name, email };
        localStorage.setItem(SESSION_KEY, JSON.stringify(state.user));
        Auth.enterApp();
        btn.textContent = 'Create Account'; btn.disabled = false;
      }, 600);
    });
  },
  enterApp() {
    document.getElementById('authScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    document.getElementById('userGreeting').textContent = 'Hi, ' + (state.user.name.split(' ')[0] || 'there');
    Nav.go('home');
    initApp();  // fetch data from API
  },
  logout() {
    confirmDlg('Log Out', 'Are you sure you want to log out?').then(ok => {
      if (!ok) return;
      state.user = null; state.projects = []; state.purchases = [];
      localStorage.removeItem(SESSION_KEY);
      document.getElementById('appShell').classList.add('hidden');
      document.getElementById('authScreen').classList.remove('hidden');
      document.getElementById('formSignin').reset();
      document.getElementById('formSignup').reset();
      Auth.showTab('signin');
    });
  },
};

/* ═══════════════════════════════
   DATA INIT (from API)
═══════════════════════════════ */
async function initApp() {
  try {
    const [projects, purchases] = await Promise.all([
      apiFetch(`${API}/projects`),
      apiFetch(`${API}/purchases`),
    ]);
    state.projects  = projects.map(normalize);
    state.purchases = purchases.map(normalize);
    syncDropdowns();
    Pages[state.currentPage]?.();
  } catch (_) { /* apiFetch already toasted */ }
}

/* ═══════════════════════════════
   SPA ROUTER
═══════════════════════════════ */
const pageMap = {
  home:      { section:'pageHome',      nav:'navHome',      render:() => Pages.home() },
  purchases: { section:'pagePurchases', nav:'navPurchases', render:() => Pages.purchases() },
  analytics: { section:'pageAnalytics', nav:'navAnalytics', render:() => Pages.analytics() },
  reports:   { section:'pageReports',   nav:'navReports',   render:() => Pages.reports() },
  projects:  { section:'pageProjects',  nav:'navProjects',  render:() => Pages.projects() },
};

const Nav = {
  go(page) {
    if (!pageMap[page]) return;
    state.currentPage = page;
    Object.values(pageMap).forEach(({ section }) => document.getElementById(section).classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const { section, nav, render } = pageMap[page];
    const el = document.getElementById(section);
    el.classList.remove('hidden');
    el.classList.remove('page'); void el.offsetWidth; el.classList.add('page');
    document.getElementById(nav).classList.add('active');
    document.getElementById('mainContent').scrollTo({ top: 0, behavior: 'smooth' });
    render();
  },
  init() {
    document.querySelectorAll('.nav-btn').forEach(btn =>
      btn.addEventListener('click', () => Nav.go(btn.dataset.page)));
  },
};

/* ═══════════════════════════════
   PROJECT MODAL
═══════════════════════════════ */
const ProjectModal = {
  open(id = null) {
    const isEdit = !!id;
    document.getElementById('projModalTitle').textContent = isEdit ? 'Edit Project' : 'New Project';
    document.getElementById('projSubmitBtn').textContent  = isEdit ? 'Save Changes'  : 'Create Project';
    document.getElementById('projEditId').value = id || '';
    showErr('projError', '');
    if (isEdit) {
      const p = state.projects.find(p => p.id === id);
      if (!p) return;
      document.getElementById('projName').value     = p.name;
      document.getElementById('projLocation').value = p.location;
      document.getElementById('projBudget').value   = p.budget;
      document.getElementById('projStart').value    = p.startDate || '';
      document.getElementById('projEnd').value      = p.endDate   || '';
      document.getElementById('projStatus').value   = p.status;
    } else {
      document.getElementById('formProject').reset();
      document.getElementById('projStart').value = today();
    }
    document.getElementById('modalProject').classList.remove('hidden');
  },
  close() { document.getElementById('modalProject').classList.add('hidden'); },
  async submit(e) {
    e.preventDefault();
    const name      = document.getElementById('projName').value.trim();
    const location  = document.getElementById('projLocation').value.trim();
    const budget    = parseFloat(document.getElementById('projBudget').value);
    const startDate = document.getElementById('projStart').value;
    const endDate   = document.getElementById('projEnd').value;
    const status    = document.getElementById('projStatus').value;
    const editId    = document.getElementById('projEditId').value;
    showErr('projError', '');
    if (!name)          { showErr('projError', 'Project name is required.'); return; }
    if (!location)      { showErr('projError', 'Location is required.'); return; }
    if (!budget || budget <= 0) { showErr('projError', 'Enter a valid budget.'); return; }

    const btn = document.getElementById('projSubmitBtn');
    btn.disabled = true; btn.textContent = editId ? 'Saving…' : 'Creating…';

    try {
      const body = { name, location, budget, startDate, endDate, status };
      if (editId) {
        const updated = await apiFetch(`${API}/projects/${editId}`, { method:'PUT', body: JSON.stringify(body) });
        const idx = state.projects.findIndex(p => p.id === editId);
        if (idx !== -1) state.projects[idx] = normalize(updated);
        toast(`"${name}" updated.`);
      } else {
        const created = await apiFetch(`${API}/projects`, { method:'POST', body: JSON.stringify(body) });
        state.projects.unshift(normalize(created));
        toast(`Project "${name}" created!`);
      }
      syncDropdowns();
      ProjectModal.close();
      Pages[state.currentPage]?.();
    } catch (_) { /* already toasted */ }

    btn.disabled = false; btn.textContent = editId ? 'Save Changes' : 'Create Project';
  },
  init() {
    document.getElementById('formProject').addEventListener('submit', ProjectModal.submit);
    document.getElementById('closeProjectModal').addEventListener('click', ProjectModal.close);
    document.getElementById('cancelProjectModal').addEventListener('click', ProjectModal.close);
    document.getElementById('modalProject').addEventListener('click', e => {
      if (e.target === document.getElementById('modalProject')) ProjectModal.close();
    });
    document.getElementById('btnNewProjectHome').addEventListener('click', () => ProjectModal.open());
    document.getElementById('btnNewProjectTab').addEventListener('click', () => ProjectModal.open());
  },
};

/* ═══════════════════════════════
   PURCHASE MODAL
═══════════════════════════════ */
let _selectedSection = 'Materials';

const PurchaseModal = {
  open(preProjectId = null) {
    if (state.projects.length === 0) { toast('Create a project first!', 'err'); return; }
    document.getElementById('formPurchase').reset();
    showErr('purchError', '');
    const pSel = document.getElementById('purchProject');
    pSel.innerHTML = state.projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    if (preProjectId) pSel.value = preProjectId;
    _selectedSection = 'Materials';
    document.querySelectorAll('#sectionChips .chip').forEach(c =>
      c.classList.toggle('active', c.dataset.sec === 'Materials'));
    PurchaseModal.buildCategoryDropdown();
    document.getElementById('purchDate').value = today();
    document.getElementById('modalPurchase').classList.remove('hidden');
  },
  close() { document.getElementById('modalPurchase').classList.add('hidden'); },
  buildCategoryDropdown() {
    const cats = Object.keys(CATALOG[_selectedSection] || {});
    document.getElementById('purchCategory').innerHTML =
      '<option value="">— Select Category —</option>' +
      cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    document.getElementById('purchItem').innerHTML = '<option value="">— Select Category First —</option>';
  },
  buildItemDropdown() {
    const cat   = document.getElementById('purchCategory').value;
    const items = (CATALOG[_selectedSection] || {})[cat] || [];
    document.getElementById('purchItem').innerHTML = items.length
      ? items.map(i => `<option value="${esc(i)}">${esc(i)}</option>`).join('')
      : '<option value="">No items</option>';
  },
  async submit(e) {
    e.preventDefault();
    const projectId = document.getElementById('purchProject').value;
    const category  = document.getElementById('purchCategory').value;
    const item      = document.getElementById('purchItem').value;
    const amount    = parseFloat(document.getElementById('purchAmount').value);
    const date      = document.getElementById('purchDate').value;
    const notes     = document.getElementById('purchNotes').value.trim();
    showErr('purchError', '');
    if (!projectId)              { showErr('purchError', 'Select a project.'); return; }
    if (!category)               { showErr('purchError', 'Select a category.'); return; }
    if (!item)                   { showErr('purchError', 'Select an item.'); return; }
    if (!amount || amount <= 0)  { showErr('purchError', 'Enter a valid amount.'); return; }
    if (!date)                   { showErr('purchError', 'Enter a date.'); return; }

    const btn = document.getElementById('purchSubmitBtn');
    btn.disabled = true; btn.textContent = 'Adding…';

    try {
      const body = { projectId, section: _selectedSection, category, item, amount, date, notes };
      const created = await apiFetch(`${API}/purchases`, { method:'POST', body: JSON.stringify(body) });
      state.purchases.unshift(normalize(created));
      PurchaseModal.close();
      toast(`${fmt(amount)} added!`);
      Pages[state.currentPage]?.();
    } catch (_) { /* already toasted */ }

    btn.disabled = false; btn.textContent = 'Add Purchase';
  },
  init() {
    document.getElementById('formPurchase').addEventListener('submit', PurchaseModal.submit);
    document.getElementById('closePurchaseModal').addEventListener('click', PurchaseModal.close);
    document.getElementById('cancelPurchaseModal').addEventListener('click', PurchaseModal.close);
    document.getElementById('modalPurchase').addEventListener('click', e => {
      if (e.target === document.getElementById('modalPurchase')) PurchaseModal.close();
    });
    document.getElementById('btnNewPurchase').addEventListener('click', () => PurchaseModal.open());
    document.getElementById('sectionChips').addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (!chip || !chip.dataset.sec) return;
      _selectedSection = chip.dataset.sec;
      document.querySelectorAll('#sectionChips .chip').forEach(c => c.classList.toggle('active', c === chip));
      PurchaseModal.buildCategoryDropdown();
    });
    document.getElementById('purchCategory').addEventListener('change', PurchaseModal.buildItemDropdown);
  },
};

/* ═══════════════════════════════
   SHARED RENDER HELPERS
═══════════════════════════════ */
function syncDropdowns() {
  const opts = '<option value="all">All Projects</option>' +
    state.projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  ['purchaseProjectFilter','analyticsProjectFilter'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = opts;
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  });
}

function projectCardHTML(p, withActions = false) {
  const spent     = projectSpent(p.id);
  const remaining = p.budget - spent;
  const pct       = p.budget > 0 ? Math.min((spent / p.budget) * 100, 100).toFixed(1) : 0;
  const over      = remaining < 0;
  const actions   = withActions ? `
    <div class="proj-actions">
      <button class="btn btn-xs btn-ghost" onclick="PurchaseModal.open('${esc(p.id)}')">+ Add Purchase</button>
      <button class="btn btn-xs btn-ghost" onclick="ProjectModal.open('${esc(p.id)}')">✏ Edit</button>
      <button class="btn btn-xs btn-danger" onclick="Pages.deleteProject('${esc(p.id)}')">🗑 Delete</button>
    </div>` : '';
  return `
<div class="proj-card" onclick="if(!event.target.closest('button'))Nav.go('purchases'),syncDropdowns(),setTimeout(()=>{document.getElementById('purchaseProjectFilter').value='${esc(p.id)}';Pages.purchases()},10)">
  <div class="proj-card-top">
    <div>
      <div class="proj-name">${esc(p.name)}</div>
      <div class="proj-location">📍 ${esc(p.location)}</div>
      ${p.startDate ? `<div class="proj-dates">📅 ${fmtDate(p.startDate)}${p.endDate ? ' → ' + fmtDate(p.endDate) : ''}</div>` : ''}
    </div>
    <span class="badge badge-${p.status.replace(/ /g,'\\ ')}">${esc(p.status)}</span>
  </div>
  <div class="prog-wrap">
    <div class="prog-label"><span>Budget Used</span><span>${pct}%</span></div>
    <div class="prog-track"><div class="prog-fill${over?' over':''}" style="width:${pct}%"></div></div>
  </div>
  <div class="proj-stats">
    <div><div class="proj-stat-lbl">Budget</div><div class="proj-stat-val">${fmt(p.budget)}</div></div>
    <div><div class="proj-stat-lbl">Spent</div><div class="proj-stat-val orange">${fmt(spent)}</div></div>
    <div><div class="proj-stat-lbl">Remaining</div><div class="proj-stat-val ${over?'danger-text':'green'}">${fmt(remaining)}</div></div>
  </div>
  ${actions}
</div>`;
}

/* ═══════════════════════════════
   PAGE RENDERERS
═══════════════════════════════ */
const Pages = {
  home() {
    const tb = state.projects.reduce((s,p) => s + p.budget, 0);
    const ts = state.purchases.reduce((s,p) => s + p.amount, 0);
    document.getElementById('gTotal').textContent     = state.projects.length;
    document.getElementById('gBudget').textContent    = fmt(tb);
    document.getElementById('gSpent').textContent     = fmt(ts);
    document.getElementById('gRemaining').textContent = fmt(tb - ts);
    const listEl  = document.getElementById('homeProjectList');
    const emptyEl = document.getElementById('homeEmpty');
    if (state.projects.length === 0) {
      listEl.innerHTML = ''; emptyEl.classList.remove('hidden');
    } else {
      emptyEl.classList.add('hidden');
      listEl.innerHTML = '<div class="project-list">' + state.projects.map(p => projectCardHTML(p)).join('') + '</div>';
    }
  },

  purchases() {
    syncDropdowns();
    const pf = document.getElementById('purchaseProjectFilter').value;
    let items = state.purchases.slice().sort((a,b) => new Date(b.date) - new Date(a.date));
    if (pf !== 'all') items = items.filter(p => String(p.projectId) === pf || p.projectId === pf);
    if (state.purchaseFilter !== 'all') items = items.filter(p => p.section === state.purchaseFilter);
    const pm = {};
    state.projects.forEach(p => { pm[p.id] = p.name; });
    const listEl = document.getElementById('purchaseList');
    if (!items.length) {
      listEl.innerHTML = '<div class="no-items">No purchases found.<br>Tap "+ Add" to record an expense.</div>'; return;
    }
    listEl.innerHTML = '<div class="purch-list">' + items.map(p => `
      <div class="purch-item">
        <div class="purch-ico">${CAT_ICONS[p.category]||'📦'}</div>
        <div class="purch-info">
          <div class="purch-name">${esc(p.item)}</div>
          <div class="purch-meta">${esc(p.category)} · ${esc(p.section)}${pm[p.projectId]?' · '+esc(pm[p.projectId]):''}${p.notes?' · '+esc(p.notes):''}</div>
        </div>
        <div class="purch-right">
          <div class="purch-amount">${fmt(p.amount)}</div>
          <div class="purch-date">${fmtDate(p.date)}</div>
          <button class="purch-del" onclick="Pages.deletePurchase('${esc(p.id)}')" title="Delete">🗑</button>
        </div>
      </div>`).join('') + '</div>';
  },

  analytics() {
    syncDropdowns();
    const pf   = document.getElementById('analyticsProjectFilter').value;
    const allP = pf === 'all' ? state.purchases : state.purchases.filter(p => String(p.projectId) === pf || p.projectId === pf);
    const total = allP.reduce((s,p) => s + p.amount, 0);
    const count = allP.length;
    let avgDay = 0;
    if (count > 0) {
      const dates = allP.map(p => new Date(p.date).getTime()).filter(Boolean);
      if (dates.length > 1) {
        const span = Math.max(1, Math.round((Math.max(...dates) - Math.min(...dates)) / 86400000) + 1);
        avgDay = total / span;
      } else avgDay = total;
    }
    document.getElementById('analyticsSummary').innerHTML = `
      <div class="stat-card"><div class="stat-lbl">Entries</div><div class="stat-val">${count}</div></div>
      <div class="stat-card"><div class="stat-lbl">Avg / Day</div><div class="stat-val">${fmt(avgDay)}</div></div>
      <div class="stat-card"><div class="stat-lbl">Total Spend</div><div class="stat-val orange">${fmt(total)}</div></div>`;

    /* Category bars */
    const catT = {};
    allP.forEach(p => { catT[p.category] = (catT[p.category]||0) + p.amount; });
    const sCats = Object.entries(catT).sort((a,b) => b[1]-a[1]);
    const maxC  = sCats[0]?.[1] || 1;
    document.getElementById('catBars').innerHTML = sCats.length
      ? sCats.map(([cat,amt]) => `
          <div class="bar-item">
            <div class="bar-row"><span class="bar-lbl">${CAT_ICONS[cat]||'📦'} ${esc(cat)}</span><span class="bar-amt">${fmt(amt)}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${((amt/maxC)*100).toFixed(1)}%"></div></div>
            <div class="bar-pct">${((amt/(total||1))*100).toFixed(1)}% of total</div>
          </div>`).join('')
      : '<div class="no-items">No data yet.</div>';

    /* Section bars */
    const secColors = { 'Materials':'linear-gradient(90deg,#3b82f6,#60a5fa)', 'Labour':'linear-gradient(90deg,#8b5cf6,#a78bfa)', 'One-time Cost':'linear-gradient(90deg,#10b981,#34d399)' };
    const secT = {};
    allP.forEach(p => { secT[p.section] = (secT[p.section]||0) + p.amount; });
    const sSecs = Object.entries(secT).sort((a,b) => b[1]-a[1]);
    const maxS  = sSecs[0]?.[1] || 1;
    document.getElementById('secBars').innerHTML = sSecs.length
      ? sSecs.map(([sec,amt]) => `
          <div class="bar-item">
            <div class="bar-row"><span class="bar-lbl">${esc(sec)}</span><span class="bar-amt">${fmt(amt)}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${((amt/maxS)*100).toFixed(1)}%;background:${secColors[sec]||'linear-gradient(90deg,#ff7c3b,#ffb380)'}"></div></div>
            <div class="bar-pct">${((amt/(total||1))*100).toFixed(1)}% of total</div>
          </div>`).join('')
      : '<div class="no-items">No data yet.</div>';

    /* Top 5 */
    const top5 = allP.slice().sort((a,b) => b.amount-a.amount).slice(0,5);
    document.getElementById('topPurchases').innerHTML = top5.length
      ? top5.map((p,i) => `
          <div class="hv-item">
            <div class="hv-rank${i===0?' top':''}">${i+1}</div>
            <div class="hv-info"><div class="hv-name">${esc(p.item)}</div><div class="hv-cat">${esc(p.category)} · ${fmtDate(p.date)}</div></div>
            <div class="hv-amt">${fmt(p.amount)}</div>
          </div>`).join('')
      : '<div class="no-items">No purchases recorded yet.</div>';
  },

  reports() {
    const listEl = document.getElementById('reportList');
    if (!state.projects.length) { listEl.innerHTML = '<div class="no-items">No projects to report on.</div>'; return; }
    listEl.innerHTML = '<div class="report-list">' + state.projects.map(proj => {
      const purcs     = state.purchases.filter(p => String(p.projectId)===proj.id || p.projectId===proj.id);
      const spent     = purcs.reduce((s,p) => s+p.amount, 0);
      const remaining = proj.budget - spent;
      const pct       = proj.budget > 0 ? Math.min((spent/proj.budget)*100,100).toFixed(1) : 0;
      return `
<div class="report-card" id="report-content-${esc(proj.id)}">
  <div class="report-head">
    <div><div class="report-name">${esc(proj.name)}</div><div class="report-sub">📍 ${esc(proj.location)} · ${esc(proj.status)}</div></div>
    <span class="badge badge-${proj.status.replace(/ /g,'\\ ')}">${esc(proj.status)}</span>
  </div>
  <div class="report-stats">
    <div><div class="rs-lbl">Budget</div><div class="rs-val">${fmt(proj.budget)}</div></div>
    <div><div class="rs-lbl">Spent</div><div class="rs-val orange">${fmt(spent)}</div></div>
    <div><div class="rs-lbl">Remaining</div><div class="rs-val ${remaining<0?'danger-text':'green'}">${fmt(remaining)}</div></div>
    <div><div class="rs-lbl">Used</div><div class="rs-val">${pct}%</div></div>
    <div><div class="rs-lbl">Entries</div><div class="rs-val">${purcs.length}</div></div>
    <div><div class="rs-lbl">Start</div><div class="rs-val" style="font-size:12px">${fmtDate(proj.startDate)}</div></div>
  </div>
  <div class="prog-wrap" style="margin-bottom:14px">
    <div class="prog-track"><div class="prog-fill${parseFloat(pct)>=90?' over':''}" style="width:${pct}%"></div></div>
  </div>
  <div class="report-actions">
    <button class="btn btn-xs btn-ghost" onclick="ProjectModal.open('${esc(proj.id)}')">✏ Edit</button>
    <button class="btn btn-xs btn-danger" onclick="Pages.deleteProject('${esc(proj.id)}')">🗑 Delete</button>
    <button class="btn btn-xs btn-green" id="pdf-btn-${esc(proj.id)}" onclick="generatePDF('${esc(proj.id)}')">📄 PDF</button>
    <button class="btn btn-xs btn-green" onclick="downloadCSV('${esc(proj.id)}')">⬇ CSV</button>
  </div>
</div>`;
    }).join('') + '</div>';
  },

  projects() {
    const listEl = document.getElementById('projectsTabList');
    if (!state.projects.length) { listEl.innerHTML = '<div class="no-items">No projects yet. Tap "+ New" to create one.</div>'; return; }
    listEl.innerHTML = '<div class="project-list">' + state.projects.map(p => projectCardHTML(p, true)).join('') + '</div>';
  },

  async deleteProject(id) {
    const proj = state.projects.find(p => p.id === id);
    if (!proj) return;
    const ok = await confirmDlg('Delete Project', `Delete "${proj.name}" and ALL its purchases? This cannot be undone.`);
    if (!ok) return;
    try {
      await apiFetch(`${API}/projects/${id}`, { method:'DELETE' });
      state.projects  = state.projects.filter(p => p.id !== id);
      state.purchases = state.purchases.filter(p => String(p.projectId) !== id && p.projectId !== id);
      syncDropdowns();
      toast('Project deleted.', 'err');
      Pages[state.currentPage]?.();
    } catch (_) { /* already toasted */ }
  },

  async deletePurchase(id) {
    const ok = await confirmDlg('Delete Purchase', 'Remove this purchase entry?');
    if (!ok) return;
    try {
      await apiFetch(`${API}/purchases/${id}`, { method:'DELETE' });
      state.purchases = state.purchases.filter(p => p.id !== id);
      toast('Purchase deleted.', 'err');
      Pages.purchases();
    } catch (_) { /* already toasted */ }
  },
};

/* ═══════════════════════════════
   SAMPLE DATA (API)
═══════════════════════════════ */
async function loadSampleData() {
  const btn = document.getElementById('btnLoadSample');
  if (btn) { btn.textContent = 'Loading…'; btn.disabled = true; }
  try {
    await apiFetch(`${API}/sample-data`, { method:'POST' });
    await initApp();
    toast('Sample data loaded!');
  } catch (_) { /* already toasted */ }
  if (btn) { btn.textContent = 'Load Sample Data'; btn.disabled = false; }
}

/* ═══════════════════════════════
   PURCHASE FILTER CHIPS
═══════════════════════════════ */
function initPurchaseChips() {
  document.getElementById('purchaseChips').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('#purchaseChips .chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    state.purchaseFilter = chip.dataset.val;
    Pages.purchases();
  });
  document.getElementById('purchaseProjectFilter').addEventListener('change', () => Pages.purchases());
  document.getElementById('analyticsProjectFilter').addEventListener('change', () => Pages.analytics());
}

/* ═══════════════════════════════
   CSV EXPORT
═══════════════════════════════ */
async function downloadCSV(projectId) {
  console.log("Starting CSV Generation for project:", projectId);
  
  // Check if data exists before generating CSV
  if (!state.projects || !state.purchases) {
    console.error("State data missing!");
    toast('Data not ready.', 'err'); 
    return;
  }
  
  const proj = state.projects.find(p => p.id === projectId);
  if (!proj) { 
    console.error("Project not found!");
    toast('Project not found.', 'err'); 
    return; 
  }
  
  const purcs = state.purchases
    .filter(p => String(p.projectId) === String(projectId))
    .slice().sort((a,b) => new Date(a.date) - new Date(b.date));
    
  if (!purcs || purcs.length === 0) {
    console.warn("No data exists for CSV!");
    toast("No entries to download.", "err");
    return;
  }
    
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  
  const rows = [
    ['Date', 'Section', 'Category', 'Item', 'Amount'].map(cell),
    ...purcs.map(p => [
      p.date || '',
      p.section || '',
      p.category || '',
      p.item || '',
      p.amount != null ? String(p.amount) : '0'
    ].map(cell))
  ];
  
  const csvStr = rows.map(r => r.join(',')).join('\r\n');
  const blob = new Blob(["\uFEFF" + csvStr], { type: "text/csv;charset=utf-8;" });
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = `${proj.name.replace(/\s+/g, '_')}_Report.csv`;
  document.body.appendChild(a);
  a.click();
  
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    console.log("CSV Downloaded successfully");
    toast('CSV downloaded!');
  }, 500);
}

/* ═══════════════════════════════
   PDF EXPORT (html2canvas + jsPDF)
═══════════════════════════════ */
function buildReportHTML(proj, purcs, spent, remaining, pct) {
  const orange='#e8692a', green='#1a7f37', red='#cf222e', grey='#57606a', border='#d0d7de';
  const catMap={}, secMap={};
  purcs.forEach(p => { catMap[p.category]=(catMap[p.category]||0)+p.amount; secMap[p.section]=(secMap[p.section]||0)+p.amount; });
  const sCats = Object.entries(catMap).sort((a,b)=>b[1]-a[1]);
  const catRows = sCats.map(([cat,amt]) => {
    const w = spent>0?Math.min((amt/spent)*100,100).toFixed(1):0;
    return `<tr><td style="padding:7px 12px;font-size:13px">${cat}</td><td style="padding:7px 12px"><div style="background:#eaeef2;border-radius:4px;height:10px;overflow:hidden"><div style="height:100%;width:${w}%;background:${orange};border-radius:4px"></div></div></td><td style="padding:7px 12px;font-weight:700;color:${orange};text-align:right">₹${Number(amt).toLocaleString('en-IN')}</td><td style="padding:7px 12px;font-size:12px;color:${grey};text-align:right">${((amt/(spent||1))*100).toFixed(1)}%</td></tr>`;
  }).join('');
  const entryRows = purcs.slice().sort((a,b)=>new Date(b.date)-new Date(a.date)).map((p,i)=>
    `<tr style="background:${i%2===0?'#fff':'#f6f8fa'}"><td style="padding:7px 12px;font-size:12px;color:${grey}">${fmtDate(p.date)}</td><td style="padding:7px 12px;font-size:12px">${p.section}</td><td style="padding:7px 12px;font-size:12px">${p.category}</td><td style="padding:7px 12px;font-size:12px;font-weight:500">${p.item}</td><td style="padding:7px 12px;font-size:12px;font-weight:700;color:${orange};text-align:right">₹${Number(p.amount).toLocaleString('en-IN')}</td></tr>`
  ).join('');
  const secColors={'Materials':'#0969da','Labour':'#8250df','One-time Cost':'#1a7f37'};
  const secBadges=Object.entries(secMap).map(([sec,amt])=>{const c=secColors[sec]||orange; return `<span style="display:inline-block;padding:4px 14px;border-radius:20px;font-size:12px;font-weight:600;background:${c}18;color:${c};border:1px solid ${c}44;margin-right:8px;margin-bottom:6px">${sec} — ₹${Number(amt).toLocaleString('en-IN')}</span>`;}).join('');
  const now=new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
  return `<div style="width:754px;background:#fff;font-family:'Inter',Arial,sans-serif;padding:40px;color:#24292f">
  <div style="display:flex;justify-content:space-between;padding-bottom:20px;border-bottom:2px solid ${orange};margin-bottom:28px"><div><div style="font-size:22px;font-weight:800;letter-spacing:2px;color:${orange}">🏪 BUILDMYSTORE</div><div style="font-size:12px;color:${grey};margin-top:3px">Store Build Cost Tracker</div></div><div style="text-align:right"><div style="font-size:11px;color:${grey}">Generated on</div><div style="font-size:13px;font-weight:600">${now}</div></div></div>
  <div style="margin-bottom:24px"><h1 style="font-size:20px;font-weight:700;margin:0 0 6px">${proj.name}</h1><div style="font-size:13px;color:${grey}">📍 ${proj.location}</div><div style="font-size:13px;color:${grey};margin-top:3px">Status: <strong style="color:#24292f">${proj.status}</strong>${proj.startDate?` &nbsp;|&nbsp; ${fmtDate(proj.startDate)} → ${proj.endDate?fmtDate(proj.endDate):'Ongoing'}`:''}</div></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:28px">${[['Total Budget','₹'+Number(proj.budget).toLocaleString('en-IN'),'#24292f'],['Total Spent','₹'+Number(spent).toLocaleString('en-IN'),orange],['Remaining','₹'+Number(Math.abs(remaining)).toLocaleString('en-IN')+(remaining<0?' over':''),remaining<0?red:green],['Budget Used',pct+'%',orange]].map(([l,v,c])=>`<div style="border:1px solid ${border};border-radius:8px;padding:14px 16px"><div style="font-size:10px;font-weight:700;color:${grey};text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">${l}</div><div style="font-size:18px;font-weight:700;color:${c}">${v}</div></div>`).join('')}</div>
  <div style="margin-bottom:28px"><div style="display:flex;justify-content:space-between;font-size:12px;color:${grey};margin-bottom:5px"><span>Budget Progress</span><span>${pct}%</span></div><div style="height:10px;background:#eaeef2;border-radius:6px;overflow:hidden"><div style="height:100%;width:${Math.min(parseFloat(pct),100)}%;background:${parseFloat(pct)>=90?red:orange};border-radius:6px"></div></div></div>
  ${secBadges?`<div style="margin-bottom:28px"><h3 style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:${grey};margin:0 0 12px">Section Summary</h3><div>${secBadges}</div></div>`:''}
  ${sCats.length?`<div style="margin-bottom:28px"><h3 style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:${grey};margin:0 0 12px">Category Breakdown</h3><table style="width:100%;border-collapse:collapse;border:1px solid ${border}"><thead><tr style="background:#f6f8fa"><th style="padding:9px 12px;font-size:11px;text-align:left;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Category</th><th style="padding:9px 12px;font-size:11px;color:${grey};font-weight:600;border-bottom:1px solid ${border};width:38%">Distribution</th><th style="padding:9px 12px;font-size:11px;text-align:right;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Amount</th><th style="padding:9px 12px;font-size:11px;text-align:right;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Share</th></tr></thead><tbody>${catRows}</tbody></table></div>`:''}
  ${purcs.length?`<div style="margin-bottom:20px"><h3 style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:${grey};margin:0 0 12px">Purchase Entries (${purcs.length})</h3><table style="width:100%;border-collapse:collapse;border:1px solid ${border}"><thead><tr style="background:#f6f8fa"><th style="padding:8px 12px;font-size:11px;text-align:left;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Date</th><th style="padding:8px 12px;font-size:11px;text-align:left;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Section</th><th style="padding:8px 12px;font-size:11px;text-align:left;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Category</th><th style="padding:8px 12px;font-size:11px;text-align:left;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Item</th><th style="padding:8px 12px;font-size:11px;text-align:right;color:${grey};font-weight:600;border-bottom:1px solid ${border}">Amount</th></tr></thead><tbody>${entryRows}</tbody></table></div>`:'<p style="color:'+grey+';font-size:13px">No purchases recorded.</p>'}
  <div style="border-top:1px solid ${border};padding-top:14px;display:flex;justify-content:space-between;font-size:11px;color:${grey}"><span>BuildMyStore Cost Tracker</span><span>Total: <strong style="color:${orange}">₹${Number(spent).toLocaleString('en-IN')}</strong> of ₹${Number(proj.budget).toLocaleString('en-IN')} budget</span></div>
</div>`;
}

async function generatePDF(projectId) {
  console.log("Starting Print/PDF generation...");
  const proj = state.projects.find(p => p.id === projectId);
  if (!proj) { 
    console.error("Project not found");
    toast('Project not found.', 'err'); 
    return; 
  }
  
  const btn = document.getElementById(`pdf-btn-${projectId}`);
  if (btn) { btn.textContent = '⏳ Preparing…'; btn.disabled = true; }
  
  try {
    const purcs = state.purchases.filter(p => String(p.projectId) === String(projectId));
    const spent = purcs.reduce((s,p) => s + p.amount, 0);
    const remaining = proj.budget - spent;
    const pct = proj.budget > 0 ? Math.min((spent / proj.budget) * 100, 100).toFixed(1) : 0;
    
    // Get HTML string
    const reportHTML = buildReportHTML(proj, purcs, spent, remaining, pct);
    
    // Check if report element exists before PDF
    let reportEl = document.getElementById('report-content');
    if (!reportEl) {
      console.error("report-content element not found!");
      toast('Report element not found.', 'err');
      if (btn) { btn.textContent = '📄 PDF'; btn.disabled = false; }
      return;
    }
    
    // Load content
    reportEl.innerHTML = reportHTML;
    
    // Ensure the target element exists before capturing:
    // Wait for DOM
    await new Promise(r => setTimeout(r, 500)); // allow browser to render
    
    const canvas = await html2canvas(reportEl, {
      scale: 2,
      useCORS: true,
      logging: false
    });
    
    const imgData = canvas.toDataURL("image/png");
    
    // Generate PDF properly
    const doc = new window.jspdf.jsPDF('p', 'mm', 'a4');
    const pdfWidth = doc.internal.pageSize.getWidth();
    // width is a4 width (210mm), height needs scaling
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    
    doc.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    doc.save(`${proj.name.replace(/\s+/g, '_')}_Report.pdf`);
    
    console.log("PDF downloaded successfully!");
    toast('PDF downloaded!');
    
    // cleanup
    reportEl.innerHTML = '';
  } catch(err) {
    console.error("Print Error: ", err);
    toast('PDF generation failed. See console.', 'err');
  } finally {
    if (btn) { btn.textContent = '📄 PDF'; btn.disabled = false; }
  }
}

/* ═══════════════════════════════
   KEYBOARD
═══════════════════════════════ */
function initKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('modalProject').classList.contains('hidden'))  ProjectModal.close();
    if (!document.getElementById('modalPurchase').classList.contains('hidden')) PurchaseModal.close();
  });
}

/* ═══════════════════════════════
   BOOTSTRAP
═══════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  Auth.init();
  Nav.init();
  ProjectModal.init();
  PurchaseModal.init();
  initPurchaseChips();
  initKeyboard();

  /* Expose globals for inline onclick handlers */
  window.App           = { auth: Auth };
  window.Nav           = Nav;
  window.Pages         = Pages;
  window.ProjectModal  = ProjectModal;
  window.PurchaseModal = PurchaseModal;
  window.syncDropdowns = syncDropdowns;
  window.generatePDF   = generatePDF;
  window.downloadCSV   = downloadCSV;

  document.getElementById('logoutBtn').addEventListener('click', Auth.logout);
  document.getElementById('btnLoadSample').addEventListener('click', loadSampleData);

  /* Resume session */
  const savedUser = localStorage.getItem(SESSION_KEY);
  if (savedUser) {
    try {
      state.user = JSON.parse(savedUser);
      document.getElementById('userGreeting').textContent = 'Hi, ' + (state.user.name.split(' ')[0] || 'there');
      document.getElementById('authScreen').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      Nav.go('home');
      initApp();
    } catch (_) { localStorage.removeItem(SESSION_KEY); }
  }
});
