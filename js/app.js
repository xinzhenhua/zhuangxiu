'use strict';
var $ = function (id) { return document.getElementById(id); };
var NAV = [
  ['home', '总览', 'grid'],
  ['projects', '项目', 'folder'],
  ['tx', '收支', 'list'],
  ['recv', '应收', 'clock'],
  ['charts', '图表', 'chart']
];
var PATH = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  list: '<path d="M8 7h12M8 12h12M8 17h12"/><path d="M4 7h.01M4 12h.01M4 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  chart: '<path d="M4 19V5M4 19h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.5-1.5A3.5 3.5 0 0 0 7 18z"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-3.5-3.5"/>'
};
var CHART_META = [
  ['profit', '项目利润'],
  ['margin', '利润率'],
  ['aging', '应收账龄'],
  ['cash', '现金流量'],
  ['progress', '预算进度'],
  ['cost', '成本类型']
];
var TIME_LABELS = { all: '全部时间', today: '今日', yesterday: '昨日', week: '近7天', month: '近30天', quarter: '近90天' };
var STATUS = {
  paid: { cls: 'b-paid', text: '结清' },
  partial: { cls: 'b-partial', text: '未结清' },
  overdue: { cls: 'b-overdue', text: '逾期' },
  upcoming: { cls: 'b-upcoming', text: '即将到期' },
  normal: { cls: 'b-normal', text: '正常' }
};
var DEFAULTS = { owner: 'xinzhenhua', repo: 'zhuangxiu-data', branch: 'main', path: 'ledger.json', token: '' };
var C = { accent: '#82448e', danger: '#c44b5c', warn: '#9a6408', info: '#543164', gray: '#c4bad4' };
var charts = {};
var UI = {
  view: 'home', sheet: null, batch: false, selected: new Set(), milestones: [],
  chart: 'profit', txKind: 'all', recvKind: 'all', query: '', homeKw: '', items: [], site: 'build', pendingImport: null
};

function icon(name) {
  return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATH[name] || '') + '</svg>';
}
var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' })[c]; }); };
var pad = function (n) { return String(n).padStart(2, '0'); };
var fmtDate = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
var today = function () { return fmtDate(new Date()); };
var nowIso = function () { return new Date().toISOString(); };
var addDays = function (s, n) { var p = s.split('-').map(Number); return fmtDate(new Date(p[0], p[1] - 1, p[2] + n)); };
var dayDiff = function (a, b) {
  var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pa[0], pa[1] - 1, pa[2]) - Date.UTC(pb[0], pb[1] - 1, pb[2])) / 864e5);
};
var money = function (v) { return (v < 0 ? '-' : '') + '¥' + Math.abs(Number(v) || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
var shortN = function (v) { return Math.abs(v) >= 10000 ? (v / 10000).toFixed(Math.abs(v) % 10000 === 0 ? 0 : 1) + '万' : String(Math.round(v)); };
var cut = function (s, n) { return s && s.length > n ? s.slice(0, n - 1) + '…' : (s || ''); };
var sum = function (arr, f) { return arr.reduce(function (s, x) { return s + f(x); }, 0); };
var wide = function () { return matchMedia('(min-width: 960px)').matches; };
var toastTimer;
function toast(msg) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2400);
}
function relTime(iso) {
  if (!iso) return '';
  var diff = Date.now() - new Date(iso).getTime();
  if (isNaN(diff)) return '';
  if (diff < 15000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  return iso.slice(5, 16).replace('T', ' ');
}
function loadArr(key, fallback) {
  try { var v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : fallback; }
  catch (e) { return fallback; }
}
function utf8ToB64(str) {
  var bytes = new TextEncoder().encode(str), bin = '';
  for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64ToUtf8(b64) {
  var bin = atob(String(b64 || '').replace(/\s/g, ''));
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function deviceId() {
  var id = localStorage.getItem('zx-device');
  if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('zx-device', id); }
  return id;
}
function cfg() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('zx-sync') || 'null') || {}); }
  catch (e) { return Object.assign({}, DEFAULTS); }
}
function saveCfg(partial) {
  var next = Object.assign({}, cfg(), partial || {});
  localStorage.setItem('zx-sync', JSON.stringify(next));
  return next;
}
function fingerprint(doc) {
  var n = ZXMerge.normalizeDoc(doc);
  var rows = function (list) { return list.map(function (x) { return JSON.stringify(x); }).sort(); };
  var tombs = function (obj) { return Object.keys(obj).sort().map(function (k) { return k + '@' + obj[k]; }); };
  return JSON.stringify([rows(n.projects), rows(n.transactions), n.expenseTypes, n.expenseTypesUpdatedAt, tombs(n.tombstones.projects), tombs(n.tombstones.transactions)]);
}
function sameDoc(a, b) { return fingerprint(a) === fingerprint(b); }
function isEmptyDoc(doc) {
  var n = ZXMerge.normalizeDoc(doc);
  return !n.projects.length && !n.transactions.length && !Object.keys(n.tombstones.projects).length && !Object.keys(n.tombstones.transactions).length;
}
function syncErrorText(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return '网络不可用，改动先留在本机';
  var s = err && err.status, m = (err && err.message) || '';
  if (s === 401) return '令牌无效或已过期';
  if (s === 403) return '令牌没有这个仓库的读写权限';
  if (s === 404) return '找不到仓库，确认它是私有仓库且令牌能访问';
  return m || '同步失败';
}

var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function uniqueCode(prefix, used) {
  var c;
  do { c = prefix + '-' + Array.from({ length: 4 }, function () { return CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; }).join(''); }
  while (used.has(c));
  return c;
}

var Store = {
  projects: loadArr('projects', []),
  transactions: loadArr('transactions', []),
  expenseTypes: (function () { var v = loadArr('expenseTypes', []); return v.length ? v : ['材料费', '人工费', '其他费用']; })(),
  expenseTypesUpdatedAt: localStorage.getItem('zx-etype-at') || '',
  tombs: { projects: {}, transactions: {} },
  loadTombs: function () {
    try {
      var v = JSON.parse(localStorage.getItem('zx-tombs') || '{}') || {};
      this.tombs = { projects: v.projects || {}, transactions: v.transactions || {} };
    } catch (e) { this.tombs = { projects: {}, transactions: {} }; }
  },
  save: function (push) {
    localStorage.setItem('projects', JSON.stringify(this.projects));
    localStorage.setItem('transactions', JSON.stringify(this.transactions));
    localStorage.setItem('expenseTypes', JSON.stringify(this.expenseTypes));
    localStorage.setItem('zx-tombs', JSON.stringify(this.tombs));
    localStorage.setItem('zx-etype-at', this.expenseTypesUpdatedAt || '');
    if (push !== false) Sync.schedule();
  }
};
Store.loadTombs();

function snapshot() {
  return {
    projects: Store.projects,
    transactions: Store.transactions,
    expenseTypes: Store.expenseTypes,
    expenseTypesUpdatedAt: Store.expenseTypesUpdatedAt || '',
    tombstones: Store.tombs
  };
}
function applySnapshot(doc, push) {
  var n = ZXMerge.normalizeDoc(doc);
  Store.projects = n.projects;
  Store.transactions = n.transactions;
  Store.expenseTypes = n.expenseTypes;
  Store.expenseTypesUpdatedAt = n.expenseTypesUpdatedAt;
  Store.tombs = { projects: n.tombstones.projects, transactions: n.tombstones.transactions };
  Store.save(false);
  Filter.prune();
  Filter.save();
  if (push) Sync.schedule();
  render();
}

var Data = {
  project: function (code) { return Store.projects.find(function (p) { return p.code === code; }); },
  upsertProject: function (code, name, budget, milestones) {
    var existing = code && this.project(code);
    var stamp = nowIso();
    if (existing) {
      Object.assign(existing, { name: name, budget: parseFloat(budget) || 0, milestones: milestones || [], updatedAt: stamp });
      Store.save(); return existing;
    }
    var used = new Set(Store.projects.map(function (p) { return p.code; }));
    var p = { id: Date.now(), code: uniqueCode('P', used), name: name, budget: parseFloat(budget) || 0, milestones: milestones || [], createdAt: stamp, updatedAt: stamp };
    Store.projects.push(p); Store.save(); return p;
  },
  deleteProject: function (code) {
    var stamp = nowIso();
    Store.tombs.projects[code] = stamp;
    Store.transactions.forEach(function (t) { if (t.projectCode === code) Store.tombs.transactions[t.code] = stamp; });
    Store.transactions = Store.transactions.filter(function (t) { return t.projectCode !== code; });
    Store.projects = Store.projects.filter(function (p) { return p.code !== code; });
    Filter.selected.delete(code);
    Filter.save();
    Store.save();
  },
  setDone: function (code, done) {
    var p = this.project(code); if (!p) return;
    p.completed = !!done;
    p.completedAt = done ? today() : '';
    p.updatedAt = nowIso();
    Store.save();
  },
  upsertTransaction: function (code, date, projectCode, type, amount, meta) {
    meta = meta || {};
    var items = Array.isArray(meta.items) ? meta.items.map(function (n) { return String(n || '').trim(); }).filter(Boolean) : [];
    var note = String(meta.note || '').trim();
    var existing = code && Store.transactions.find(function (t) { return t.code === code; });
    var stamp = nowIso();
    if (existing) {
      Object.assign(existing, { date: date, projectCode: projectCode, type: type, amount: parseFloat(amount), items: items, note: note, updatedAt: stamp });
      Store.save(); return existing;
    }
    var used = new Set(Store.transactions.map(function (t) { return t.code; }));
    var t = { id: Date.now(), code: uniqueCode('T', used), date: date, projectCode: projectCode, type: type, amount: parseFloat(amount), items: items, note: note, updatedAt: stamp };
    Store.transactions.push(t); Store.save(); return t;
  },
  deleteTransaction: function (code) {
    Store.tombs.transactions[code] = nowIso();
    Store.transactions = Store.transactions.filter(function (t) { return t.code !== code; });
    Store.save();
  },
  addExpenseType: function (type) {
    type = (type || '').trim();
    if (type && type !== '收入' && Store.expenseTypes.indexOf(type) < 0) {
      Store.expenseTypes.push(type);
      Store.expenseTypesUpdatedAt = nowIso();
      Store.save();
    }
  },
  removeExpenseType: function (type) {
    if (Store.expenseTypes.length <= 1) { toast('至少保留一个费用类型'); return false; }
    Store.expenseTypes = Store.expenseTypes.filter(function (t) { return t !== type; });
    Store.expenseTypesUpdatedAt = nowIso();
    Store.save(); return true;
  }
};

function migrate() {
  var changed = false;
  var pu = new Set(Store.projects.filter(function (p) { return p.code; }).map(function (p) { return p.code; }));
  Store.projects.forEach(function (p) {
    if (!p.code) { p.code = uniqueCode('P', pu); pu.add(p.code); changed = true; }
    if (!p.updatedAt) { p.updatedAt = p.createdAt || '1970-01-01T00:00:00.000Z'; changed = true; }
    if (!Array.isArray(p.milestones)) { p.milestones = []; changed = true; }
  });
  var tu = new Set(Store.transactions.filter(function (t) { return t.code; }).map(function (t) { return t.code; }));
  Store.transactions.forEach(function (t) {
    if (!t.code) { t.code = uniqueCode('T', tu); tu.add(t.code); changed = true; }
    if (!t.projectCode && t.projectId !== undefined) {
      var p = Store.projects.find(function (x) { return Number(x.id) === Number(t.projectId); });
      t.projectCode = p ? p.code : String(t.projectId);
      changed = true;
    }
    if (!t.updatedAt) { t.updatedAt = '1970-01-01T00:00:00.000Z'; changed = true; }
  });
  if (changed) Store.save(false);
}

var Filter = {
  selected: new Set(),
  time: { type: 'all', startDate: null, endDate: null },
  load: function () {
    try { this.selected = new Set(JSON.parse(localStorage.getItem('selectedProjectIds')) || []); } catch (e) {}
    try {
      var t = JSON.parse(localStorage.getItem('timeFilter'));
      if (t && t.type) this.time = { type: t.type, startDate: t.startDate || null, endDate: t.endDate || null };
    } catch (e) {}
  },
  save: function () {
    localStorage.setItem('selectedProjectIds', JSON.stringify(Array.from(this.selected)));
    localStorage.setItem('timeFilter', JSON.stringify(this.time));
  },
  prune: function () {
    var codes = new Set(Store.projects.map(function (p) { return p.code; }));
    Array.from(this.selected).forEach(function (c) { if (!codes.has(c)) Filter.selected.delete(c); });
  },
  range: function () {
    var t = this.time.type, td = today();
    if (t === 'today') return { start: td, end: td };
    if (t === 'yesterday') { var y = addDays(td, -1); return { start: y, end: y }; }
    if (t === 'week') return { start: addDays(td, -6), end: td };
    if (t === 'month') return { start: addDays(td, -29), end: td };
    if (t === 'quarter') return { start: addDays(td, -89), end: td };
    if (t === 'custom' && this.time.startDate && this.time.endDate) {
      var a = this.time.startDate, b = this.time.endDate;
      return a <= b ? { start: a, end: b } : { start: b, end: a };
    }
    return null;
  },
  label: function () {
    if (this.time.type === 'custom') { var r = this.range(); return r ? r.start.slice(5) + ' ~ ' + r.end.slice(5) : '全部时间'; }
    return TIME_LABELS[this.time.type] || '全部时间';
  }
};

