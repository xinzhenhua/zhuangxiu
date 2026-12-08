/* 多设备合并：按 code 取较新的 updatedAt，删除用墓碑，避免只做并集导致删不掉。 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ZXMerge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DEFAULT_TYPES = ['材料费', '人工费', '其他费用'];

  function ts(item) {
    return (item && (item.updatedAt || item.createdAt)) || '';
  }

  function mergeMap(a, b) {
    var out = Object.assign({}, a || {});
    Object.keys(b || {}).forEach(function (k) {
      if (!out[k] || b[k] > out[k]) out[k] = b[k];
    });
    return out;
  }

  function pruneTombs(tombs) {
    var cutoff = new Date(Date.now() - 365 * 864e5).toISOString();
    var out = {};
    Object.keys(tombs || {}).forEach(function (k) {
      if (tombs[k] >= cutoff) out[k] = tombs[k];
    });
    return out;
  }

  function asList(v) {
    return Array.isArray(v) ? v : [];
  }

  function normalizeDoc(raw) {
    raw = raw || {};
    var types = asList(raw.expenseTypes).map(function (t) { return String(t || '').trim(); }).filter(Boolean);
    return {
      projects: asList(raw.projects).filter(function (p) { return p && p.code; }),
      transactions: asList(raw.transactions).filter(function (t) { return t && t.code; }),
      expenseTypes: types.length ? types : DEFAULT_TYPES.slice(),
      expenseTypesUpdatedAt: raw.expenseTypesUpdatedAt || '',
      tombstones: {
        projects: (raw.tombstones && raw.tombstones.projects) || {},
        transactions: (raw.tombstones && raw.tombstones.transactions) || {}
      }
    };
  }

  function mergeRecords(local, remote, tombs) {
    var map = new Map();
    function take(item) {
      if (!item || !item.code) return;
      var prev = map.get(item.code);
      if (!prev || ts(item) > ts(prev)) map.set(item.code, item);
    }
    asList(remote).forEach(take);
    asList(local).forEach(take);
    var kept = [];
    map.forEach(function (item) {
      var dead = tombs[item.code];
      if (dead && dead >= ts(item)) return;
      if (dead && ts(item) > dead) delete tombs[item.code];
      kept.push(item);
    });
    return kept;
  }

  function mergeState(local, remote) {
    var L = normalizeDoc(local);
    var R = normalizeDoc(remote);
    var projectTombs = pruneTombs(mergeMap(L.tombstones.projects, R.tombstones.projects));
    var txTombs = pruneTombs(mergeMap(L.tombstones.transactions, R.tombstones.transactions));
    var projects = mergeRecords(L.projects, R.projects, projectTombs);
    var transactions = mergeRecords(L.transactions, R.transactions, txTombs);
    var expenseTypes;
    var expenseTypesUpdatedAt;
    var le = L.expenseTypesUpdatedAt || '';
    var re = R.expenseTypesUpdatedAt || '';
    if (le > re) {
      expenseTypes = L.expenseTypes.slice();
      expenseTypesUpdatedAt = le;
    } else if (re > le) {
      expenseTypes = R.expenseTypes.slice();
      expenseTypesUpdatedAt = re;
    } else {
      expenseTypes = L.expenseTypes.slice();
      R.expenseTypes.forEach(function (t) {
        if (expenseTypes.indexOf(t) < 0) expenseTypes.push(t);
      });
      expenseTypesUpdatedAt = le || re;
    }
    transactions.forEach(function (t) {
      if (t.type && t.type !== '收入' && expenseTypes.indexOf(t.type) < 0) expenseTypes.push(t.type);
    });
    if (!expenseTypes.length) expenseTypes = DEFAULT_TYPES.slice();
    return {
      projects: projects,
      transactions: transactions,
      expenseTypes: expenseTypes,
      expenseTypesUpdatedAt: expenseTypesUpdatedAt,
      tombstones: { projects: projectTombs, transactions: txTombs }
    };
  }

  return { mergeState: mergeState, normalizeDoc: normalizeDoc };
});
