/* Punjabi Aruuz tools: qawafi, islaah, lughat + lazy data loading.
 * Pure helpers are exported for Node tests; browser UI inits only when
 * document exists. Shahmukhi Punjabi UI, easy words. Machine-derived
 * dictionary entries are always labelled; nothing is called verified
 * except checked/user entries. */
(function (root) {
  'use strict';
  var VERSION = '20261228istilahat';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function num(n) { return '<b dir="ltr">' + esc(n) + '</b>'; }

  /* ---------- source / confidence labels (easy Punjabi) ---------- */
  function srcLabel(src, conf) {
    src = String(src || '');
    var label;
    if (src.indexOf('checked-user') === 0) label = 'تہاڈی تصدیق شدہ پڑھت';
    else if (src.indexOf('checked-book') === 0) label = 'کتاب توں جانچیا ہویا';
    else if (src.indexOf('checked') === 0) label = 'جانچیا ہویا اندراج';
    else if (src.indexOf('kaikki') === 0) label = 'وکی لغت (Wiktionary) توں';
    else if (src.indexOf('phase2-gurmukhi') !== -1) label = 'مشینی: گرمکھی ہجے توں کڈھیا';
    else if (src.indexOf('phase2-schwa') !== -1) label = 'مشینی: مایا سنگھ 1895 دے تلفظ نال میل توں';
    else if (src.indexOf('phase2-wikidata') !== -1) label = 'مشینی: وکی ڈیٹا توں';
    else if (src.indexOf('phase2-urdu') !== -1) label = 'مشینی: اردو سانجھے لفظ توں';
    else if (src.indexOf('urdu-punjabi-lughat') === 0)
      label = 'اردو پنجابی لغت 1974 توں، وزن انجن دا اندازہ';
    else if (src.indexOf('phase2') === 0) label = 'مشینی طور تے کڈھیا ہویا';
    else label = src;
    if (conf != null) label += ' — اندازاً درستگی ' + conf + ' فیصد';
    return label;
  }
  function isMachine(src) { return String(src || '').indexOf('phase2') === 0; }

  /* ---------- radif / qafiya detection (ghazal) ---------- */
  function splitWords(line) {
    return String(line || '').trim().split(/\s+/).filter(Boolean);
  }
  function detectRadif(lines) {
    var evens = lines.filter(function (_, i) { return i % 2 === 1; });
    if (evens.length < 2) return '';
    var wordLists = evens.map(splitWords);
    var maxRadif = Math.min(3, Math.min.apply(null,
      wordLists.map(function (w) { return w.length - 1; })));
    for (var n = maxRadif; n >= 1; n--) {
      var suffix = wordLists[0].slice(-n).join(' ');
      var hits = wordLists.filter(function (w) {
        return w.slice(-n).join(' ') === suffix;
      }).length;
      if (hits >= Math.ceil(wordLists.length / 2) && hits >= 2) return suffix;
    }
    return '';
  }
  function qafiyaWordOf(line, radif) {
    var words = splitWords(line);
    if (radif) {
      var rw = splitWords(radif);
      if (words.slice(-rw.length).join(' ') === radif)
        words = words.slice(0, words.length - rw.length);
    }
    return words.length ? words[words.length - 1] : '';
  }

  /* ---------- islaah: ghazal ---------- */
  function costVsPattern(weights, pattern) {
    var n = weights.length, P = pattern.length, cost = 0, i;
    var overlap = Math.min(n, P);
    for (i = 0; i < overlap; i++) {
      if (String(weights[i]) !== pattern.charAt(i) && i !== P - 1) cost += 1;
    }
    if (n > P) cost += Math.max(0, (n - P) - 1) * 2;
    if (P > n) cost += (P - n) * 2;
    return cost;
  }
  function islaahGhazal(PA, dict, text) {
    var lines = String(text || '').split('\n').map(function (l) {
      return l.trim();
    }).filter(Boolean);
    var per = lines.map(function (line) {
      var a = PA.analyzeMisra(line, dict);
      var weights = [];
      a.words.forEach(function (w) {
        w.hijjas.forEach(function (h) { weights.push(h.w); });
      });
      return { line: line, analysis: a, weights: weights,
               matches: PA.matchBahrs(line, dict, { limit: 3 }) };
    });
    /* Chosen bahr: candidate from any line's top matches with the
     * lowest total cost across all lines. */
    var candidates = {};
    per.forEach(function (p) {
      p.matches.forEach(function (m) { candidates[m.pattern] = m; });
    });
    var chosen = null, chosenTotal = Infinity;
    Object.keys(candidates).forEach(function (pat) {
      var total = per.reduce(function (s, p) {
        return s + costVsPattern(p.weights, pat);
      }, 0);
      if (total < chosenTotal) { chosenTotal = total; chosen = candidates[pat]; }
    });
    var radif = detectRadif(lines);
    var qafiyaKeys = lines.map(function (line, i) {
      if (i % 2 === 1 || i === 0) {
        var qw = qafiyaWordOf(line, radif);
        var q = qw ? PA.qafiyaKey(qw) : null;
        return { word: qw, key: q ? q.key : '' };
      }
      return null;
    });
    var baseKey = qafiyaKeys[0] ? qafiyaKeys[0].key : '';
    per.forEach(function (p, i) {
      p.defects = [];
      p.cost = chosen ? costVsPattern(p.weights, chosen.pattern) : 0;
      if (chosen && p.cost > 0)
        p.defects.push({ type: 'wazan',
          text: 'وزن بحر نال نہیں ملدا، فرق ' + p.cost + ' اے۔' });
      p.analysis.words.forEach(function (w) {
        if (w.suspect) p.defects.push({ type: 'suspect',
          text: 'املا مشکوک: «' + w.word + '» — ' +
            ({ 'ra-initial': 'ڑ لفظ دے شروع وچ نہیں آندی',
               'hamza-initial': 'ہمزہ لفظ دے شروع وچ نہیں آندا',
               'bari-ye-initial': 'وڈی ے لفظ دے شروع وچ نہیں آندی'
             }[w.suspect] || 'املا ویکھو') + '۔' });
      });
      if (p.analysis.guessWords)
        p.defects.push({ type: 'guess',
          text: 'اندازے آلے لفظ: ' + p.analysis.words.filter(function (w) {
            return w.guess;
          }).map(function (w) { return w.word; }).join('، ') +
          ' — ایہناں دا وزن لغت وچ نہیں لبھیا۔' });
      if (radif && i % 2 === 1 &&
          splitWords(p.line).slice(-splitWords(radif).length).join(' ') !== radif)
        p.defects.push({ type: 'radif',
          text: 'ردیف «' + radif + '» ایس مصرعے دے اخیر تے نہیں اے۔' });
      var qk = qafiyaKeys[i];
      if (qk && i > 0 && baseKey && qk.key && qk.key !== baseKey)
        p.defects.push({ type: 'qafiya',
          text: 'قافیہ «' + qk.word + '» پہلے قافیے نال نہیں ملدا۔' });
      p.qafiyaWord = qk ? qk.word : '';
    });
    return { lines: per, bahr: chosen, radif: radif,
             defectCount: per.reduce(function (s, p) {
               return s + p.defects.length;
             }, 0) };
  }

  /* ---------- qawafi search ---------- */
  function qawafiSearch(index, PA, query, opts) {
    opts = opts || {};
    var limit = opts.limit || 300;
    var q = String(query || '').trim();
    if (!index || !q) return { total: 0, groups: [], key: '' };
    var entries = [], key = '';
    if (opts.byEnding) {
      var ending = PA.normalize(q);
      Object.keys(index.keys).forEach(function (k) {
        index.keys[k].forEach(function (e) {
          if (PA.normalize(e[0]).slice(-ending.length) === ending)
            entries.push(e);
        });
      });
      key = ending;
    } else {
      var qk = PA.qafiyaKey(q);
      key = qk ? qk.key : '';
      entries = (index.keys[key] || []).slice();
    }
    if (opts.wazan)
      entries = entries.filter(function (e) { return e[1] === opts.wazan; });
    var total = entries.length;
    var byWazan = {};
    entries.slice(0, limit).forEach(function (e) {
      (byWazan[e[1]] = byWazan[e[1]] || []).push(e);
    });
    var groups = Object.keys(byWazan).sort(function (a, b) {
      return a.length - b.length || (a < b ? -1 : 1);
    }).map(function (w) { return { wazan: w, words: byWazan[w] }; });
    return { total: total, shown: Math.min(total, limit),
             groups: groups, key: key };
  }

  /* ---------- lughat search ---------- */
  function lughatSearch(dict, PA, query, limit) {
    limit = limit || 40;
    var q = PA.normalize(String(query || '').trim());
    if (!dict || !q) return [];
    var exact = [], prefix = [], inside = [];
    Object.keys(dict).forEach(function (word) {
      var n = PA.normalize(word);
      if (n === q) exact.push(word);
      else if (n.indexOf(q) === 0) prefix.push(word);
      else if (n.indexOf(q) !== -1) inside.push(word);
    });
    var rank = function (a, b) { return a.length - b.length || (a < b ? -1 : 1); };
    prefix.sort(rank); inside.sort(rank);
    return exact.concat(prefix, inside).slice(0, limit).map(function (word) {
      return { word: word, entry: dict[word] };
    });
  }

  /* ---------- meanings search (اردو پنجابی لغت 1974) ---------- */
  var MARKS_RE = /[ً-ٰٟۖ-ۭ]/g;
  function stripMarks(s) { return String(s || '').replace(MARKS_RE, ''); }
  function meaningSearch(meanings, PA, query, limit) {
    limit = limit || 30;
    var q = stripMarks(PA.normalize(String(query || '').trim()));
    if (!meanings || !meanings.entries || !q) return [];
    var exact = [], prefix = [], inMeaning = [];
    meanings.entries.forEach(function (e) {
      var head = stripMarks(PA.normalize(e[0]));
      var variants = head.split(/[\/،,؛]/).map(function (s) {
        return s.trim();
      });
      if (variants.indexOf(q) !== -1) exact.push(e);
      else if (variants.some(function (v) { return v.indexOf(q) === 0; }))
        prefix.push(e);
      else if (stripMarks(e[2]).indexOf(q) !== -1) inMeaning.push(e);
    });
    return exact.concat(prefix, inMeaning).slice(0, limit).map(
      function (e) {
        return { head: e[0], extra: e[1], meaning: e[2], page: e[3],
                 inMeaningOnly: exact.indexOf(e) === -1 &&
                   prefix.indexOf(e) === -1 };
      });
  }


  /* Glossary (istilahat): easy definitions, data in site/glossary.js
   * generated from tools/build-glossary.py (same source as booklet
   * chapter 17). Search matches term or definition text. */
  function glossarySearch(glossary, q) {
    q = stripMarks(String(q || '').trim());
    var out = [];
    (glossary || []).forEach(function (g) {
      var terms = g.terms.filter(function (t) {
        return !q || stripMarks(t.term).indexOf(q) !== -1 ||
          stripMarks(t.def).indexOf(q) !== -1;
      });
      if (terms.length) out.push({ group: g.group, terms: terms });
    });
    return out;
  }

  var api = { esc: esc, num: num, srcLabel: srcLabel, isMachine: isMachine,
    detectRadif: detectRadif, qafiyaWordOf: qafiyaWordOf,
    costVsPattern: costVsPattern, islaahGhazal: islaahGhazal,
    qawafiSearch: qawafiSearch, lughatSearch: lughatSearch,
    meaningSearch: meaningSearch, stripMarks: stripMarks,
    glossarySearch: glossarySearch,
    VERSION: VERSION };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PA_TOOLS = api;
  if (typeof document === 'undefined') return;

  /* ================= browser UI ================= */
  var $ = function (id) { return document.getElementById(id); };
  var loading = {};
  function loadScript(src) {
    if (loading[src]) return loading[src];
    loading[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error(src)); };
      document.head.appendChild(s);
    });
    return loading[src];
  }
  root.PA_ensureDict = function () {
    if (root.PA_DICT || root.PA_WAZAN_DICT) {
      root.PA_DICT = root.PA_DICT || root.PA_WAZAN_DICT;
      return Promise.resolve(root.PA_DICT);
    }
    return loadScript('../data/wazan-dict.js?v=' + VERSION)
      .then(function () {
        root.PA_DICT = root.PA_DICT || root.PA_WAZAN_DICT;
        return root.PA_DICT;
      });
  };
  root.PA_ensureQawafi = function () {
    if (root.PA_QAWAFI) return Promise.resolve(root.PA_QAWAFI);
    return loadScript('../data/qawafi-index.js?v=' + VERSION)
      .then(function () { return root.PA_QAWAFI; });
  };
  root.PA_ensureMeanings = function () {
    if (root.PA_MEANINGS) return Promise.resolve(root.PA_MEANINGS);
    return loadScript('../data/lughat-meanings.js?v=' + VERSION)
      .then(function () { return root.PA_MEANINGS; })
      .catch(function () { return null; });
  };

  function hijjaBoxesHtml(words) {
    var html = '<div class="hijja-row">';
    words.forEach(function (word) {
      html += '<div class="word-group"><div class="word-boxes">';
      word.hijjas.forEach(function (h) {
        html += '<div class="hijja' + (word.guess ? ' guess' : '') +
          '"><span class="h-text">' + esc(h.text) + '</span>' +
          '<span class="h-w" dir="ltr">' + h.w + '</span></div>';
      });
      html += '</div><span class="word-label' + (word.guess ? ' guess' : '') +
        '">' + esc(word.word) + '</span>' +
        (word.guess ? '<span class="badge">اندازہ</span>' : '') + '</div>';
    });
    return html + '</div>';
  }
  api.hijjaBoxesHtml = hijjaBoxesHtml;

  /* Qafiya + radif card appended under ghazal taqti (site.js calls). */
  api.qafiyaRadifHtml = function (lines) {
    if (!root.PA || lines.length < 2) return '';
    var radif = detectRadif(lines);
    var rows = '';
    lines.forEach(function (line, i) {
      if (i % 2 === 1 || i === 0) {
        var qw = qafiyaWordOf(line, radif);
        var q = qw ? root.PA.qafiyaKey(qw) : null;
        rows += '<div>مصرع ' + num(i + 1) + ': قافیہ «' + esc(qw) + '»' +
          (q ? '، آخری آواز <b>' + esc(q.key.replace(/ə/g, 'َ')) + '</b>' : '') +
          '</div>';
      }
    });
    return '<div class="result-card"><div class="counts">' +
      '<div><b>قافیہ تے ردیف — اندازے نال</b></div>' +
      (radif ? '<div>ردیف: «' + esc(radif) + '»</div>'
             : '<div>ردیف نہیں لبھی، یا غزل غیر مردف اے۔</div>') +
      rows + '</div></div>';
  };

  /* ---------- tool switching ---------- */
  var TOOL_PANELS = { qawafi: 'qawafiPanel', islaah: 'islaahPanel',
                      lughat: 'lughatPanel', istilahat: 'istilahatPanel',
                      lipi: 'lipiPanel' };
  function showTool(name) {
    var isTool = !!TOOL_PANELS[name];
    ['inputPanel', 'results', 'samplesPanel', 'summaryPanel'].forEach(
      function (id) { var el = $(id); if (el) el.hidden = isTool; });
    if (isTool && $('formPanel')) $('formPanel').hidden = true;
    Object.keys(TOOL_PANELS).forEach(function (k) {
      var el = $(TOOL_PANELS[k]);
      if (el) el.hidden = k !== name;
    });
    document.querySelectorAll('.tab').forEach(function (t) {
      var on = t.getAttribute('data-mode') === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.hub-card').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-tool') === name);
    });
  }
  api.showTool = showTool;
  document.querySelectorAll('.hub-card').forEach(function (card) {
    card.addEventListener('click', function () {
      var tool = card.getAttribute('data-tool');
      if (tool === 'ghazal' || tool === 'chhand') {
        showTool(tool);
        var tab = document.querySelector('.tab[data-mode="' + tool + '"]');
        if (tab) tab.click();
      } else {
        showTool(tool);
        var panel = $(TOOL_PANELS[tool]);
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        var inp = panel && panel.querySelector('input,textarea');
        if (inp) inp.focus();
      }
    });
  });
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var mode = tab.getAttribute('data-mode');
      if (TOOL_PANELS[mode]) {
        showTool(mode);
        var panel = $(TOOL_PANELS[mode]);
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        showTool(mode);
      }
    });
  });

  function loadingHtml() {
    return '<p class="empty">ڈیٹا لوڈ ہو رہیا اے، ذرا صبر کرو…</p>';
  }
  function failHtml() {
    return '<p class="empty">ڈیٹا لوڈ نہیں ہویا۔ انٹرنیٹ ویکھ کے مڑ کوشش کرو۔</p>';
  }

  /* ---------- qawafi UI ---------- */
  var qawafiTimer = null;
  function runQawafi() {
    var q = $('qawafiInput').value.trim();
    var out = $('qawafiResults');
    if (!q) { out.innerHTML = ''; return; }
    out.innerHTML = loadingHtml();
    root.PA_ensureQawafi().then(function (index) {
      var res = qawafiSearch(index, root.PA, q, {
        byEnding: $('qawafiByEnding').checked,
        wazan: $('qawafiWazan').value.trim()
      });
      if (!res.total) {
        out.innerHTML = '<p class="empty">ایس قافیے دا کوئی لفظ نہیں لبھیا۔</p>';
        return;
      }
      var html = '<p class="info-line">کل ' + num(res.total) +
        ' لفظ لبھے' + (res.shown < res.total
          ? '، پہلے ' + num(res.shown) + ' وکھائے جا رہے نیں' : '') +
        '۔ مشینی اندراجاں اتے نشان لگا اے۔</p>';
      res.groups.forEach(function (g) {
        html += '<div class="qawafi-group"><div class="qawafi-wazan">وزن ' +
          '<span class="pattern" dir="ltr">' +
          g.wazan.split('').map(function (d) {
            return '<span>' + d + '</span>';
          }).join('') + '</span> — ' + num(g.words.length) + ' لفظ</div>' +
          '<div class="qawafi-words">' + g.words.map(function (e) {
            return '<button type="button" class="qawafi-word" data-word="' +
              esc(e[0]) + '">' + esc(e[0]) +
              (e[2] === 0 ? ' <span class="machine-mark">مشینی</span>' : '') +
              '</button>';
          }).join('') + '</div></div>';
      });
      out.innerHTML = html;
    }).catch(function () { out.innerHTML = failHtml(); });
  }
  ['qawafiInput', 'qawafiWazan'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', function () {
      clearTimeout(qawafiTimer);
      qawafiTimer = setTimeout(runQawafi, 300);
    });
  });
  if ($('qawafiByEnding'))
    $('qawafiByEnding').addEventListener('change', runQawafi);
  if ($('qawafiBtn')) $('qawafiBtn').addEventListener('click', runQawafi);
  if ($('qawafiResults')) $('qawafiResults').addEventListener('click',
    function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.qawafi-word') : null;
      if (!btn) return;
      showTool('lughat');
      $('lughatInput').value = btn.getAttribute('data-word');
      runLughat();
    });

  /* ---------- lughat UI ---------- */
  var lughatTimer = null;
  function lughatCardHtml(item) {
    var e = item.entry;
    var a = root.PA.analyzeWord(item.word, root.PA_DICT);
    var html = '<div class="result-card lughat-card">' +
      '<p class="misra-text">' + esc(item.word) +
      (e.form && e.form !== item.word
        ? ' <span class="lughat-form">(' + esc(e.form) + ')</span>' : '') +
      '</p>' + hijjaBoxesHtml([a]) +
      '<div class="counts"><div>وزن: ' +
      (e.w || []).map(function (w) {
        return '<span class="pattern" dir="ltr">' +
          String(w).split('').map(function (d) {
            return '<span>' + d + '</span>';
          }).join('') + '</span>';
      }).join(' یا ') + '</div>' +
      '<div>ماخذ: ' + esc(srcLabel(e.src, e.conf)) + '</div>';
    if (e.alt && e.alt.length)
      html += '<div>ہور پڑھتاں: ' + e.alt.map(function (alt) {
        return esc(alt.form || '') + ' (' + esc(alt.w) + ')';
      }).join('، ') + '</div>';
    if (e.note) html += '<div class="note small">' + esc(e.note) + '</div>';
    html += '<div><button type="button" class="ghost-btn lughat-qawafi" ' +
      'data-word="' + esc(item.word) + '">ایس دے قوافی ویکھو</button></div>' +
      '</div></div>';
    return html;
  }
  function meaningCardHtml(m) {
    return '<div class="result-card lughat-card meaning-card">' +
      '<p class="misra-text">' + esc(m.head) + '</p>' +
      '<div class="counts">' +
      (m.extra ? '<div class="note small">' + esc(m.extra) + '</div>' : '') +
      '<div><b>معنی (پنجابی):</b> ' + esc(m.meaning) + '</div>' +
      '<div class="note small">ماخذ: اردو پنجابی لغت، ارشاد احمد، ' +
      'مرکزی اردو بورڈ لاہور، 1974، صفحہ ' + num(m.page) +
      '۔ OCR نال کڈھیا اے، غلطی ممکن اے۔' +
      (m.inMeaningOnly ? ' ایہہ لفظ معنی وچ لبھیا اے۔' : '') +
      '</div></div></div>';
  }
  function runLughat() {
    var q = $('lughatInput').value.trim();
    var out = $('lughatResults');
    if (!q) { out.innerHTML = ''; return; }
    out.innerHTML = loadingHtml();
    Promise.all([root.PA_ensureDict(), root.PA_ensureMeanings()])
      .then(function (both) {
        var dict = both[0], meanings = both[1];
        var countEl = $('lughatCount');
        if (countEl) countEl.textContent = Object.keys(dict).length;
        var items = lughatSearch(dict, root.PA, q, 20);
        var means = meanings ? meaningSearch(meanings, root.PA, q, 20) : [];
        var html = items.map(lughatCardHtml).join('');
        if (means.length)
          html += '<h3 class="lughat-meanings-head">اردو پنجابی لغت 1974 ' +
            'وچوں معنی</h3>' + means.map(meaningCardHtml).join('');
        out.innerHTML = html ||
          '<p class="empty">ایہہ لفظ لغت وچ نہیں لبھیا۔ ہجے ویکھ کے مڑ لکھو۔</p>';
      }).catch(function () { out.innerHTML = failHtml(); });
  }
  if ($('lughatInput')) $('lughatInput').addEventListener('input', function () {
    clearTimeout(lughatTimer);
    lughatTimer = setTimeout(runLughat, 300);
  });
  if ($('lughatBtn')) $('lughatBtn').addEventListener('click', runLughat);
  if ($('lughatResults')) $('lughatResults').addEventListener('click',
    function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.lughat-qawafi') : null;
      if (!btn) return;
      showTool('qawafi');
      $('qawafiInput').value = btn.getAttribute('data-word');
      $('qawafiByEnding').checked = false;
      runQawafi();
    });

  /* ---------- islaah UI ---------- */
  function islaahFormOptions() {
    var sel = $('islaahForm');
    if (!sel || !root.PA) return;
    sel.innerHTML = '<option value="ghazal">غزل (بحر)</option>' +
      root.PA.FORMS.map(function (f) {
        return '<option value="' + esc(f.id) + '">چھند: ' +
          esc(f.name) + '</option>';
      }).join('');
  }
  islaahFormOptions();
  function defectsHtml(defects) {
    if (!defects.length)
      return '<div class="fit-exact">ایس مصرعے وچ کوئی عیب نہیں لبھیا۔</div>';
    return defects.map(function (d) {
      return '<div class="defect">• ' + esc(d.text) + '</div>';
    }).join('');
  }
  function runIslaah() {
    var text = $('islaahInput').value;
    var out = $('islaahResults');
    if (!text.trim()) { out.innerHTML = ''; return; }
    out.innerHTML = loadingHtml();
    root.PA_ensureDict().then(function (dict) {
      var formId = $('islaahForm').value;
      var html = '';
      if (formId === 'ghazal') {
        var res = islaahGhazal(root.PA, dict, text);
        html += '<div class="result-card"><div class="counts">' +
          '<div><b>اصلاح دا خلاصہ</b></div>' +
          (res.bahr ? '<div>بحر: <span class="bahr-name">' +
            esc(res.bahr.name) + '</span> ' +
            esc((res.bahr.afaail || []).join(' ')) + '</div>' : '') +
          '<div>ردیف: ' + (res.radif ? '«' + esc(res.radif) + '»'
            : 'نہیں لبھی') + '</div>' +
          '<div>' + (res.defectCount
            ? 'کل ' + num(res.defectCount) + ' گلّاں ویکھن والیاں نیں۔'
            : '<span class="fit-exact">کوئی عیب نہیں لبھیا۔</span>') +
          '</div></div></div>';
        res.lines.forEach(function (p, i) {
          html += '<div class="result-card"><p class="misra-text">' +
            num(i + 1) + '. ' + esc(p.line) + '</p>' +
            hijjaBoxesHtml(p.analysis.words) +
            '<div class="counts">' + defectsHtml(p.defects) + '</div></div>';
        });
      } else {
        var form = root.PA.FORMS.filter(function (f) {
          return f.id === formId;
        })[0];
        var cres = root.PA.checkForm(text, formId, dict);
        var lines = text.split('\n').map(function (l) {
          return l.trim();
        }).filter(Boolean);
        var totalDefects = 0;
        var cards = cres.lines.map(function (r, i) {
          var defects = [];
          if (r.status === 'off' || r.difference)
            defects.push({ text: 'گنتی معیاری تول نال نہیں ملدی، کل ' +
              r.total + ' ماترے نیں۔' });
          if (r.bisram && r.bisram.checks) r.bisram.checks.forEach(
            function (c) {
              if (c.shikast) defects.push({ text: 'شکستِ ناروا: وسرام لفظ «' +
                c.shikast.word + '» دے وچکار پیندا اے۔' });
              else if (!c.exact) defects.push({ text: 'وسرام ' + c.target +
                ' ماترے اتے لفظ دی حد نہیں ملی۔' });
            });
          if (r.chaal) r.chaal.forEach(function (c) {
            if (!c.ok) defects.push({ text: 'چال پوری نہیں: ' + c.matra +
              'واں ماترا لگھو ہونا چاہیدا سی۔' });
          });
          if (r.ending && !r.ending.ok)
            defects.push({ text: 'آخر دی چال پوری نہیں۔' });
          if (r.guessWords)
            defects.push({ text: 'اندازے آلے لفظ: ' + r.words.filter(
              function (w) { return w.guess; }).map(function (w) {
                return w.word; }).join('، ') + '۔' });
          totalDefects += defects.length;
          return '<div class="result-card"><p class="misra-text">' +
            num(i + 1) + '. ' + esc(lines[i] || '') + '</p>' +
            (form.varnik ? '' : hijjaBoxesHtml(r.words)) +
            '<div class="counts"><div>کل ماترا: ' + num(r.total) +
            '</div>' + defectsHtml(defects) + '</div></div>';
        }).join('');
        if (cres.qafiya && cres.qafiya.pairs)
          cres.qafiya.pairs.forEach(function (pr) {
            if (!pr.match) totalDefects++;
          });
        html += '<div class="result-card"><div class="counts">' +
          '<div><b>اصلاح دا خلاصہ — ' + esc(form.name) + '</b></div>' +
          '<div>' + (totalDefects
            ? 'کل ' + num(totalDefects) + ' گلّاں ویکھن والیاں نیں۔'
            : '<span class="fit-exact">کوئی عیب نہیں لبھیا۔</span>') +
          '</div></div></div>' + cards;
        if (cres.qafiya && cres.qafiya.pairs.length) {
          html += '<div class="result-card"><div class="counts">' +
            '<div><b>قافیہ — اندازے نال</b></div>' +
            cres.qafiya.pairs.map(function (pr) {
              return '<div>سطر ' + num(pr.a + 1) + ' «' + esc(pr.wordA) +
                '» تے سطر ' + num(pr.b + 1) + ' «' + esc(pr.wordB) +
                '» — ' + (pr.match
                  ? '<span class="fit-exact">قافیہ ملدا اے</span>'
                  : '<span class="fit-diff">قافیہ نہیں ملدا</span>') + '</div>';
            }).join('') + '</div></div>';
        }
      }
      html += '<p class="note small">ایہہ جانچ انجن دی اے، حتمی اصلاح نہیں۔ ' +
        'اندازے آلے لفظاں دا وزن غلط وی ہو سکدا اے۔</p>';
      out.innerHTML = html;
    }).catch(function () { out.innerHTML = failHtml(); });
  }
  if ($('islaahBtn')) $('islaahBtn').addEventListener('click', runIslaah);
  /* Load a complete kalam (samples card) into islaah and run it, so
   * every misra's wazan boxes are visible at once. */
  api.openIslaah = function (text, formId) {
    showTool('islaah');
    var sel = $('islaahForm');
    if (sel && formId) {
      var ok = Array.prototype.some.call(sel.options, function (o) {
        return o.value === formId;
      });
      sel.value = ok ? formId : 'ghazal';
    }
    $('islaahInput').value = text;
    runIslaah();
    var panel = $('islaahPanel');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ---------- istilahat (glossary) UI ---------- */
  function renderGlossary() {
    var out = $('istilahatResults');
    if (!out) return;
    var q = $('istilahatInput') ? $('istilahatInput').value : '';
    var groups = glossarySearch(root.PA_GLOSSARY || [], q);
    if (!groups.length) {
      out.innerHTML = '<p class="empty">ایہہ اصطلاح نہیں لبھی۔ ہور لفظ لکھ کے ویکھو۔</p>';
      return;
    }
    out.innerHTML = groups.map(function (g) {
      return '<div class="glossary-group" dir="rtl"><h3>' + esc(g.group) + '</h3>' +
        g.terms.map(function (t) {
          return '<div class="glossary-term" dir="rtl"><b>' + esc(t.term) +
            '</b><span dir="rtl">' + esc(t.def) + '</span></div>';
        }).join('') + '</div>';
    }).join('');
  }
  if ($('istilahatInput')) {
    $('istilahatInput').addEventListener('input', renderGlossary);
    renderGlossary();
  }
})(typeof window !== 'undefined' ? window : globalThis);