function inSite(p) {
  if (!p) return false;
  if (UI.site === 'all') return true;
  return UI.site === 'done' ? !!p.completed : !p.completed;
}
function siteName() { return UI.site === 'done' ? '完工' : UI.site === 'all' ? '全部工地' : '在建'; }
function siteBar() {
  if (!Store.projects.length) return '';
  return '<div class="pills site-pills">' + [['build', '在建'], ['done', '完工'], ['all', '全部']].map(function (p) {
    return '<button type="button" class="pill' + (UI.site === p[0] ? ' on' : '') + '" data-site="' + p[0] + '">' + p[1] + '</button>';
  }).join('') + '</div>';
}
function computeStats() {
  var range = Filter.range(), sel = Filter.selected;
  return Store.projects.filter(function (p) { return inSite(p) && (!sel.size || sel.has(p.code)); }).map(function (p) {
    var all = Store.transactions.filter(function (t) { return t.projectCode === p.code; });
    var inRange = range ? all.filter(function (t) { return t.date >= range.start && t.date <= range.end; }) : all;
    var income = sum(inRange.filter(function (t) { return t.type === '收入'; }), function (t) { return t.amount; });
    var expense = sum(inRange.filter(function (t) { return t.type !== '收入'; }), function (t) { return t.amount; });
    var allIncome = sum(all.filter(function (t) { return t.type === '收入'; }), function (t) { return t.amount; });
    var contract = p.budget || 0;
    return Object.assign({}, p, {
      contract: contract, income: income, expense: expense, allIncome: allIncome,
      profit: income - expense,
      margin: contract > 0 ? (income - expense) / contract * 100 : 0,
      pending: p.completed ? 0 : Math.max(0, contract - allIncome)
    });
  });
}
function filteredTransactions() {
  var range = Filter.range(), sel = Filter.selected;
  return Store.transactions.filter(function (t) {
    var p = Data.project(t.projectCode);
    return inSite(p) && (!sel.size || sel.has(t.projectCode)) && (!range || (t.date >= range.start && t.date <= range.end));
  }).sort(function (a, b) { return b.date.localeCompare(a.date) || String(b.code).localeCompare(String(a.code)); });
}
function computeReceivables() {
  var td = today(), soon = addDays(td, 7), items = [];
  Store.projects.forEach(function (project) {
    if (!inSite(project) || project.completed) return;
    if (Filter.selected.size && !Filter.selected.has(project.code)) return;
    var incomes = Store.transactions.filter(function (t) { return t.projectCode === project.code && t.type === '收入'; }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var totalIncome = sum(incomes, function (t) { return t.amount; });
    var ms = project.milestones || [];
    if (!ms.length) {
      var pending = Math.max(0, (project.budget || 0) - totalIncome);
      if (pending <= 0.005) return;
      items.push({ projectCode: project.code, projectName: project.name, dueDate: '—', original: project.budget || 0, received: totalIncome, pending: pending, status: 'normal' });
      return;
    }
    var sorted = ms.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
    var cum = 0;
    sorted.forEach(function (m, i) {
      var next = sorted[i + 1];
      var inWindow = sum(incomes.filter(function (t) { return !next || t.date < next.date; }), function (t) { return t.amount; });
      var received = Math.min(Math.max(0, inWindow - cum), m.amount);
      var pending = m.amount - received;
      cum += m.amount;
      var status;
      if (pending <= 0.005) status = 'paid';
      else if (m.date < td) status = received > 0 ? 'partial' : 'overdue';
      else status = m.date <= soon ? 'upcoming' : 'normal';
      items.push({ projectCode: project.code, projectName: project.name, dueDate: m.date, note: m.note || '', original: m.amount, received: received, pending: pending, status: status });
    });
  });
  items.sort(function (a, b) { return a.dueDate === '—' ? 1 : b.dueDate === '—' ? -1 : a.dueDate.localeCompare(b.dueDate); });
  return items;
}

var Sync = {
  state: 'off', err: '', timer: 0, pushing: false, again: false, deferred: false, started: false,
  connected: function () { var c = cfg(); return !!(c.token && c.owner && c.repo && c.path); },
  schedule: function (delay) {
    if (!this.connected()) return;
    this.state = 'dirty'; paintSync();
    clearTimeout(this.timer);
    var self = this;
    this.timer = setTimeout(function () { self.push(); }, delay == null ? 1400 : delay);
  },
  gh: async function (method, url, body) {
    var c = cfg();
    var res = await fetch(url, {
      method: method, cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + c.token,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text }; }
    if (!res.ok) {
      var err = new Error((data && data.message) || res.statusText || 'GitHub 请求失败');
      err.status = res.status;
      throw err;
    }
    return data;
  },
  contentsUrl: function (withRef) {
    var c = cfg();
    var path = String(c.path || 'ledger.json').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    var base = 'https://api.github.com/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) + '/contents/' + path;
    return withRef && c.branch ? base + '?ref=' + encodeURIComponent(c.branch) : base;
  },
  getRemote: async function () {
    try {
      var data = await this.gh('GET', this.contentsUrl(true));
      var parsed;
      try { parsed = JSON.parse(b64ToUtf8(data.content || '')); }
      catch (e) { var err = new Error('云端文件不是账本'); err.status = 422; throw err; }
      return { sha: data.sha, doc: ZXMerge.normalizeDoc(parsed) };
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  },
  putDoc: async function (doc, sha) {
    var c = cfg();
    var text = JSON.stringify(Object.assign({ version: 4, updatedAt: nowIso(), deviceId: deviceId() }, doc), null, 2);
    if (c.token && text.indexOf(c.token) >= 0) throw new Error('拒绝上传：内容里出现了令牌');
    var body = { message: 'sync ledger', content: utf8ToB64(text), branch: c.branch || 'main' };
    if (sha) body.sha = sha;
    return this.gh('PUT', this.contentsUrl(false), body);
  },
  putMerged: async function () {
    var remote = await this.getRemote();
    var doc = snapshot();
    if (remote) doc = ZXMerge.mergeState(doc, remote.doc);
    if (!sameDoc(doc, snapshot())) applySnapshot(doc, false);
    if (remote && sameDoc(doc, remote.doc)) return;
    if (!remote && isEmptyDoc(doc)) return;
    await this.putDoc(doc, remote && remote.sha);
  },
  push: async function () {
    if (!this.connected()) return;
    if (this.pushing) { this.again = true; return; }
    this.pushing = true; this.state = 'busy'; this.err = ''; paintSync();
    var attempts = 0;
    try {
      while (attempts < 3) {
        attempts++;
        try { await this.putMerged(); break; }
        catch (e) { if (e.status === 409 && attempts < 3) continue; throw e; }
      }
      saveCfg({ lastSync: nowIso() });
      this.state = 'ok'; this.err = '';
    } catch (e) {
      this.err = syncErrorText(e); this.state = 'err';
    } finally {
      this.pushing = false; paintSync();
      if (this.again) { this.again = false; this.schedule(600); }
    }
  },
  pull: async function (opts) {
    opts = opts || {};
    if (!this.connected()) return;
    if (UI.sheet && !opts.manual) { this.deferred = true; return; }
    if (this.pushing) { this.again = true; return; }
    this.state = 'busy'; paintSync();
    try {
      var remote = await this.getRemote();
      if (!remote) {
        if (!isEmptyDoc(snapshot())) {
          await this.push();
          if (opts.manual && this.state === 'ok') toast('本机账本已上传');
        } else {
          this.state = 'ok'; paintSync();
          if (opts.manual) toast('两边都还没有账');
        }
        return;
      }
      var before = snapshot();
      var merged = ZXMerge.mergeState(before, remote.doc);
      var localChanged = !sameDoc(merged, before);
      var remoteChanged = !sameDoc(merged, remote.doc);
      if (localChanged) applySnapshot(merged, false);
      if (remoteChanged) {
        await this.push();
        if (opts.manual && this.state === 'ok') toast('已合并并同步');
      } else {
        saveCfg({ lastSync: nowIso() });
        this.state = 'ok'; this.err = ''; paintSync();
        if (opts.manual) toast(localChanged ? '已载入云端账本' : '已经是最新');
      }
    } catch (e) {
      this.err = syncErrorText(e); this.state = 'err'; paintSync();
      if (opts.manual) toast(this.err);
    }
  },
  start: function (opts) {
    if (this.started) return;
    this.started = true;
    this.state = this.connected() ? 'ok' : 'off';
    paintSync();
    var self = this;
    if (this.connected() && !(opts && opts.skipPull)) this.pull();
    setInterval(function () { self.pull(); }, 45000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') self.pull(); });
    window.addEventListener('online', function () { self.pull({ manual: true }); });
    window.addEventListener('offline', function () { self.err = '网络已断开，改动先留在本机'; self.state = 'err'; paintSync(); });
  }
};

function syncLabel() {
  if (!Sync.connected()) return '未连接';
  if (Sync.state === 'busy') return '同步中…';
  if (Sync.state === 'err') return Sync.err || '同步失败';
  if (Sync.state === 'dirty') return '待同步';
  var c = cfg();
  return c.lastSync ? '已同步 · ' + relTime(c.lastSync) : '已连接';
}
function paintSync() {
  var state = Sync.connected() ? Sync.state : 'off';
  ['syncBtn', 'syncCard'].forEach(function (id) { var el = $(id); if (el) el.dataset.state = state; });
  var text = syncLabel();
  if ($('syncCardText')) $('syncCardText').textContent = text;
  if ($('syncLive')) $('syncLive').textContent = text;
}

function overdueCount() { return computeReceivables().filter(function (i) { return i.status === 'overdue'; }).length; }
function scopeLine() {
  var n = Filter.selected.size;
  var who = n ? ('已选 ' + n + ' 个项目') : siteName();
  var time = Filter.label();
  return Filter.time.type === 'all' ? who + ' · ' + time : who + ' · ' + time + '（待收按累计）';
}
function renderNav() {
  var od = overdueCount();
  var html = NAV.map(function (item) {
    var on = item[0] === UI.view ? ' on' : '';
    var badge = item[0] === 'recv' && od ? '<small>' + (od > 9 ? '9+' : od) + '</small>' : '';
    return '<button type="button" class="nav-btn' + on + '" data-nav="' + item[0] + '">' + icon(item[2]) + '<span>' + item[1] + '</span>' + badge + '</button>';
  }).join('');
  if ($('railNav')) $('railNav').innerHTML = html;
  if ($('tabbar')) {
    $('tabbar').innerHTML = NAV.map(function (item) {
      var on = item[0] === UI.view ? ' on' : '';
      var badge = item[0] === 'recv' && od ? '<small>' + (od > 9 ? '9+' : od) + '</small>' : '';
      return '<button type="button" class="' + on + '" data-nav="' + item[0] + '">' + icon(item[2]) + item[1] + badge + '</button>';
    }).join('');
  }
}
function renderChips() {
  if (UI.view === 'home') { $('chips').innerHTML = ''; return; }
  var html = '';
  if (Filter.time.type !== 'all' && Filter.range()) html += '<span class="chip time">时间 ' + esc(Filter.label()) + '<button type="button" data-clear-time aria-label="清除时间">×</button></span>';
  Filter.selected.forEach(function (code) {
    var p = Data.project(code);
    if (p) html += '<span class="chip">' + esc(p.name) + '<button type="button" data-rm-project="' + esc(code) + '" aria-label="移除">×</button></span>';
  });
  $('chips').innerHTML = html;
  var badge = $('filterBadge');
  if (badge) badge.hidden = !(Filter.time.type !== 'all' || Filter.selected.size);
}
function primaryLabel() {
  if (UI.view === 'projects') return '新建项目';
  if (UI.view === 'home') return '新增';
  return '记一笔';
}

function txRows(list, withActs) {
  if (!list.length) return '';
  var map = new Map();
  list.forEach(function (t) { if (!map.has(t.date)) map.set(t.date, []); map.get(t.date).push(t); });
  var html = '';
  map.forEach(function (rows, date) {
    var inc = sum(rows.filter(function (t) { return t.type === '收入'; }), function (t) { return t.amount; });
    var exp = sum(rows.filter(function (t) { return t.type !== '收入'; }), function (t) { return t.amount; });
    html += '<section class="day"><header><span>' + dayTitle(date) + '</span><span>收 ' + money(inc) + ' · 支 ' + money(exp) + '</span></header>';
    rows.forEach(function (t) {
      var p = Data.project(t.projectCode);
      var sign = txSign(t);
      var detail = txDetail(t);
      if (UI.batch) {
        html += '<label class="tx"><input class="row-cb" type="checkbox" data-code="' + esc(t.code) + '"' + (UI.selected.has(t.code) ? ' checked' : '') + '><div><b>' + esc(t.type) + '</b><div class="code">' + esc(p ? p.name : '未知项目') + (detail ? '<div class="sub">' + esc(detail) + '</div>' : '') + '</div></div><div class="amount ' + sign.cls + '">' + sign.text + '</div></label>';
      } else {
        html += '<div class="tx" data-open-tx="' + esc(t.code) + '"><div class="tx-main"><b>' + esc(t.type) + '</b><div class="code">' + esc(p ? p.name : '未知项目') + ' · ' + esc(t.code) + (detail ? '<div class="sub">' + esc(detail) + '</div>' : '') + '</div></div><div class="amount ' + sign.cls + '">' + sign.text + '</div>' + (withActs ? '<div class="tx-actions"><button type="button" class="btn" data-act="edit-trans" data-code="' + esc(t.code) + '">编辑</button><button type="button" class="btn" data-act="del-trans" data-code="' + esc(t.code) + '">删除</button></div>' : '') + '</div>';
      }
    });
    html += '</section>';
  });
  return html;
}
function txSign(t) {
  var n = Number(t.amount) || 0;
  var back = t.type === '收入' ? n >= 0 : n < 0;
  return { cls: n === 0 ? '' : (back ? 'pos' : 'neg'), text: (back ? '+' : '−') + money(Math.abs(n)) };
}
function txDetail(t) {
  var bits = [];
  if (t.items && t.items.length) bits.push(t.items.join('、'));
  if (t.note) bits.push(t.note);
  return bits.join(' · ');
}
function knownItems() {
  var set = [];
  Store.transactions.forEach(function (t) {
    (t.items || []).forEach(function (name) {
      name = String(name || '').trim();
      if (name && set.indexOf(name) < 0) set.push(name);
    });
  });
  return set;
}
function dayTitle(d) { var td = today(); if (d === td) return '今天'; if (d === addDays(td, -1)) return '昨天'; return d; }

function materialStage(type, key) {
  type = String(type || '');
  if (type.indexOf('材料') < 0) return false;
  if (key === '水电') return type.indexOf('水电') >= 0;
  if (key === '木') return type.indexOf('木') >= 0;
  if (key === '瓦') return type.indexOf('瓦') >= 0;
  if (key === '油') return type.indexOf('油') >= 0;
  return false;
}
function workProgress(code) {
  var totals = { '水电': 0, '木': 0, '瓦': 0, '油': 0 };
  var steps = [{ key: '水电', name: '水电阶段' }, { key: '木', name: '木工阶段' }, { key: '瓦', name: '瓦工阶段' }, { key: '油', name: '油工阶段' }];
  Store.transactions.forEach(function (t) {
    if (t.projectCode !== code) return;
    steps.forEach(function (s) { if (materialStage(t.type, s.key)) totals[s.key] += Number(t.amount) || 0; });
  });
  var stages = steps.map(function (s) { return { name: s.name, on: totals[s.key] > 0.005, live: false }; });
  var current = '未开工';
  var liveAt = -1;
  stages.forEach(function (s, i) { if (s.on) { current = s.name; liveAt = i; } });
  if (liveAt >= 0) stages[liveAt].live = true;
  return { stages: stages, current: current };
}
function payLevel(ratio) {
  if (ratio >= 99.5) return 'full';
  if (ratio >= 60) return 'high';
  if (ratio >= 30) return 'mid';
  return 'low';
}
function projectCard(s) {
  var ratio = s.contract > 0 ? Math.max(0, s.allIncome / s.contract * 100) : 0;
  var width = Math.max(0, Math.min(100, ratio));
  var work = workProgress(s.code);
  var open = UI.batch ? '' : ' data-open-project="' + esc(s.code) + '"';
  var tag = UI.batch ? 'label' : 'button';
  var chk = UI.batch ? '<input class="row-cb" type="checkbox" data-code="' + esc(s.code) + '"' + (UI.selected.has(s.code) ? ' checked' : '') + '>' : '';
  var stages = work.stages.map(function (st) {
    return '<i class="' + (st.on ? 'on' : '') + (st.live ? ' live' : '') + '">' + esc(st.name) + '</i>';
  }).join('');
  var tracks = '<div class="tracks"><div class="prow"><span class="k">收款</span><div class="bar pay" title="' + (s.completed ? '已完工，尾款不再收取' : '累计已收 / 合同') + '"><span class="' + (s.completed ? 'full' : payLevel(ratio)) + '" style="width:' + width.toFixed(1) + '%"></span></div><span class="pct">' + (s.completed ? '已完工' : (s.contract > 0 ? ratio.toFixed(0) + '%' : '—')) + '</span></div><div class="stage-row"><span class="k">施工</span><div class="stages" title="当前：' + esc(work.current) + '。按水电、木工、瓦工、油工材料记账，当前阶段会闪">' + stages + '</div></div></div>';
  return '<' + tag + (UI.batch ? '' : ' type="button"') + ' class="pcard"' + open + '>' +
    '<div class="name-cell">' + chk + '<div class="name-block"><div class="name">' + esc(s.name) + (s.completed ? ' <span class="badge b-paid">已完工</span>' : '') + '</div><div class="code">' + esc(s.code) + (s.completedAt ? ' · ' + esc(s.completedAt) : '') + '</div></div></div>' +
    '<div class="desk">' + money(s.contract) + '</div>' +
    '<div class="desk">' + money(s.income) + '</div>' +
    '<div class="desk ' + (s.pending > 0 ? 'warnc' : 'pos') + '">' + money(s.pending) + '</div>' +
    '<div class="desk ' + (s.profit >= 0 ? 'pos' : 'neg') + '">' + money(s.profit) + '</div>' +
    '<div class="desk ' + (s.profit >= 0 ? 'pos' : 'neg') + '">' + s.margin.toFixed(1) + '%</div>' +
    tracks +
    '<div class="only-mobile"><div class="metrics"><div class="metric"><span class="k">已收</span><span class="v">' + money(s.income) + '</span></div><div class="metric"><span class="k">待收</span><span class="v ' + (s.pending > 0 ? 'warnc' : 'pos') + '">' + money(s.pending) + '</span></div><div class="metric"><span class="k">利润</span><span class="v ' + (s.profit >= 0 ? 'pos' : 'neg') + '">' + money(s.profit) + '</span></div></div></div>' +
    '</' + tag + '>';
}

function homeScope() {
  var times = ['all', 'today', 'yesterday', 'week', 'month', 'quarter', 'custom'].map(function (t) {
    var label = t === 'custom' ? '自定义' : TIME_LABELS[t];
    return '<button type="button" data-time="' + t + '" class="' + (Filter.time.type === t ? 'on' : '') + '">' + label + '</button>';
  }).join('');
  var kw = (UI.homeKw || '').trim().toLowerCase();
  var projects = Store.projects.filter(function (p) {
    return inSite(p) && (!kw || p.name.toLowerCase().indexOf(kw) >= 0 || p.code.toLowerCase().indexOf(kw) >= 0);
  });
  var chips = projects.map(function (p) {
    var on = Filter.selected.has(p.code);
    return '<button type="button" class="proj-chip' + (on ? ' on' : '') + '" data-scope="' + esc(p.code) + '"><span>' + esc(p.name) + '</span></button>';
  }).join('');
  var dates = '';
  if (Filter.time.type === 'custom') {
    var r = Filter.range();
    var start = Filter.time.startDate || (r ? r.start : addDays(today(), -29));
    var end = Filter.time.endDate || (r ? r.end : today());
    dates = '<div class="dates scope-dates"><input type="date" id="customStart" value="' + esc(start) + '"><span>至</span><input type="date" id="customEnd" value="' + esc(end) + '"></div><button type="button" class="btn primary block" id="applyCustom">应用这段日期</button>';
  }
  return '<section class="scope"><div class="finder"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6"/><path d="M20 20l-3.5-3.5"/></svg><input id="homeQuery" value="' + esc(UI.homeKw || '') + '" placeholder="搜索项目" autocomplete="off" enterkeyhint="search"></div><div class="time-grid">' + times + '</div>' + dates + '<div class="scope-projects">' + (chips || '<span class="muted">没有这个项目</span>') + '</div><p class="hint">不选项目就是全部。点项目名只看这一项，再点一次取消。</p></section>';
}
function renderHome(stats) {
  var contract = sum(stats, function (s) { return s.contract; });
  var income = sum(stats, function (s) { return s.income; });
  var expense = sum(stats, function (s) { return s.expense; });
  var net = income - expense, gross = contract - expense;
  var items = computeReceivables();
  var open = items.filter(function (i) { return i.pending > 0.005; });
  var over = items.filter(function (i) { return i.status === 'overdue'; });
  var soon = items.filter(function (i) { return i.status === 'upcoming'; });
  var recent = filteredTransactions().slice(0, 6);
  var banner = Sync.connected() ? '' : '<button type="button" class="sync-banner" data-open-sync><strong>连接到 GitHub，手机和电脑共用一本账</strong><span>数据写在私有仓库，不会进公开的代码仓库。点这里填一次令牌。</span></button>';
  if (!Store.projects.length) {
    return banner + '<div class="empty"><strong>还没有项目</strong>先建一个工地账。示例数据只写在这台设备上，方便看版式。<div><button type="button" class="btn primary" data-act="new-project">新建项目</button> <button type="button" class="btn" data-demo>载入示例</button></div></div>';
  }
  if (!stats.length) {
    return banner + '<div class="empty"><strong>当前是' + siteName() + '</strong>这里没有工地。可以切到「完工」或「全部」。</div>';
  }
  return banner + homeScope() +
    '<section class="hero"><div class="label">毛利润 · 已结算</div><div class="num ' + (net >= 0 ? 'pos' : 'neg') + '">' + money(net) + '</div><div class="hint">收入 − 支出' + (Filter.time.type === 'all' ? '' : ' · 当前为' + esc(Filter.label())) + '</div></section>' +
    '<section class="stats">' +
    stat('合同总额', money(contract), '') + stat('总收入', money(income), 'pos') + stat('总支出', money(expense), 'neg') + stat('毛利润', money(gross), gross >= 0 ? 'pos' : 'neg') +
    '</section><div class="split"><section><div class="block-h"><h2>应收账款</h2><button type="button" class="linkish" data-nav="recv">全部</button></div><div class="recv-mini">' +
    mini('待收', money(sum(open, function (i) { return i.pending; })), open.length + ' 笔', 'open', 'warnc') +
    mini('逾期', money(sum(over, function (i) { return i.pending; })), over.length + ' 笔', 'overdue', 'neg') +
    mini('7天内', money(sum(soon, function (i) { return i.pending; })), soon.length + ' 笔', 'soon', 'warnc') +
    '</div></section><section><div class="block-h"><h2>最近收支</h2><button type="button" class="linkish" data-nav="tx">全部</button></div>' +
    (recent.length ? txRows(recent, false) : '<div class="empty">这段时间没有收支</div>') + '</section></div>';
}
function stat(k, v, cls) { return '<article class="card stat"><div class="k">' + k + '</div><div class="v ' + cls + '">' + v + '</div></article>'; }
function mini(k, v, c, kind, cls) { return '<button type="button" data-recv="' + kind + '"><span class="k">' + k + '</span><strong class="' + cls + '">' + v + '</strong><span class="sub">' + c + '</span></button>'; }

function shownProjects(stats) {
  var kw = UI.query.trim().toLowerCase();
  return kw ? stats.filter(function (s) { return s.name.toLowerCase().indexOf(kw) >= 0 || s.code.toLowerCase().indexOf(kw) >= 0; }) : stats;
}
function renderProjects(stats) {
  var list = shownProjects(stats);
  return '<div class="finder"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6"/><path d="M20 20l-3.5-3.5"/></svg><input id="projQuery" value="' + esc(UI.query) + '" placeholder="在项目里查找" autocomplete="off"></div>' +
    (list.length ? '<div class="phead"><span>项目</span><span>合同</span><span>已收</span><span>待收</span><span>利润</span><span>毛利率</span></div><div class="plist" id="projList">' + list.map(projectCard).join('') + '</div>' : '<div class="empty"><strong>没有' + siteName() + '的项目</strong>换个词，或切到「完工」「全部」。</div>');
}
function renderTx() {
  var list = filteredTransactions().filter(function (t) {
    if (UI.txKind === 'in') return t.type === '收入';
    if (UI.txKind === 'out') return t.type !== '收入';
    return true;
  });
  var pills = [['all', '全部'], ['in', '收入'], ['out', '支出']].map(function (p) {
    return '<button type="button" class="pill' + (UI.txKind === p[0] ? ' on' : '') + '" data-tx="' + p[0] + '">' + p[1] + '</button>';
  }).join('');
  return '<div class="pills">' + pills + '</div>' + (list.length ? txRows(list, true) : '<div class="empty"><strong>没有收支</strong>记一笔材料、人工或回款。</div>') + batchBar(list.map(function (t) { return t.code; }));
}
function renderRecv() {
  var all = computeReceivables();
  var items = all.filter(function (i) {
    if (UI.recvKind === 'open') return i.pending > 0.005;
    if (UI.recvKind === 'overdue') return i.status === 'overdue';
    if (UI.recvKind === 'soon') return i.status === 'upcoming';
    return true;
  });
  var pills = [['all', '全部'], ['open', '待收'], ['overdue', '逾期'], ['soon', '即将到期']].map(function (p) {
    return '<button type="button" class="pill' + (UI.recvKind === p[0] ? ' on' : '') + '" data-recv="' + p[0] + '">' + p[1] + '</button>';
  }).join('');
  var cards = items.map(function (i) {
    var st = STATUS[i.status];
    return '<article class="rcard"><div class="block-h"><span class="badge ' + st.cls + '">' + st.text + '</span><span class="code">' + esc(i.dueDate) + (i.note ? ' · ' + esc(i.note) : '') + '</span></div><div class="name">' + esc(i.projectName) + '</div><div class="metrics"><div class="metric"><span class="k">应收</span><span class="v">' + money(i.original) + '</span></div><div class="metric"><span class="k">已收</span><span class="v">' + money(i.received) + '</span></div><div class="metric"><span class="k">待收</span><span class="v ' + (i.pending > 0.005 ? 'warnc' : 'pos') + '">' + (i.pending > 0.005 ? money(i.pending) : '已结清') + '</span></div></div></article>';
  }).join('');
  return '<div class="pills">' + pills + '</div>' + (cards || '<div class="empty"><strong>没有应收账款</strong>给项目加上收款节点后，这里会按到期日排出来。</div>');
}
function chartCard(id, title) {
  return '<article class="chart-card"><header><h3>' + title + '</h3></header><div class="chart-body"><div class="chart-inner"><canvas id="c-' + id + '"></canvas></div><div class="chart-empty">暂无数据</div></div></article>';
}
function renderCharts() {
  var ids = wide() ? CHART_META : CHART_META.filter(function (c) { return c[0] === UI.chart; });
  var sw = '<div class="switch">' + CHART_META.map(function (c) {
    return '<button type="button" class="' + (c[0] === UI.chart ? 'on' : '') + '" data-chart="' + c[0] + '">' + c[1] + '</button>';
  }).join('') + '</div>';
  return sw + '<div class="chart-grid">' + ids.map(function (c) { return chartCard(c[0], c[1]); }).join('') + '</div>';
}
function batchBar(codes) {
  if (!UI.batch || (UI.view !== 'projects' && UI.view !== 'tx')) return '';
  return '<div class="batch-bar"><span>已选 <strong>' + UI.selected.size + '</strong> 项</span><button type="button" class="btn" id="batchAll">全选</button><button type="button" class="btn danger" id="batchOk">删除</button><button type="button" class="btn" id="batchCancel">取消</button></div>';
}
function viewHTML(stats) {
  var bar = siteBar();
  if (UI.view === 'home') return bar + renderHome(stats);
  if (UI.view === 'projects') return bar + renderProjects(stats) + batchBar(stats.map(function (s) { return s.code; }));
  if (UI.view === 'tx') return bar + renderTx();
  if (UI.view === 'recv') return bar + renderRecv();
  return bar + renderCharts();
}
function render() {
  Object.keys(charts).forEach(function (id) { charts[id].destroy(); delete charts[id]; });
  var stats = computeStats();
  var titles = { home: '总览', projects: '项目', tx: '收支', recv: '应收', charts: '图表' };
  $('viewTitle').textContent = titles[UI.view] || '总览';
  $('viewSub').textContent = scopeLine();
  $('primaryBtn').textContent = primaryLabel();
  document.body.classList.toggle('is-batch', UI.batch);
  renderNav(); renderChips(); paintSync();
  $('view').innerHTML = viewHTML(stats);
  if (UI.view === 'charts') {
    setupCharts();
    var snap = stats;
    requestAnimationFrame(function () { drawCharts(snap); });
  }
}

function setupCharts() {
  if (!window.Chart || setupCharts.done) return;
  setupCharts.done = true;
  if (window.ChartDataLabels) { Chart.register(ChartDataLabels); Chart.defaults.plugins.datalabels.display = false; }
  Chart.defaults.color = '#6a5676';
  Chart.defaults.borderColor = 'rgba(84,49,100,.08)';
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.tooltip.backgroundColor = '#3a2444';
  Chart.defaults.plugins.tooltip.borderColor = 'rgba(255,255,255,.12)';
  Chart.defaults.plugins.tooltip.titleColor = '#ffffff';
  Chart.defaults.plugins.tooltip.bodyColor = '#f3eefb';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
}
function draw(id, cfg, opt) {
  opt = opt || {};
  var canvas = $('c-' + id); if (!canvas || !canvas.parentElement) return;
  var inner = canvas.parentElement, body = inner.parentElement;
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  var emptyEl = body.querySelector('.chart-empty');
  if (!cfg || !window.Chart) { if (emptyEl) emptyEl.style.display = 'flex'; inner.style.display = 'none'; return; }
  if (emptyEl) emptyEl.style.display = 'none';
  inner.style.display = 'block';
  var bodyH = body.clientHeight || 280;
  inner.style.height = (opt.height && opt.height > bodyH) ? opt.height + 'px' : '100%';
  inner.style.minWidth = opt.width ? opt.width + 'px' : '0';
  charts[id] = new Chart(canvas, cfg);
}
var tipMoney = function (ctx) { return ctx.dataset.label + ': ' + money(ctx.parsed[ctx.chart.options.indexAxis === 'y' ? 'x' : 'y']); };
var catTick = function (n) { return function (v) { return cut(this.getLabelForValue(v), n); }; };
var hLabels = function (fmt) { return { display: true, color: '#543164', anchor: 'end', align: 'end', offset: 2, clamp: true, font: { size: 11 }, formatter: fmt }; };
function drawCharts(stats) {
  var txs = filteredTransactions();
  var need = function (id) { return wide() || UI.chart === id; };
  if (need('profit')) draw('profit', stats.length ? { type: 'bar', data: { labels: stats.map(function (s) { return s.name; }), datasets: [
    { label: '合同', data: stats.map(function (s) { return s.contract; }), backgroundColor: C.gray, borderRadius: 4 },
    { label: '已收', data: stats.map(function (s) { return s.income; }), backgroundColor: C.accent, borderRadius: 4 },
    { label: '支出', data: stats.map(function (s) { return s.expense; }), backgroundColor: C.danger, borderRadius: 4 },
    { label: '利润', data: stats.map(function (s) { return s.profit; }), backgroundColor: C.warn, borderRadius: 4 }
  ] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: tipMoney } } }, scales: { x: { grid: { display: false }, ticks: { callback: catTick(7), maxRotation: 0, autoSkip: false } }, y: { ticks: { callback: function (v) { return '¥' + shortN(v); } } } } } } : null, { width: Math.max(stats.length, 1) * 110 });
  if (need('margin')) {
    var ms = stats.map(function (s) { return { name: s.name, v: s.margin }; }).sort(function (a, b) { return b.v - a.v; });
    draw('margin', ms.length ? { type: 'bar', data: { labels: ms.map(function (m) { return m.name; }), datasets: [{ label: '利润率', data: ms.map(function (m) { return m.v; }), backgroundColor: ms.map(function (m) { return m.v >= 0 ? C.warn : C.danger; }), borderRadius: 4, barThickness: 18 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 52 } }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return c.parsed.x.toFixed(1) + '%'; } } }, datalabels: hLabels(function (v) { return Number(v).toFixed(1) + '%'; }) }, scales: { x: { ticks: { callback: function (v) { return v + '%'; } } }, y: { grid: { display: false }, ticks: { callback: catTick(8) } } } } } : null, { height: ms.length * 34 + 50 });
  }
  if (need('aging')) {
    var recv = computeReceivables().filter(function (i) { return i.pending > 0.005 && i.dueDate !== '—'; });
    if (recv.length) {
      var ranges = ['未到期', '逾期1-30天', '逾期31-60天', '逾期61-90天', '逾期90天+'], td = today(), map = new Map();
      recv.forEach(function (i) {
        var d = dayDiff(td, i.dueDate), idx = d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4;
        if (!map.has(i.projectCode)) map.set(i.projectCode, { name: i.projectName, a: [0, 0, 0, 0, 0] });
        map.get(i.projectCode).a[idx] += i.pending;
      });
      var list = Array.from(map.values()).map(function (p) { return Object.assign({}, p, { total: sum(p.a, function (x) { return x; }) }); }).sort(function (a, b) { return b.total - a.total; });
      var top = list.slice(0, 5), rest = list.slice(5), palette = [C.accent, C.danger, C.warn, C.info, '#b7a6f0'];
      var datasets = top.map(function (p, i) { return { label: p.name, data: p.a, backgroundColor: palette[i], stack: 's', borderRadius: 2 }; });
      if (rest.length) datasets.push({ label: '其他', data: ranges.map(function (_, i) { return sum(rest, function (p) { return p.a[i]; }); }), backgroundColor: '#6b6b75', stack: 's' });
      draw('aging', { type: 'bar', data: { labels: ranges, datasets: datasets }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: tipMoney } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: function (v) { return '¥' + shortN(v); } } } } } });
    } else draw('aging', null);
  }
  if (need('cash')) {
    if (txs.length) {
      var range = Filter.range(), dates = txs.map(function (t) { return t.date; }).sort();
      var start = range ? range.start : dates[0], end = range ? range.end : dates[dates.length - 1];
      var daily = dayDiff(end, start) + 1 <= 92, keys = [];
      if (daily) { for (var d = start; d <= end; d = addDays(d, 1)) keys.push(d); }
      else {
        var ym = start.slice(0, 7).split('-').map(Number), y = ym[0], m = ym[1], endKey = end.slice(0, 7);
        while ((y + '-' + pad(m)) <= endKey) { keys.push(y + '-' + pad(m)); m++; if (m > 12) { m = 1; y++; } }
      }
      var inc = {}, exp = {};
      keys.forEach(function (k) { inc[k] = 0; exp[k] = 0; });
      txs.forEach(function (t) { var k = daily ? t.date : t.date.slice(0, 7); if (k in inc) (t.type === '收入' ? inc : exp)[k] += t.amount; });
      draw('cash', { type: 'line', data: { labels: keys.map(function (k) { return daily ? k.slice(5) : k; }), datasets: [
        { label: '收入', data: keys.map(function (k) { return inc[k]; }), borderColor: C.accent, backgroundColor: 'rgba(130,68,142,.14)', fill: true, tension: .3, pointRadius: keys.length > 40 ? 0 : 3 },
        { label: '支出', data: keys.map(function (k) { return exp[k]; }), borderColor: C.danger, backgroundColor: 'rgba(209,67,67,.08)', fill: true, tension: .3, pointRadius: keys.length > 40 ? 0 : 3 },
        { label: '净现金流', data: keys.map(function (k) { return inc[k] - exp[k]; }), borderColor: C.warn, borderDash: [5, 5], tension: .3, pointRadius: 0, borderWidth: 2 }
      ] }, options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: tipMoney } } }, scales: { x: { grid: { display: false }, ticks: { autoSkip: true, maxTicksLimit: 8, maxRotation: 0 } }, y: { ticks: { callback: function (v) { return '¥' + shortN(v); } } } } } });
    } else draw('cash', null);
  }
  if (need('progress')) {
    var pr = stats.filter(function (s) { return s.contract > 0; });
    draw('progress', pr.length ? { type: 'bar', data: { labels: pr.map(function (s) { return s.name; }), datasets: [
      { label: '收入进度', data: pr.map(function (s) { return s.income / s.contract * 100; }), backgroundColor: C.accent, borderRadius: 4, barThickness: 12 },
      { label: '支出进度', data: pr.map(function (s) { return s.expense / s.contract * 100; }), backgroundColor: C.danger, borderRadius: 4, barThickness: 12 }
    ] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 48 } }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { var s = pr[c.dataIndex]; return c.dataset.label + ': ' + money(c.datasetIndex === 0 ? s.income : s.expense) + ' / ' + money(s.contract); } } }, datalabels: hLabels(function (v) { return Number(v).toFixed(0) + '%'; }) }, scales: { x: { beginAtZero: true, suggestedMax: 100, ticks: { callback: function (v) { return v + '%'; } } }, y: { grid: { display: false }, ticks: { callback: catTick(8) } } } } } : null, { height: pr.length * 62 + 60 });
  }
  if (need('cost')) {
    var cm = {};
    txs.filter(function (t) { return t.type !== '收入'; }).forEach(function (t) { cm[t.type] = (cm[t.type] || 0) + t.amount; });
    var cl = Object.keys(cm).map(function (k) { return [k, cm[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    draw('cost', cl.length ? { type: 'bar', data: { labels: cl.map(function (c) { return c[0]; }), datasets: [{ label: '成本', data: cl.map(function (c) { return c[1]; }), backgroundColor: C.danger, borderRadius: 4, barThickness: 18 }] }, options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, layout: { padding: { right: 70 } }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: tipMoney } }, datalabels: hLabels(function (v) { return money(v); }) }, scales: { x: { beginAtZero: true, ticks: { callback: function (v) { return '¥' + shortN(v); } } }, y: { grid: { display: false }, ticks: { callback: catTick(8) } } } } } : null, { height: cl.length * 34 + 50 });
  }
}

function sheetHead(title) { return '<div class="sheet-h"><h2>' + title + '</h2><button type="button" class="icon-btn" data-dismiss aria-label="关闭">' + icon('x') + '</button></div>'; }
function openSheet(id, html, wideSheet) {
  UI.sheet = id;
  $('sheetRoot').innerHTML = '<div class="backdrop"><div class="sheet' + (wideSheet ? ' wide' : '') + '" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div></div>';
  document.body.classList.add('sheet-open');
  var f = $('sheetRoot').querySelector('[data-autofocus]');
  if (f) f.focus();
}
function closeSheet() {
  var id = UI.sheet;
  $('sheetRoot').innerHTML = '';
  UI.sheet = null;
  if (!$('confirmRoot').innerHTML) document.body.classList.remove('sheet-open');
  if (id === 'filter') render();
  if (Sync.deferred) { Sync.deferred = false; Sync.pull(); }
}
function ask(title, text, ok, danger) {
  return new Promise(function (resolve) {
    $('confirmRoot').innerHTML = '<div class="backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-h"><h2>' + esc(title) + '</h2></div><p class="help">' + esc(text) + '</p><div class="row-2"><button type="button" class="btn" data-no>取消</button><button type="button" class="btn ' + (danger ? 'danger' : 'primary') + '" data-yes>' + esc(ok || '确定') + '</button></div></div></div>';
    document.body.classList.add('sheet-open');
    var done = function (v) {
      $('confirmRoot').innerHTML = '';
      if (!UI.sheet) document.body.classList.remove('sheet-open');
      resolve(v);
    };
    $('confirmRoot').querySelector('[data-yes]').onclick = function () { done(true); };
    $('confirmRoot').querySelector('[data-no]').onclick = function () { done(false); };
    $('confirmRoot').querySelector('.backdrop').addEventListener('click', function (e) { if (e.target.classList.contains('backdrop')) done(false); });
  });
}

function openAdd() {
  openSheet('add', sheetHead('新增') + '<button type="button" class="choice" data-act="new-project">' + icon('folder') + '<div><b>新建项目</b><span>合同额和收款节点</span></div></button><button type="button" class="choice" data-act="new-trans">' + icon('plus') + '<div><b>记一笔</b><span>回款、材料、人工</span></div></button>');
}
function openFilter() {
  var times = ['all', 'today', 'yesterday', 'week', 'month', 'quarter', 'custom'].map(function (t) {
    var label = t === 'custom' ? '自定义' : TIME_LABELS[t];
    return '<button type="button" data-time="' + t + '" class="' + (Filter.time.type === t ? 'on' : '') + '">' + label + '</button>';
  }).join('');
  var r = Filter.range();
  var start = Filter.time.startDate || (r ? r.start : addDays(today(), -29));
  var end = Filter.time.endDate || (r ? r.end : today());
  openSheet('filter', sheetHead('统计范围') + '<div class="help">不勾选项目时看全部。勾选之后，总览、收支和图表都只算这些项目。</div><div class="time-grid">' + times + '</div><div class="dates"><input type="date" id="customStart" value="' + esc(start) + '"><span>至</span><input type="date" id="customEnd" value="' + esc(end) + '"></div><button type="button" class="btn primary block" id="applyCustom">应用这段日期</button><div class="field" style="margin-top:16px"><label>项目</label><input class="input" id="filterKw" placeholder="搜索项目" data-autofocus></div><div class="row-2"><button type="button" class="btn" id="selVisible">只看列表中的</button><button type="button" class="btn" id="selNone">恢复为全部</button></div><div id="filterList"></div>');
  renderFilterList();
}
function renderFilterList() {
  var box = $('filterList'); if (!box) return;
  var kw = ($('filterKw') && $('filterKw').value || '').trim().toLowerCase();
  var list = Store.projects.filter(function (p) { return !kw || p.name.toLowerCase().indexOf(kw) >= 0; });
  box.innerHTML = list.length ? list.map(function (p) {
    return '<label class="proj-opt"><input type="checkbox" data-pc="' + esc(p.code) + '"' + (Filter.selected.has(p.code) ? ' checked' : '') + '><span><b>' + esc(p.name) + '</b><i class="code">' + esc(p.code) + '</i></span><em>' + money(p.budget || 0) + '</em></label>';
  }).join('') : '<div class="empty">没有这个项目</div>';
}
function setTime(type, start, end) {
  Filter.time = { type: type, startDate: start || null, endDate: end || null };
  Filter.save(); render();
}
function openSync() {
  var c = cfg();
  var fileWarn = location.protocol === 'file:' ? '<p class="help">你正在直接打开文件。多数浏览器会拦截 GitHub 接口，请用 GitHub Pages 或本地服务器打开。</p>' : '';
  openSheet('sync', sheetHead('GitHub 同步') +
    '<p class="help">同一枚令牌贴到手机和电脑，两边会自动合并账本。令牌只留在这台浏览器里，不会写进账本。</p>' + fileWarn +
    '<p class="help">公开的代码仓库不能放账。默认写到私有仓库 <b>zhuangxiu-data</b> 的 ledger.json。</p>' +
    '<p class="help"><a href="https://github.com/settings/tokens/new?scopes=repo&description=装修记同步" target="_blank" rel="noopener">创建经典令牌</a>，勾选 <b>repo</b>。生成后马上复制，GitHub 只显示一次。</p>' +
    '<div class="field"><label>令牌</label><input class="input token" id="ghToken" type="password" value="' + esc(c.token) + '" autocomplete="off" spellcheck="false" data-autofocus></div>' +
    '<div class="field"><label>用户名</label><input class="input" id="ghOwner" value="' + esc(c.owner) + '"></div>' +
    '<div class="field"><label>仓库</label><input class="input" id="ghRepo" value="' + esc(c.repo) + '"></div>' +
    '<div class="row-2"><div class="field"><label>分支</label><input class="input" id="ghBranch" value="' + esc(c.branch) + '"></div><div class="field"><label>文件</label><input class="input" id="ghPath" value="' + esc(c.path) + '"></div></div>' +
    '<p class="help" id="syncLive">' + esc(syncLabel()) + '</p>' +
    '<button type="button" class="btn primary block" id="syncConnect">保存并同步</button>' +
    '<div class="row-2" style="margin-top:8px"><button type="button" class="btn" id="syncNow">立即同步</button><button type="button" class="btn" id="syncOff">断开</button></div>' +
    '<details class="danger-zone"><summary>覆盖选项</summary><p class="help">平时用上面的同步即可，它会按时间合并。下面两个会丢掉另一边的改动。</p><button type="button" class="btn block" id="useRemote">用云端覆盖本机</button><button type="button" class="btn block" id="useLocal">用本机覆盖云端</button></details>');
}
function openMore() {
  var kind = importKind();
  var names = { summary: '综合模板', projects: '项目模板', tx: '收支模板', recv: '应收表' };
  var batch = (UI.view === 'projects' || UI.view === 'tx') ? '<button type="button" class="menu-item" data-act="batch">' + icon('list') + (UI.batch ? '退出选择' : '批量删除') + '</button>' : '';
  openSheet('more', sheetHead('更多') + '<p class="help">导入和导出跟着当前页面：' + names[kind] + '。</p>' +
    '<button type="button" class="menu-item" id="backupBtn">' + icon('cloud') + '备份到 JSON 文件</button>' +
    '<button type="button" class="menu-item" id="restoreBtn">' + icon('folder') + '从 JSON 恢复</button>' +
    '<button type="button" class="menu-item" id="tplBtn">' + icon('plus') + '下载 Excel 模板</button>' +
    '<button type="button" class="menu-item" id="impBtn">' + icon('plus') + '导入 Excel</button>' +
    '<button type="button" class="menu-item" id="expBtn">' + icon('chart') + '导出 Excel</button>' + batch);
}
function renderMilestones() {
  var box = $('msList'); if (!box) return;
  UI.milestones.sort(function (a, b) { return a.date.localeCompare(b.date); });
  box.innerHTML = UI.milestones.length ? UI.milestones.map(function (m, i) {
    return '<div class="ms-item"><div><div class="code">' + esc(m.date) + (m.note ? ' · ' + esc(m.note) : '') + '</div><b>' + money(m.amount) + '</b></div><button type="button" class="btn" data-ms-rm="' + i + '">删除</button></div>';
  }).join('') : '<div class="empty">还没有节点。下面填日期和金额再添加。</div>';
  var total = sum(UI.milestones, function (m) { return Number(m.amount) || 0; });
  var budget = parseFloat(($('projectBudget') || {}).value) || 0;
  if ($('msTotal')) $('msTotal').textContent = money(total);
  var w = $('msWarn');
  if (!w) return;
  if (UI.milestones.length && budget > 0 && Math.abs(total - budget) > 0.01) { w.textContent = '节点合计 ' + money(total) + '，和合同额 ' + money(budget) + ' 不一致'; }
  else w.textContent = '';
}
function openProject(code) {
  var p = code && Data.project(code);
  UI.milestones = p ? JSON.parse(JSON.stringify(p.milestones || [])) : [];
  openSheet('project', sheetHead(p ? '编辑项目' : '新建项目') +
    '<form id="projectForm"><input type="hidden" id="projectCode" value="' + esc(p ? p.code : '') + '">' +
    '<div class="field"><label>项目名称</label><input class="input" id="projectName" required data-autofocus value="' + esc(p ? p.name : '') + '" placeholder="阳光花园 12-302"></div>' +
    '<div class="field"><label>合同总额（元）</label><input class="input" id="projectBudget" type="number" min="0" step="0.01" inputmode="decimal" required value="' + (p ? esc(p.budget) : '') + '" placeholder="150000"></div>' +
    '<div class="field"><label>收款计划</label><div id="msList"></div><div class="ms-total"><span>合计</span><span id="msTotal">¥0.00</span></div><div class="note" id="msWarn"></div>' +
    '<div class="dates"><input type="date" id="msDate" value="' + today() + '"><input id="msAmount" inputmode="decimal" placeholder="金额"><input id="msNote" placeholder="首付 / 进度 / 尾款"></div>' +
    '<button type="button" class="btn block" id="addMs">添加节点</button></div>' +
    '<button class="btn primary block" type="submit">' + (p ? '保存修改' : '保存项目') + '</button></form>');
  renderMilestones();
}
function typeNames() {
  return ['收入'].concat(Store.expenseTypes.filter(function (t) { return t && t !== '收入'; }));
}
function renderTypeList() {
  var box = $('typeList'); if (!box || box.hidden) return;
  var q = ($('typeSearch') && $('typeSearch').value || '').trim();
  var ql = q.toLowerCase();
  var names = typeNames();
  var matched = names.filter(function (n) { return !ql || n.toLowerCase().indexOf(ql) >= 0; });
  var current = $('transType') ? $('transType').value : '';
  var html = matched.map(function (n) {
    var x = n === '收入' ? '' : '<button type="button" class="combo-x" data-type-rm="' + esc(n) + '" aria-label="删除类型">×</button>';
    return '<div class="combo-opt' + (n === current ? ' on' : '') + '" data-type-pick="' + esc(n) + '"><span>' + esc(n) + '</span>' + x + '</div>';
  }).join('');
  if (q && names.indexOf(q) < 0) html += '<button type="button" class="combo-add" data-type-add="' + esc(q) + '">添加「' + esc(q) + '」</button>';
  box.innerHTML = html || '<div class="empty">没有匹配的类型</div>';
}
function openTypeList() {
  var box = $('typeList'); if (!box) return;
  box.hidden = false;
  renderTypeList();
}
function closeTypeList() {
  var box = $('typeList'); if (box) box.hidden = true;
}
function pickType(name) {
  if (!name || !$('transType') || !$('typeSearch')) return;
  $('transType').value = name;
  $('typeSearch').value = name;
  closeTypeList();
}
function fillTypes(active) {
  if (!$('transType') || !$('typeSearch')) return;
  active = active || '收入';
  if (typeNames().indexOf(active) < 0 && active !== '收入') Data.addExpenseType(active);
  pickType(active);
}
function chosenType() {
  var typed = ($('typeSearch') && $('typeSearch').value || '').trim();
  if (!typed) return '';
  var names = typeNames();
  if (names.indexOf(typed) >= 0) return typed;
  var hits = names.filter(function (n) { return n.toLowerCase().indexOf(typed.toLowerCase()) >= 0; });
  if (hits.length) return null;
  Data.addExpenseType(typed);
  return typed;
}
function renderItemPicks() {
  var box = $('itemPicks'); if (!box) return;
  box.innerHTML = (UI.items || []).map(function (name, i) {
    return '<span class="chip">' + esc(name) + '<button type="button" data-item-rm="' + i + '" aria-label="移除">×</button></span>';
  }).join('');
}
function renderItemList() {
  var box = $('itemList'); if (!box || box.hidden) return;
  var q = ($('itemSearch') && $('itemSearch').value || '').trim();
  var ql = q.toLowerCase();
  var names = knownItems().filter(function (n) {
    return UI.items.indexOf(n) < 0 && (!ql || n.toLowerCase().indexOf(ql) >= 0);
  });
  var html = names.map(function (n) {
    return '<button type="button" class="combo-opt" data-item-pick="' + esc(n) + '"><span>' + esc(n) + '</span></button>';
  }).join('');
  if (q && knownItems().indexOf(q) < 0 && UI.items.indexOf(q) < 0) html += '<button type="button" class="combo-add" data-item-add="' + esc(q) + '">添加「' + esc(q) + '」</button>';
  box.innerHTML = html || '<div class="empty">输入小项名称后添加</div>';
}
function openItemList() {
  var box = $('itemList'); if (!box) return;
  box.hidden = false;
  renderItemList();
}
function closeItemList() {
  var box = $('itemList'); if (box) box.hidden = true;
}
function addDraftItem(name) {
  name = String(name || '').trim();
  if (!name || UI.items.indexOf(name) >= 0) { if ($('itemSearch')) $('itemSearch').value = ''; closeItemList(); return; }
  UI.items.push(name);
  if ($('itemSearch')) $('itemSearch').value = '';
  renderItemPicks();
  closeItemList();
}
function openTransaction(code, preset) {
  if (!Store.projects.length) { toast('请先新建项目'); openProject(); return; }
  var t = code && Store.transactions.find(function (x) { return x.code === code; });
  if (t) Data.addExpenseType(t.type);
  var cur = t ? t.projectCode : (preset || (Filter.selected.size === 1 ? Array.from(Filter.selected)[0] : ''));
  var opts = Store.projects.map(function (p) { return '<option value="' + esc(p.code) + '"' + (p.code === cur ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
  var refund = t && Number(t.amount) < 0;
  openSheet('trans', sheetHead(t ? '编辑收支' : '记一笔') +
    '<form id="transForm"><input type="hidden" id="transCode" value="' + esc(t ? t.code : '') + '">' +
    '<div class="field"><label>日期</label><input class="input" type="date" id="transDate" required value="' + esc(t ? t.date : today()) + '"></div>' +
    '<div class="field"><label>项目</label><select class="input" id="transProject" required><option value="">请选择</option>' + opts + '</select></div>' +
    '<div class="field"><label>类型</label><div class="combo" id="typeCombo"><input class="input" id="typeSearch" placeholder="搜索类型，没有就直接添加" autocomplete="off" enterkeyhint="search"><input type="hidden" id="transType"><div class="combo-list" id="typeList" hidden></div></div></div>' +
    '<div class="field"><label>金额（元）</label><input class="input" id="transAmount" type="number" step="0.01" inputmode="text" required value="' + (t ? esc(Math.abs(t.amount)) : '') + '" placeholder="0.00，退材料可填负数" data-autofocus><label class="refund"><input type="checkbox" id="refundFlag"' + (refund ? ' checked' : '') + '>退材料、退款，记成负数</label></div>' +
    '<div class="field"><label>小项明细</label><div class="item-picks" id="itemPicks"></div><div class="combo" id="itemCombo"><input class="input" id="itemSearch" placeholder="水泥、沙子、石膏板，搜索或添加" autocomplete="off" enterkeyhint="done"><div class="combo-list" id="itemList" hidden></div></div></div>' +
    '<div class="field"><label>备注</label><input class="input" id="transNote" placeholder="再写一句说明，可不填" value="' + esc(t && t.note ? t.note : '') + '"></div>' +
    '<button class="btn primary block" type="submit">' + (t ? '保存修改' : '保存记录') + '</button></form>');
  UI.items = t && Array.isArray(t.items) ? t.items.slice() : [];
  fillTypes(t ? t.type : '收入');
  renderItemPicks();
}
function openDetail(code) {
  var p = Data.project(code); if (!p) return;
  var stats = computeStats().find(function (s) { return s.code === code; }) || p;
  var recv = computeReceivables().filter(function (i) { return i.projectCode === code; });
  var txs = Store.transactions.filter(function (t) { return t.projectCode === code; }).sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 8);
  var ms = recv.map(function (i) {
    var st = STATUS[i.status];
    return '<div class="ms-item"><div><div class="code">' + esc(i.dueDate) + (i.note ? ' · ' + esc(i.note) : '') + '</div><b>' + money(i.original) + '</b></div><span class="badge ' + st.cls + '">' + st.text + '</span></div>';
  }).join('') || '<div class="empty">没有收款节点，待收按合同额减累计回款。</div>';
  var tx = txs.map(function (t) {
    var sign = txSign(t);
    return '<div class="ms-item"><div><div class="code">' + esc(t.date) + ' · ' + esc(t.type) + (txDetail(t) ? ' · ' + esc(txDetail(t)) : '') + '</div></div><b class="' + sign.cls + '">' + sign.text + '</b></div>';
  }).join('') || '<div class="empty">还没有收支</div>';
  var done = !!p.completed;
  var pendingText = done ? '已免除' : money(stats.pending || 0);
  var note = done ? '<p class="help">已于 ' + esc(p.completedAt || '') + ' 完工。尾款不再收取，结算按已收金额。</p>' : '';
  var finish = done
    ? '<button type="button" class="btn block" style="margin-top:8px" data-act="reopen" data-code="' + esc(code) + '">恢复在建</button>'
    : '<button type="button" class="btn primary block" style="margin-top:8px" data-act="finish" data-code="' + esc(code) + '">完工</button>';
  openSheet('detail', sheetHead(esc(p.name)) + '<p class="code">' + esc(p.code) + (done ? ' · 已完工' : '') + '</p>' + note + '<div class="metrics"><div class="metric"><span class="k">合同</span><span class="v">' + money(stats.contract || p.budget || 0) + '</span></div><div class="metric"><span class="k">累计已收</span><span class="v">' + money(stats.allIncome || 0) + '</span></div><div class="metric"><span class="k">待收</span><span class="v">' + pendingText + '</span></div></div><div class="block-h" style="margin-top:16px"><h2>收款节点</h2></div>' + (done ? '<div class="empty">已完工，未收尾款不再计入应收。</div>' : ms) + '<div class="block-h"><h2>最近收支</h2></div>' + tx + '<div class="row-2" style="margin-top:12px"><button type="button" class="btn" data-act="new-trans" data-code="' + esc(code) + '">记一笔</button><button type="button" class="btn" data-act="edit-project" data-code="' + esc(code) + '">编辑</button></div>' + finish + '<button type="button" class="btn block" style="margin-top:8px" data-act="del-project" data-code="' + esc(code) + '">删除项目</button>', true);
}
function openTxActions(code) {
  var t = Store.transactions.find(function (x) { return x.code === code; }); if (!t) return;
  var p = Data.project(t.projectCode);
  openSheet('txact', sheetHead(txSign(t).text) + '<p class="help">' + esc(t.date) + ' · ' + esc(p ? p.name : '未知项目') + ' · ' + esc(t.type) + (txDetail(t) ? ' · ' + esc(txDetail(t)) : '') + '</p><button type="button" class="btn primary block" data-act="edit-trans" data-code="' + esc(code) + '">编辑</button><button type="button" class="btn danger block" style="margin-top:8px" data-act="del-trans" data-code="' + esc(code) + '">删除</button>');
}

function importKind() {
  if (UI.view === 'projects') return 'projects';
  if (UI.view === 'tx') return 'tx';
  if (UI.view === 'recv') return 'recv';
  return 'summary';
}
function downloadBlob(blob, name) {
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}
function backupData() {
  var data = { version: '4.0', exportTime: nowIso(), projects: Store.projects, transactions: Store.transactions, expenseTypes: Store.expenseTypes, expenseTypesUpdatedAt: Store.expenseTypesUpdatedAt, tombstones: Store.tombs };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), '装修记备份_' + today() + '.json');
  toast('备份已下载');
}
function restoreData(file) {
  var reader = new FileReader();
  reader.onload = async function (e) {
    try {
      var d = JSON.parse(e.target.result);
      if (!d || !Array.isArray(d.projects)) { toast('备份文件格式不对'); return; }
      var ok = await ask('用这份备份覆盖本机？', '将替换为 ' + d.projects.length + ' 个项目、' + ((d.transactions || []).length) + ' 条收支。已连接云端的话，恢复后会上传覆盖云端。', '覆盖', true);
      if (!ok) return;
      localStorage.setItem('projects', JSON.stringify(d.projects));
      localStorage.setItem('transactions', JSON.stringify(Array.isArray(d.transactions) ? d.transactions : []));
      localStorage.setItem('expenseTypes', JSON.stringify(Array.isArray(d.expenseTypes) && d.expenseTypes.length ? d.expenseTypes : ['材料费', '人工费', '其他费用']));
      localStorage.setItem('zx-tombs', JSON.stringify(d.tombstones || { projects: {}, transactions: {} }));
      localStorage.setItem('zx-etype-at', d.expenseTypesUpdatedAt || '');
      localStorage.removeItem('selectedProjectIds');
      if (Sync.connected()) localStorage.setItem('zx-force-push', '1');
      location.reload();
    } catch (err) { toast('备份解析失败'); }
  };
  reader.readAsText(file);
}
function needXlsx() { if (!window.XLSX) { toast('Excel 组件没加载，检查网络'); return true; } return false; }
function excelDate(val) {
  if (typeof val === 'number') { var d = new Date(Math.round((val - 25569) * 86400000)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  if (typeof val === 'string') {
    val = val.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(val)) { var p = val.split('-'); return p[0] + '-' + pad(p[1]) + '-' + pad(p[2]); }
    if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(val)) { var q = val.split('/'); return q[0] + '-' + pad(q[1]) + '-' + pad(q[2]); }
    var dt = new Date(val); if (!isNaN(dt)) return fmtDate(dt);
  }
  return today();
}
function downloadTemplate() {
  if (needXlsx()) return;
  var kind = importKind(), name, headers, sample;
  if (kind === 'projects') {
    name = '项目导入模板'; headers = ['项目名称', '合同总额(元)', '收款节点(格式:日期,金额,备注;多个用分号隔开)'];
    sample = [['阳光花园12-302', '150000', '2026-04-01,50000,首付款;2026-06-01,50000,进度款;2026-08-01,50000,尾款']];
  } else if (kind === 'tx') {
    name = '收支导入模板'; headers = ['日期(YYYY-MM-DD)', '项目名称', '类型(收入/材料费/人工费等)', '金额(元)', '小项(用顿号隔开)', '备注'];
    sample = [['2026-03-20', '阳光花园12-302', '材料费', '3500', '水泥、沙子', ''], ['2026-03-21', '阳光花园12-302', '收入', '50000', '', '']];
  } else if (kind === 'recv') {
    name = '应收账款'; headers = ['项目', '收款日期', '应收', '已收', '待收', '状态']; sample = [['示例项目', today(), '50000', '20000', '30000', '正常']];
  } else {
    name = '综合导入模板'; headers = ['项目名称', '合同总额(元)', '已收金额(元)', '支出金额(元)'];
    sample = [['阳光花园12-302', '150000', '50000', '30000']];
  }
  var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet([headers].concat(sample));
  ws['!cols'] = headers.map(function () { return { wch: 22 }; });
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  XLSX.writeFile(wb, '装修记_' + name + '_' + today() + '.xlsx');
}
function parseImport(file) {
  if (needXlsx()) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
      if (!rows || rows.length < 2) { toast('文件里没有数据'); return; }
      var ok = [], err = [], kind = importKind();
      for (var i = 1; i < rows.length; i++) {
        var r = rows[i], line = i + 1;
        if (kind === 'projects') {
          var name = String(r[0] || '').trim(); if (!name) continue;
          var budget = parseFloat(r[1]);
          if (isNaN(budget) || budget < 0) { err.push({ line: line, reason: '预算无效', text: name }); continue; }
          var milestones = [];
          String(r[2] || '').split(';').forEach(function (seg) {
            var p = seg.trim().split(','); if (p.length < 2) return;
            var amt = parseFloat(p[1]);
            if (!isNaN(amt)) milestones.push({ date: excelDate(p[0].trim()), amount: amt, note: (p[2] || '').trim() });
          });
          ok.push({ kind: 'project', name: name, budget: budget, milestones: milestones, text: '项目 ' + name + ' ' + money(budget) });
        } else if (kind === 'tx') {
          if (!r[0] && !r[1]) continue;
          var date = excelDate(r[0]), pname = String(r[1] || '').trim(), type = String(r[2] || '').trim() || '其他费用', amount = parseFloat(r[3]);
          if (!pname) { err.push({ line: line, reason: '项目名为空', text: '' }); continue; }
          if (!isFinite(amount) || amount === 0) { err.push({ line: line, reason: '金额无效', text: pname }); continue; }
          var items = String(r[4] || '').split(/[、,，;；]/).map(function (s) { return s.trim(); }).filter(Boolean);
          var note = String(r[5] || '').trim();
          ok.push({ kind: 'trans', date: date, pname: pname, type: type, amount: amount, items: items, note: note, text: date + ' ' + pname + ' ' + type + ' ' + money(amount) + (items.length ? ' ' + items.join('、') : '') });
        } else if (kind !== 'recv') {
          var nm = String(r[0] || '').trim(); if (!nm) continue;
          var contract = parseFloat(r[1]);
          if (isNaN(contract) || contract < 0) { err.push({ line: line, reason: '合同额无效', text: nm }); continue; }
          ok.push({ kind: 'summary', name: nm, contract: contract, income: parseFloat(r[2]) || 0, expense: parseFloat(r[3]) || 0, text: '项目 ' + nm });
        }
      }
      UI.pendingImport = ok;
      openSheet('import', sheetHead('导入预览') + '<div class="imp-sum">可导入 ' + ok.length + ' 条，错误 ' + err.length + ' 条</div><div class="imp-list">' +
        ok.map(function (r) { return '<div class="imp-row ok">' + esc(r.text) + '</div>'; }).join('') +
        err.map(function (r) { return '<div class="imp-row er">第 ' + r.line + ' 行：' + esc(r.reason) + '</div>'; }).join('') +
        (ok.length || err.length ? '' : '<div class="empty">没有能导入的行</div>') + '</div><div class="row-2"><button type="button" class="btn" data-dismiss>取消</button><button type="button" class="btn primary" id="impOk">确认导入</button></div>', true);
    } catch (ex) { toast('文件解析失败'); }
  };
  reader.readAsArrayBuffer(file);
}
function confirmImport() {
  var rows = UI.pendingImport || [];
  if (!rows.length) { closeSheet(); return; }
  var findOrCreate = function (name, budget) { return Store.projects.find(function (p) { return p.name === name; }) || Data.upsertProject(null, name, budget, []); };
  rows.forEach(function (r) {
    if (r.kind === 'project') Data.upsertProject(null, r.name, r.budget, r.milestones);
    else if (r.kind === 'trans') {
      var p = findOrCreate(r.pname, 0); Data.addExpenseType(r.type); Data.upsertTransaction(null, r.date, p.code, r.type, r.amount, { items: r.items || [], note: r.note || '' });
    } else {
      var q = findOrCreate(r.name, r.contract);
      if (r.income > 0) Data.upsertTransaction(null, today(), q.code, '收入', r.income);
      if (r.expense > 0) Data.upsertTransaction(null, today(), q.code, '其他费用', r.expense);
    }
  });
  UI.pendingImport = null; closeSheet(); toast('已导入 ' + rows.length + ' 条'); render();
}
function exportExcel() {
  if (needXlsx()) return;
  var kind = importKind(), name, headers, data, stats = computeStats();
  if (kind === 'summary') {
    name = '综合报表'; headers = ['项目', '合同总额', '已收', '待收', '支出', '利润', '毛利率(%)'];
    data = stats.map(function (s) { return [s.name, s.contract, s.income, s.pending, s.expense, s.profit, +s.margin.toFixed(1)]; });
  } else if (kind === 'projects') {
    name = '项目列表'; headers = ['项目名称', '合同总额', '收款节点', '已收', '待收', '创建时间'];
    data = stats.map(function (s) { return [s.name, s.contract, (s.milestones || []).length, s.income, s.pending, s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '']; });
  } else if (kind === 'recv') {
    name = '应收账款'; headers = ['项目', '收款日期', '应收', '已收', '待收', '状态'];
    data = computeReceivables().map(function (i) { return [i.projectName, i.dueDate, i.original, i.received, i.pending, STATUS[i.status].text]; });
  } else {
    name = '收支记录'; headers = ['日期', '项目', '类型', '金额', '小项', '备注'];
    data = filteredTransactions().map(function (t) { return [t.date, (Data.project(t.projectCode) || {}).name || '未知', t.type, t.amount, (t.items || []).join('、'), t.note || '']; });
  }
  var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet([headers].concat(data));
  ws['!cols'] = headers.map(function () { return { wch: 16 }; });
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  XLSX.writeFile(wb, '装修记_' + name + '_' + today() + '.xlsx');
}
function loadDemo() {
  var p1 = Data.upsertProject(null, '阳光花园 12-302', 150000, [
    { date: addDays(today(), -20), amount: 50000, note: '首付款' },
    { date: addDays(today(), 10), amount: 50000, note: '进度款' },
    { date: addDays(today(), 40), amount: 50000, note: '尾款' }
  ]);
  Data.upsertTransaction(null, addDays(today(), -18), p1.code, '收入', 50000);
  Data.upsertTransaction(null, addDays(today(), -10), p1.code, '材料费', 18600);
  Data.upsertTransaction(null, addDays(today(), -6), p1.code, '人工费', 9200);
  var p2 = Data.upsertProject(null, '翠湖苑 3-1-601', 86000, [
    { date: addDays(today(), -2), amount: 30000, note: '开工款' },
    { date: addDays(today(), 25), amount: 56000, note: '验收款' }
  ]);
  Data.upsertTransaction(null, addDays(today(), -1), p2.code, '收入', 20000);
  Data.upsertTransaction(null, today(), p2.code, '材料费', 6400);
  render();
  toast('已放入两个示例项目');
}

function setView(id) {
  UI.view = id; UI.batch = false; UI.selected.clear();
  try { sessionStorage.setItem('zx-view', id); } catch (e) {}
  render();
}
function visibleCodes() {
  if (UI.view === 'tx') return filteredTransactions().filter(function (t) {
    if (UI.txKind === 'in') return t.type === '收入';
    if (UI.txKind === 'out') return t.type !== '收入';
    return true;
  }).map(function (t) { return t.code; });
  return shownProjects(computeStats()).map(function (s) { return s.code; });
}
async function readSyncForm() {
  var token = $('ghToken').value.trim();
  var owner = $('ghOwner').value.trim();
  var repo = $('ghRepo').value.trim();
  var branch = ($('ghBranch').value.trim() || 'main');
  var path = ($('ghPath').value.trim() || 'ledger.json');
  if (!token || !owner || !repo) { toast('令牌、用户名、仓库都要填'); return null; }
  saveCfg({ token: token, owner: owner, repo: repo, branch: branch, path: path });
  var info = await Sync.gh('GET', 'https://api.github.com/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo));
  if (!info.private) {
    var ok = await ask('这个仓库是公开的', '账本文件任何人都能打开。建议改用私有仓库 zhuangxiu-data。', '仍要写入', true);
    if (!ok) return null;
  }
  return true;
}

function bindPull() {
  var startY = 0, startX = 0, pulling = false, armed = false, busy = false, blockClick = false;
  var scroller = function () { return window.matchMedia('(min-width: 960px)').matches ? $('main') : document.scrollingElement; };
  var atTop = function () {
    var el = scroller();
    if (!el || el === document.scrollingElement || el === document.documentElement || el === document.body) return (window.scrollY || document.documentElement.scrollTop || 0) <= 1;
    return el.scrollTop <= 1;
  };
  var paint = function (h, text, state) {
    var el = $('ptr'); if (!el) return;
    el.style.height = Math.max(0, h) + 'px';
    el.classList.toggle('ready', state === 'ready');
    el.classList.toggle('busy', state === 'busy');
    if ($('ptrText')) $('ptrText').textContent = text;
  };
  document.addEventListener('touchstart', function (e) {
    if (busy || UI.sheet || e.touches.length !== 1) return;
    if (e.target.closest('#sheetRoot, #confirmRoot, input, textarea, select, .combo-list, .time-grid, .pills, .switch')) return;
    if (!atTop()) return;
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    pulling = true;
    armed = false;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!pulling || busy) return;
    var y = e.touches[0].clientY, x = e.touches[0].clientX;
    var dy = y - startY, dx = x - startX;
    if (!armed && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) { pulling = false; paint(0, '下拉刷新', ''); return; }
    if (dy <= 0 || !atTop()) { paint(0, '下拉刷新', ''); return; }
    armed = true;
    if (e.cancelable) e.preventDefault();
    var h = Math.min(72, dy * 0.45);
    paint(h, h > 48 ? '松开刷新' : '下拉刷新', h > 48 ? 'ready' : '');
  }, { passive: false });
  var end = function () {
    if (!pulling) return;
    var go = $('ptr') && $('ptr').classList.contains('ready');
    pulling = false;
    if (go) refreshFromPull();
    else paint(0, '下拉刷新', '');
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
  document.addEventListener('click', function (e) {
    if (!blockClick) return;
    blockClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  async function refreshFromPull() {
    busy = true;
    blockClick = true;
    paint(52, Sync.connected() ? '正在同步…' : '正在刷新…', 'busy');
    try {
      if (Sync.connected()) await Sync.pull({ manual: true });
      else { render(); toast('未连接云端，已刷新本机'); }
    } finally {
      busy = false;
      paint(0, '下拉刷新', '');
      setTimeout(function () { blockClick = false; }, 400);
    }
  }
}
function bind() {
  bindPull();
  document.addEventListener('click', function (e) {
    if ($('typeList') && !$('typeList').hidden && !e.target.closest('#typeCombo')) closeTypeList();
    if ($('itemList') && !$('itemList').hidden && !e.target.closest('#itemCombo')) closeItemList();
    var site = e.target.closest('[data-site]');
    if (site) {
      UI.site = site.dataset.site;
      try { localStorage.setItem('zx-site', UI.site); } catch (err) {}
      render(); return;
    }
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      if (nav.dataset.nav === 'recv' && e.target.closest('.linkish')) UI.recvKind = 'all';
      setView(nav.dataset.nav); return;
    }
    if (e.target.closest('#filterBtn')) { openFilter(); return; }
    if (e.target.closest('#syncBtn') || e.target.closest('#syncCard') || e.target.closest('[data-open-sync]')) { openSync(); return; }
    if (e.target.closest('#moreBtn')) { openMore(); return; }
    if (e.target.closest('#primaryBtn')) { if (UI.view === 'projects') openProject(); else if (UI.view === 'home') openAdd(); else openTransaction(); return; }
    if (e.target.closest('#fab')) { openAdd(); return; }
    if (e.target.id === 'applyCustom') {
      var s = $('customStart').value, en = $('customEnd').value;
      if (!s || !en) { toast('请选择起止日期'); return; }
      setTime('custom', s, en); return;
    }
    var time = e.target.closest('[data-time]');
    if (time) {
      time.parentElement.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === time); });
      if (time.dataset.time === 'custom') {
        Filter.time = { type: 'custom', startDate: Filter.time.startDate, endDate: Filter.time.endDate };
        Filter.save();
        if (!$('filterList')) render();
        return;
      }
      setTime(time.dataset.time); return;
    }
    var scope = e.target.closest('[data-scope]');
    if (scope) {
      var code = scope.dataset.scope;
      if (Filter.selected.has(code)) Filter.selected.delete(code); else Filter.selected.add(code);
      Filter.save();
      var typed = ($('homeQuery') && $('homeQuery').value) || '';
      UI.homeKw = typed;
      render();
      var box = $('homeQuery');
      if (box) { box.focus(); box.setSelectionRange(typed.length, typed.length); }
      return;
    }
    if (e.target.id === 'selVisible') {
      var kw = ($('filterKw').value || '').trim().toLowerCase();
      Store.projects.filter(function (p) { return !kw || p.name.toLowerCase().indexOf(kw) >= 0; }).forEach(function (p) { Filter.selected.add(p.code); });
      Filter.save(); render(); openFilter(); if ($('filterKw')) $('filterKw').value = kw; renderFilterList(); return;
    }
    if (e.target.id === 'selNone') { Filter.selected.clear(); Filter.save(); render(); openFilter(); return; }
    if (e.target.closest('[data-clear-time]')) { setTime('all'); return; }
    var rm = e.target.closest('[data-rm-project]');
    if (rm) { Filter.selected.delete(rm.dataset.rmProject); Filter.save(); render(); return; }
    var recv = e.target.closest('[data-recv]');
    if (recv) { UI.view = 'recv'; UI.recvKind = recv.dataset.recv; try { sessionStorage.setItem('zx-view', 'recv'); } catch (err) {} render(); return; }
    var txk = e.target.closest('[data-tx]');
    if (txk) { UI.txKind = txk.dataset.tx; render(); return; }
    var chart = e.target.closest('[data-chart]');
    if (chart) { UI.chart = chart.dataset.chart; render(); return; }
    var proj = e.target.closest('[data-open-project]');
    if (proj && !UI.batch) { openDetail(proj.dataset.openProject); return; }
    var tx = e.target.closest('[data-open-tx]');
    if (tx && !e.target.closest('button')) { openTxActions(tx.dataset.openTx); return; }
    if (e.target.id === 'addMs') {
      var amount = parseFloat($('msAmount').value);
      if (!($('msDate').value) || !(amount > 0)) { toast('节点要有日期和金额'); return; }
      UI.milestones.push({ date: $('msDate').value, amount: amount, note: $('msNote').value.trim() });
      $('msAmount').value = ''; $('msNote').value = ''; renderMilestones(); return;
    }
    var msRm = e.target.closest('[data-ms-rm]');
    if (msRm) { removeMilestone(+msRm.dataset.msRm); return; }
    var itemRm = e.target.closest('[data-item-rm]');
    if (itemRm) { UI.items.splice(+itemRm.dataset.itemRm, 1); renderItemPicks(); return; }
    var itemAdd = e.target.closest('[data-item-add]');
    if (itemAdd) { addDraftItem(itemAdd.dataset.itemAdd); return; }
    var itemPick = e.target.closest('[data-item-pick]');
    if (itemPick) { addDraftItem(itemPick.dataset.itemPick); return; }
    var typeRm = e.target.closest('[data-type-rm]');
    if (typeRm) { removeTypeName(typeRm.dataset.typeRm); return; }
    var typeAdd = e.target.closest('[data-type-add]');
    if (typeAdd) { Data.addExpenseType(typeAdd.dataset.typeAdd); pickType(typeAdd.dataset.typeAdd); return; }
    var typePick = e.target.closest('[data-type-pick]');
    if (typePick) { pickType(typePick.dataset.typePick); return; }
    if (e.target.closest('[data-demo]')) { loadDemo(); return; }
    if (e.target.closest('#backupBtn')) { backupData(); return; }
    if (e.target.closest('#restoreBtn')) { $('restoreFile').click(); return; }
    if (e.target.closest('#tplBtn')) { downloadTemplate(); return; }
    if (e.target.closest('#impBtn')) { $('importFile').click(); return; }
    if (e.target.closest('#expBtn')) { exportExcel(); return; }
    if (e.target.closest('#impOk')) { confirmImport(); return; }
    if (e.target.id === 'batchCancel') { UI.batch = false; UI.selected.clear(); render(); return; }
    if (e.target.id === 'batchAll') {
      var codes = visibleCodes(), allOn = codes.every(function (c) { return UI.selected.has(c); });
      codes.forEach(function (c) { if (allOn) UI.selected.delete(c); else UI.selected.add(c); });
      render(); return;
    }
    if (e.target.id === 'batchOk') { batchDelete(); return; }
    if (e.target.id === 'syncConnect') { connectSync(); return; }
    if (e.target.id === 'syncNow') { Sync.pull({ manual: true }); return; }
    if (e.target.id === 'syncOff') { disconnectSync(); return; }
    if (e.target.id === 'useRemote') { overwriteRemote(); return; }
    if (e.target.id === 'useLocal') { overwriteLocal(); return; }
    var act = e.target.closest('[data-act]');
    if (act) { runAct(act.dataset.act, act.dataset.code); return; }
    if (e.target.classList && e.target.classList.contains('backdrop') && e.target.parentElement.id !== 'confirmRoot') closeSheet();
    if (e.target.closest('[data-dismiss]')) closeSheet();
  });
  document.addEventListener('change', function (e) {
    if (e.target.dataset && e.target.dataset.pc) {
      if (e.target.checked) Filter.selected.add(e.target.dataset.pc); else Filter.selected.delete(e.target.dataset.pc);
      Filter.save();
      render();
      return;
    }
    if (e.target.classList.contains('row-cb')) {
      if (e.target.checked) UI.selected.add(e.target.dataset.code); else UI.selected.delete(e.target.dataset.code);
      var strong = document.querySelector('.batch-bar strong');
      if (strong) strong.textContent = String(UI.selected.size);
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'typeSearch') { openTypeList(); return; }
    if (e.target.id === 'itemSearch') { openItemList(); return; }
    if (e.target.id === 'homeQuery') {
      UI.homeKw = e.target.value;
      var holder = document.querySelector('.scope-projects');
      if (!holder) return;
      var kw = UI.homeKw.trim().toLowerCase();
      var projects = Store.projects.filter(function (p) {
        return inSite(p) && (!kw || p.name.toLowerCase().indexOf(kw) >= 0 || p.code.toLowerCase().indexOf(kw) >= 0);
      });
      holder.innerHTML = projects.length ? projects.map(function (p) {
        var on = Filter.selected.has(p.code);
        return '<button type="button" class="proj-chip' + (on ? ' on' : '') + '" data-scope="' + esc(p.code) + '"><span>' + esc(p.name) + '</span></button>';
      }).join('') : '<span class="muted">没有这个项目</span>';
      return;
    }
    if (e.target.id === 'projQuery') {
      UI.query = e.target.value;
      var stats = shownProjects(computeStats());
      var list = $('projList');
      var head = document.querySelector('.phead');
      if (!list) { render(); var q = $('projQuery'); if (q) { q.focus(); q.setSelectionRange(UI.query.length, UI.query.length); } return; }
      list.innerHTML = stats.map(projectCard).join('');
      if (head) head.style.display = stats.length ? '' : 'none';
    }
    if (e.target.id === 'filterKw') renderFilterList();
    if (e.target.id === 'projectBudget') renderMilestones();
  });
  document.addEventListener('submit', async function (e) {
    if (e.target.id === 'projectForm') {
      e.preventDefault();
      var budget = parseFloat($('projectBudget').value) || 0;
      var total = sum(UI.milestones, function (m) { return Number(m.amount) || 0; });
      if (UI.milestones.length && budget > 0 && Math.abs(total - budget) > 0.01) {
        var ok = await ask('收款计划和合同额不一致', '节点合计 ' + money(total) + '，合同额 ' + money(budget) + '。仍要保存吗？', '仍要保存');
        if (!ok) return;
      }
      Data.upsertProject($('projectCode').value || null, $('projectName').value.trim(), budget, UI.milestones.slice());
      closeSheet(); toast('项目已保存'); render();
    }
    if (e.target.id === 'transForm') {
      e.preventDefault();
      var amount = parseFloat($('transAmount').value);
      var type = chosenType();
      if (!$('transProject').value) { toast('请选择项目'); return; }
      if (!type) { toast(type === null ? '点选列表里的类型，或把新类型写完整' : '请选择类型'); return; }
      if (!isFinite(amount) || amount === 0) { toast('金额不能为 0'); return; }
      if ($('refundFlag') && $('refundFlag').checked) amount = -Math.abs(amount);
      Data.upsertTransaction($('transCode').value || null, $('transDate').value, $('transProject').value, type, amount, { note: ($('transNote') && $('transNote').value || '').trim(), items: UI.items.slice() });
      closeSheet(); toast('记录已保存'); render();
    }
  });
  document.addEventListener('focusin', function (e) {
    if (e.target.id === 'typeSearch') openTypeList();
    if (e.target.id === 'itemSearch') openItemList();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'itemSearch') {
      e.preventDefault();
      var typed = e.target.value.trim();
      var hits = knownItems().filter(function (n) { return UI.items.indexOf(n) < 0 && (!typed || n.toLowerCase().indexOf(typed.toLowerCase()) >= 0); });
      if (knownItems().indexOf(typed) >= 0) addDraftItem(typed);
      else if (hits.length === 1) addDraftItem(hits[0]);
      else if (typed) addDraftItem(typed);
      return;
    }
    if (e.key === 'Enter' && e.target.id === 'typeSearch') {
      e.preventDefault();
      var typed = e.target.value.trim();
      var names = typeNames();
      var hits = names.filter(function (n) { return !typed || n.toLowerCase().indexOf(typed.toLowerCase()) >= 0; });
      if (names.indexOf(typed) >= 0) pickType(typed);
      else if (hits.length === 1) pickType(hits[0]);
      else if (typed && !hits.length) { Data.addExpenseType(typed); pickType(typed); }
      return;
    }
    if (e.key === 'Escape' && $('itemList') && !$('itemList').hidden) { closeItemList(); return; }
    if (e.key === 'Escape' && $('typeList') && !$('typeList').hidden) { closeTypeList(); return; }
    if (e.key === 'Escape') {
      var no = $('confirmRoot').querySelector('[data-no]');
      if (no) { no.click(); return; }
      if (UI.sheet) closeSheet();
    }
  });
  $('restoreFile').addEventListener('change', function (e) { if (e.target.files[0]) restoreData(e.target.files[0]); e.target.value = ''; });
  $('importFile').addEventListener('change', function (e) { if (e.target.files[0]) parseImport(e.target.files[0]); e.target.value = ''; });
  matchMedia('(min-width: 960px)').addEventListener('change', function () { render(); });
}
async function confirmTwice(title, text) {
  var first = await ask(title, text, '继续', true);
  if (!first) return false;
  return ask('再次确认删除', '这是第二次确认。点「确认删除」才会真正删掉。', '确认删除', true);
}
async function removeMilestone(i) {
  var m = UI.milestones[i]; if (!m) return;
  var ok = await confirmTwice('删除这个收款节点？', (m.date || '') + ' ' + money(m.amount) + (m.note ? ' · ' + m.note : ''));
  if (!ok) return;
  UI.milestones.splice(i, 1); renderMilestones();
}
async function removeTypeName(name) {
  if (!name || name === '收入') return;
  var ok = await confirmTwice('删除这个类型？', '「' + name + '」会从列表里去掉。已经记过的账还在。');
  if (!ok) return;
  var current = $('transType') && $('transType').value;
  if (Data.removeExpenseType(name)) {
    if (current === name) pickType('收入');
    openTypeList();
  }
}
async function runAct(act, code) {
  if (act === 'new-project') { openProject(); return; }
  if (act === 'new-trans') { openTransaction(null, code || null); return; }
  if (act === 'edit-project') { openProject(code); return; }
  if (act === 'edit-trans') { openTransaction(code); return; }
  if (act === 'batch') {
    UI.batch = !UI.batch; UI.selected.clear(); closeSheet(); render(); return;
  }
  if (act === 'finish') {
    var job = Data.project(code); if (!job) return;
    var got = sum(Store.transactions.filter(function (t) { return t.projectCode === code && t.type === '收入'; }), function (t) { return t.amount; });
    var left = Math.max(0, (job.budget || 0) - got);
    var okFinish = await ask('标记完工？', '「' + job.name + '」会归档。未收尾款 ' + money(left) + ' 不再收取，待收变为 0，结算按已收金额。', '完工');
    if (!okFinish) return;
    Data.setDone(code, true); closeSheet(); toast('已完工，尾款不再收取'); render(); return;
  }
  if (act === 'reopen') {
    var back = await ask('恢复为在建？', '工地回到在建列表，未收尾款会重新计入待收。', '恢复');
    if (!back) return;
    Data.setDone(code, false); closeSheet(); toast('已恢复在建'); render(); return;
  }
  if (act === 'del-project') {
    var p = Data.project(code); if (!p) return;
    var ok = await confirmTwice('删除这个项目？', '「' + p.name + '」和它下面的收支会一起删掉，其他设备同步后也会消失。');
    if (!ok) return;
    Data.deleteProject(code); closeSheet(); toast('已删除'); render();
  }
  if (act === 'del-trans') {
    var ok2 = await confirmTwice('删除这笔收支？', '删掉后，已连接的设备会一起去掉。');
    if (!ok2) return;
    Data.deleteTransaction(code); closeSheet(); toast('已删除'); render();
  }
}
async function batchDelete() {
  if (!UI.selected.size) { toast('先勾选要删除的项'); return; }
  var isTrans = UI.view === 'tx';
  var ok = await confirmTwice('删除选中的 ' + UI.selected.size + ' 项？', isTrans ? '这些收支会从所有已同步的设备去掉。' : '项目和项目下的收支会一起删除。');
  if (!ok) return;
  Array.from(UI.selected).forEach(function (code) { isTrans ? Data.deleteTransaction(code) : Data.deleteProject(code); });
  UI.batch = false; UI.selected.clear(); toast('已删除'); render();
}
async function connectSync() {
  try {
    var ok = await readSyncForm();
    if (!ok) return;
    await Sync.pull({ manual: true });
    paintSync();
  } catch (e) {
    Sync.err = syncErrorText(e); Sync.state = 'err'; paintSync(); toast(Sync.err);
  }
}
async function disconnectSync() {
  var ok = await ask('断开云同步？', '本机的账还在。这台设备不再上传，直到你重新贴上令牌。', '断开');
  if (!ok) return;
  saveCfg({ token: '' });
  Sync.state = 'off'; Sync.err = ''; paintSync(); toast('已断开');
  if ($('syncLive')) $('syncLive').textContent = syncLabel();
}
async function overwriteRemote() {
  var ok = await ask('用云端覆盖这台设备？', '本机上还没同步的修改会丢掉。', '覆盖本机', true);
  if (!ok) return;
  try {
    if (!(await readSyncForm())) return;
    var remote = await Sync.getRemote();
    if (!remote) { toast('云端还没有账'); return; }
    applySnapshot(remote.doc, false);
    saveCfg({ lastSync: nowIso() });
    Sync.state = 'ok'; paintSync(); toast('已用云端覆盖本机');
  } catch (e) { toast(syncErrorText(e)); }
}
async function overwriteLocal() {
  var ok = await ask('用本机覆盖云端？', '其他设备上还没同步过来的修改会丢掉。', '覆盖云端', true);
  if (!ok) return;
  try {
    if (!(await readSyncForm())) return;
    var remote = await Sync.getRemote();
    await Sync.putDoc(snapshot(), remote && remote.sha);
    saveCfg({ lastSync: nowIso() });
    Sync.state = 'ok'; paintSync(); toast('已用本机覆盖云端');
  } catch (e) { toast(syncErrorText(e)); }
}

function isDemoOnly() {
  if (!Store.projects.length) return true;
  var names = Store.projects.map(function (p) { return p.name; }).sort().join('|');
  return names === '翠湖苑 3-1-601|阳光花园 12-302';
}
async function loadSeedIfEmpty() {
  if (localStorage.getItem('zx-seeded') === '1') return;
  if (!isDemoOnly()) return;
  try {
    var res = await fetch('data/seed.json', { cache: 'no-store' });
    if (!res.ok) return;
    var d = await res.json();
    if (!d || !Array.isArray(d.projects) || !d.projects.length) return;
    Store.projects = d.projects;
    Store.transactions = Array.isArray(d.transactions) ? d.transactions : [];
    if (Array.isArray(d.expenseTypes) && d.expenseTypes.length) Store.expenseTypes = d.expenseTypes;
    Store.expenseTypesUpdatedAt = d.expenseTypesUpdatedAt || '';
    Store.tombs = d.tombstones && d.tombstones.projects ? d.tombstones : { projects: {}, transactions: {} };
    localStorage.setItem('zx-seeded', '1');
  } catch (e) {}
}

var booted = false;
async function init() {
  if (booted) return; booted = true;
  $('syncBtn').innerHTML = icon('cloud') + '<i class="dot"></i>';
  $('moreBtn').innerHTML = icon('more');
  $('fab').innerHTML = icon('plus');
  await loadSeedIfEmpty();
  migrate();
  Filter.load();
  try { var site = localStorage.getItem('zx-site'); if (site === 'done' || site === 'all' || site === 'build') UI.site = site; } catch (e) {}
  try { var v = sessionStorage.getItem('zx-view'); if (v && NAV.some(function (n) { return n[0] === v; })) UI.view = v; } catch (e) {}
  bind();
  render();
  var force = localStorage.getItem('zx-force-push') === '1';
  if (force) localStorage.removeItem('zx-force-push');
  Sync.start({ skipPull: force });
  if (force) Sync.push();
}
window.Ledger = { init: init };
if (document.documentElement.dataset.ledgerEmbed === '1') {
  /* 嵌入预览时由外层调用 init */
} else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
