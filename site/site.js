/* Punjabi Aruuz testing site (Phase 3). Plain JS, no framework, file:// safe.
 * Engine: global PA (../engine/punjabi-aruuz.js).
 * Data globals may be absent: window.PA_DICT, window.PA_CORPUS,
 * window.PA_CORPUS_SUMMARY — every use is guarded; guess-only still works.
 * Guessed wazan is always marked; nothing here is labelled verified. */
(function () {
  'use strict';

  var dict = window.PA_DICT || window.PA_WAZAN_DICT || undefined;
  var dictLoading = false;
  /* Dictionary (6.8 MB) loads lazily on first analysis so the home
   * page stays light; single-file build inlines it, then no load. */
  function ensureDictThenRender() {
    if (dict || dictLoading || !window.PA_ensureDict) return;
    dictLoading = true;
    results.innerHTML = '<p class="empty">لغت لوڈ ہو رہی اے، ذرا صبر کرو…</p>';
    window.PA_ensureDict().then(function (d) {
      dict = d; dictLoading = false; render();
    }).catch(function () {
      dictLoading = false;
      results.innerHTML = '<p class="empty">لغت لوڈ نہیں ہوئی۔ انٹرنیٹ ویکھ کے مڑ کوشش کرو۔</p>';
    });
  }
  var corpus = Array.isArray(window.PA_CORPUS) ? window.PA_CORPUS : null;
  var summary = (typeof window.PA_CORPUS_SUMMARY === 'object' && window.PA_CORPUS_SUMMARY)
    ? window.PA_CORPUS_SUMMARY : null;

  var state = {
    mode: 'ghazal',
    form: 'dohra',        // selected chhand form id (PA.FORMS)
    text: '',
    overrides: {},        // "lineIdx:flatHijjaIdx" -> 1|2 (user-set weights)
    sampleForm: '',       // '' = all forms
    sampleShown: 12
  };

  var $ = function (id) { return document.getElementById(id); };
  var input = $('misraInput'), results = $('results'), resetBtn = $('resetBtn');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function num(n) { return '<b dir="ltr">' + esc(n) + '</b>'; }
  function patternHtml(pattern) {
    // Spoken order, left-to-right: same digit sequence as the hijja boxes
    // read in spoken order (user defect report, 27 Dec 2026).
    return '<span class="pattern" dir="ltr">' +
      String(pattern).split('').map(function (d) {
        return '<span>' + esc(d) + '</span>';
      }).join('') + '</span>';
  }

  /* ---------- theme ---------- */
  var themeBtn = $('themeBtn');
  function applyTheme(t) {
    if (t) document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    themeBtn.textContent = (t === 'dark' ||
      (!t && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches))
      ? '☀' : '☾';
  }
  try { applyTheme(localStorage.getItem('pa-theme') || ''); }
  catch (e) { applyTheme(''); }
  themeBtn.addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    var isDark = cur === 'dark' ||
      (!cur && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var next = isDark ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('pa-theme', next); } catch (e) { /* file:// */ }
  });

  /* ---------- per-line analysis with overrides ---------- */
  function analyzeLine(line, lineIdx) {
    var misra = PA.analyzeMisra(line, dict);
    var flat = [];   // {text, w, origW, wordIdx, guess, userSet}
    misra.words.forEach(function (word, wi) {
      word.hijjas.forEach(function (h) {
        var key = lineIdx + ':' + flat.length;
        var ov = state.overrides[key];
        flat.push({
          text: h.text, origW: h.w, w: ov || h.w,
          wordIdx: wi, guess: !!word.guess, userSet: !!ov
        });
      });
    });
    return { misra: misra, words: misra.words, flat: flat,
             guessWords: misra.guessWords,
             hasOverrides: flat.some(function (h) { return h.userSet; }) };
  }

  /* Local bahr matching on current (possibly user-set) weights.
   * Engine has no override API, so when the user changed a hijja we match
   * the displayed primary weights against PA.BAHRS patterns directly:
   * cost = digit mismatches, final hijja free, one extra final hijja free,
   * other length differences cost 2 per hijja (same rules as engine). */
  function matchWithWeights(weights, limit) {
    var n = weights.length;
    var out = PA.BAHRS.map(function (bahr) {
      var p = bahr.pattern, P = p.length, cost = 0, i;
      var overlap = Math.min(n, P);
      for (i = 0; i < overlap; i++) {
        if (String(weights[i]) !== p.charAt(i) && i !== P - 1) cost += 1;
      }
      if (n > P) cost += Math.max(0, (n - P) - 1) * 2;
      if (P > n) cost += (P - n) * 2;
      return { name: bahr.name, afaail: bahr.afaail, pattern: p,
               cost: cost, exact: cost === 0 };
    });
    out.sort(function (a, b) {
      return a.cost - b.cost ||
        Math.abs(a.pattern.length - n) - Math.abs(b.pattern.length - n) ||
        (a.name < b.name ? -1 : 1);
    });
    return out.slice(0, limit);
  }

  /* ---------- hijja boxes ---------- */
  function hijjaRowHtml(a, lineIdx, splitAfter) {
    var html = '<div class="hijja-row">';
    var flatIdx = 0;
    a.words.forEach(function (word, wi) {
      html += '<div class="word-group"><div class="word-boxes">';
      word.hijjas.forEach(function () {
        var h = a.flat[flatIdx];
        html += '<button type="button" class="hijja' +
          (h.guess ? ' guess' : '') + (h.userSet ? ' user-set' : '') +
          '" data-line="' + lineIdx + '" data-flat="' + flatIdx +
          '" title="وزن بدلنے کے لیے کلک کریں">' +
          '<span class="h-text">' + esc(h.text) + '</span>' +
          '<span class="h-w" dir="ltr">' + h.w + '</span></button>';
        flatIdx++;
        if (splitAfter && flatIdx === splitAfter)
          html += '<span class="split-mark" title="تقسیم کا مقام">|</span>';
      });
      html += '</div><span class="word-label' + (word.guess ? ' guess' : '') + '">' +
        esc(word.word) + '</span>';
      if (word.guess) html += '<span class="badge">اندازہ</span>';
      if (word.suspect) {
        var suspectText = {
          'ra-initial': 'املا مشکوک: ڑ لفظ کے شروع میں نہیں آتی',
          'hamza-initial': 'املا مشکوک: ہمزہ لفظ کے شروع میں نہیں آتا',
          'bari-ye-initial': 'املا مشکوک: بڑی ے لفظ کے شروع میں نہیں آتی'
        }[word.suspect] || 'املا مشکوک';
        html += '<span class="badge">' + suspectText + '</span>';
      }
      html += '</div>';
    });
    return html + '</div>';
  }

  function fitHtml(cost) {
    return cost === 0
      ? '<span class="fit-exact">مکمل مطابقت</span>'
      : '<span class="fit-diff">فرق: ' + num(cost) + '</span>';
  }

  /* ---------- mode renderers ---------- */
  function ghazalHtml(line, lineIdx) {
    var a = analyzeLine(line, lineIdx);
    if (!a.flat.length) return '';
    var matches = a.hasOverrides
      ? matchWithWeights(a.flat.map(function (h) { return h.w; }), 4)
      : PA.matchBahrs(line, dict, { limit: 4 });
    var html = '<div class="result-card"><p class="misra-text">' + esc(line);
    if (a.guessWords)
      html += ' <span class="guess-count">— اندازے والے الفاظ: ' +
        num(a.guessWords) + '</span>';
    html += '</p>' + hijjaRowHtml(a, lineIdx, 0);
    if (matches.length) {
      var b = matches[0];
      html += '<div class="bahr-best"><span class="bahr-name">' + esc(b.name) +
        '</span> <span class="afaail">' + esc((b.afaail || []).join(' ')) + '</span><br>' +
        'وزن: ' + patternHtml(b.pattern) + ' &nbsp; ' + fitHtml(b.cost) + '</div>';
      if (matches.length > 1) {
        html += '<div class="bahr-others">دوسری قریبی بحریں:';
        matches.slice(1).forEach(function (m) {
          html += '<div>' + esc(m.name) + ' — ' + fitHtml(m.cost) + '</div>';
        });
        html += '</div>';
      }
    }
    if (a.hasOverrides)
      html += '<p class="override-note">آپ کی تبدیلی شامل ہے؛ ملان موجودہ ہجوں کے وزن پر ہے۔</p>';
    return html + '</div>';
  }

  /* Chhand (matra) mode: form selector over PA.FORMS, per-line check
   * via PA.checkForm. User-toggled weights are passed back into the
   * engine so counts/bisram/chaal follow the displayed boxes. */
  function formLabel(f) {
    var count = f.charanTargets ? '16/16/16/12-16'
      : f.bisram ? f.bisram[0] + ' + ' + f.bisram[1]
      : String(f.total);
    return f.name + ' (' + count + ')';
  }
  function formCountLabel(f) {
    if (f.composite) return '6';
    if (f.shapeOnly) return 'صورت';
    if (f.varnik) return f.targets.join('/');
    if (f.charanTargets) return '16/16/16/12-16';
    if (f.targets) return f.targets.join('/');
    if (f.bisram) return f.bisram[0] + '+' + f.bisram[1];
    return String(f.total);
  }
  function renderFormList() {
    var list = $('formList');
    if (typeof PA === 'undefined' || !PA.FORMS) { list.innerHTML = ''; return; }
    var groups = [['matra', 'ماترا والے چھند'], ['varnik', 'ورنک چھند'],
                  ['composite', 'مرکب چھند']];
    list.innerHTML = groups.map(function (g) {
      var chips = PA.FORMS.filter(function (f) {
        return (f.group || 'matra') === g[0];
      }).map(function (f) {
        return '<button type="button" class="chip' +
          (state.form === f.id ? ' active' : '') + '" data-form="' +
          esc(f.id) + '">' + esc(f.name) + ' <span dir="ltr">' +
          esc(formCountLabel(f)) + '</span></button>';
      }).join('');
      return '<div class="form-group"><span class="form-group-name">' +
        g[1] + '</span><div class="filters">' + chips + '</div></div>';
    }).join('');
    var form = PA.FORMS.filter(function (f) { return f.id === state.form; })[0];
    $('formNote').textContent = form ? form.note : '';
  }
  $('formList').addEventListener('click', function (ev) {
    var chip = ev.target.closest ? ev.target.closest('.chip') : null;
    if (!chip) return;
    state.form = chip.getAttribute('data-form') || 'dohra';
    renderFormList();
    render();
  });

  function statusHtml(r, form) {
    if (r.status === 'standard')
      return '<span class="fit-exact">معیاری تول پورا ہے</span>';
    if (r.status === 'liberty')
      return '<span class="fit-exact">شاعر کی کھُلھ کے اندر ہے</span>';
    if (r.status === 'per-source') {
      if (form && form.shapeOnly)
        return 'صرف صورت دکھائی گئی ہے، غلط کا حکم نہیں';
      return 'اس ماخذ کے مطابق تول ' +
        num(r.target != null ? r.target : (form ? form.total : 12)) +
        ' ہے — یہ صرف معلومات ہے، غلط کا حکم نہیں';
    }
    return '<span class="fit-diff">فرق: ' +
      num((r.difference > 0 ? '+' : '') + r.difference) + '</span>';
  }

  /* Varnik forms (kabit/savaiya/korra): letters counted, not matra.
   * Word boxes show the varn count; no weight toggling, no guess. */
  function varnikHtml(line, r, form) {
    var html = '<div class="result-card"><p class="misra-text">' +
      esc(line) + '</p><div class="hijja-row">';
    r.words.forEach(function (w) {
      html += '<div class="word-group"><div class="word-boxes">' +
        '<div class="hijja"><span class="h-text">' + esc(w.word) +
        '</span><span class="h-w" dir="ltr">' + w.count +
        '</span></div></div></div>';
    });
    html += '</div><div class="counts"><div>' + esc(form.name) +
      ' — کل ورن: ' + num(r.total) + '، معیاری تول: ' +
      num(r.targets.join(' / ')) + ' ورن — ' + statusHtml(r, form) +
      '</div>';
    r.bisram.checks.forEach(function (c) {
      if (c.exact) {
        html += '<div>وسرام ' + num(c.target) +
          ' ورن پر ہے، لفظ کی حد پر۔</div>';
      } else if (c.shikast) {
        html += '<div class="fit-diff">شکستِ ناروا: وسرام ' +
          num(c.target) + ' ورن پر لفظ «' + esc(c.shikast.word) +
          '» کے بیچ میں پڑتا ہے۔</div>';
      } else {
        html += '<div>وسرام ' + num(c.target) +
          ' ورن پر لفظ کی حد نہیں ملی؛ قریب ترین حد ' +
          num(c.nearest ? c.nearest.at : 0) + ' ورن پر ہے۔</div>';
      }
    });
    if (form.id === 'kabit' && r.bisram.at16)
      html += '<div>16 ورن پر بھی لفظ کی حد ہے، یعنی دو وسرام والی ' +
        'صورت (16 + آخر) بھی بنتی ہے۔</div>';
    return html + '</div></div>';
  }

  function chhandLineHtml(line, lineIdx, r, form, hasOverrides) {
    if (form.varnik) return varnikHtml(line, r, form);
    var flat = r.hijjas.map(function (h, i) {
      var ov = state.overrides[lineIdx + ':' + i];
      return { text: h.text, origW: h.origW, w: ov || h.w,
               wordIdx: h.word, guess: !!h.guess, userSet: !!ov };
    });
    var a = { words: r.words, flat: flat, guessWords: r.guessWords };
    var markAt = r.bisram && r.bisram.exact ? r.bisram.splitAfter : 0;
    var html = '<div class="result-card"><p class="misra-text">' + esc(line);
    if (r.guessWords)
      html += ' <span class="guess-count">— اندازے والے الفاظ: ' +
        num(r.guessWords) + '</span>';
    html += '</p>' + hijjaRowHtml(a, lineIdx, markAt);
    var range = '';
    if (!hasOverrides && r.minTotal !== r.maxTotal)
      range = ' — ممکنہ حد: ' + num(r.minTotal + ' – ' + r.maxTotal);
    html += '<div class="counts"><div>' +
      esc(r.subFormName || form.name) +
      ' — کل ماترا: ' + num(r.total) + range +
      (r.target != null ? '، معیاری تول: ' +
        num(r.targets ? r.targets.join(' / ') : r.target) : '') +
      ' — ' + statusHtml(r, form) + '</div>';
    if (r.bisram) {
      var checks = r.bisram.checks || [r.bisram];
      checks.forEach(function (c) {
        if (c.exact) {
          html += '<div>وسرام ' + num(c.target) +
            ' ماترے پر ہے، لفظ کی حد پر۔</div>';
        } else {
          html += '<div>وسرام ' + num(c.target) +
            ' ماترے پر لفظ کی حد نہیں ملی؛ قریب ترین حد ' +
            num(c.nearest ? c.nearest.at : 0) + ' پر ہے۔</div>';
        }
        if (c.shikast) {
          html += '<div class="fit-diff">شکستِ ناروا: وسرام لفظ «' +
            esc(c.shikast.word) + '» کے بیچ میں پڑتا ہے۔</div>';
        }
      });
    }
    if (r.chaal) {
      r.chaal.forEach(function (c) {
        html += '<div>چال: ' + num(c.matra) + 'واں ماترا لگھو (' +
          num(c.target) + ') ہونا چاہیے، موجود ' +
          num(c.actual == null ? '—' : c.actual) + ' — ' +
          (c.ok ? '<span class="fit-exact">چال پوری ہے</span>'
                : '<span class="fit-diff">چال پوری نہیں</span>') +
          '</div>';
      });
    }
    if (r.ending) {
      html += '<div>آخر کی چال: مطلوب ' +
        num(r.ending.target.join('، ')) + '، موجود ' +
        num(r.ending.actual.join('، ')) + ' — ' +
        (r.ending.ok ? '<span class="fit-exact">چال پوری ہے</span>'
                     : '<span class="fit-diff">چال پوری نہیں</span>') +
        '</div>';
    }
    html += '</div>';
    if (r.fitted)
      html += '<p class="override-note">یہ گنتی چھلھ والی پڑھت سے بنی ہے: اخیر کی آوازیں گانے میں چھوٹی پڑھی گئی ہیں۔</p>';
    if (hasOverrides)
      html += '<p class="override-note">آپ کی تبدیلی شامل ہے؛ گنتی موجودہ ہجوں کے وزن پر ہے۔</p>';
    return html + '</div>';
  }

  /* Qafiya (tukant) heuristic display — labelled as an estimate of
   * the rhyme ending, not classical qafiya science. */
  function qafiyaHtml(res) {
    if (!res.qafiya || !res.qafiya.pairs.length) return '';
    var html = '<div class="result-card"><div class="counts">' +
      '<div><b>قافیہ (تکانت) — اندازے سے</b></div>' +
      '<div class="note small">آخری لفظ کی آواز کے آخری حصے کا ملان ' +
      'ہے؛ یہ قافیے کی مکمل علمی جانچ نہیں۔</div>';
    res.qafiya.pairs.forEach(function (pr) {
      html += '<div>سطر ' + num(pr.a + 1) + ' «' + esc(pr.wordA) +
        '» اور سطر ' + num(pr.b + 1) + ' «' + esc(pr.wordB) + '» — ' +
        (pr.match ? '<span class="fit-exact">قافیہ ملتا ہے</span>'
          : pr.near ? 'آخری حرف ملتا ہے، آواز پوری نہیں ملتی'
          : '<span class="fit-diff">قافیہ نہیں ملتا</span>') + '</div>';
    });
    return html + '</div></div>';
  }

  function shapeHtml(res) {
    if (!res.shape) return '';
    var sh = res.shape, html = '<div class="result-card"><div class="counts">' +
      '<div><b>صورت کی جانچ — صرف معلومات</b></div>';
    if (res.form.id === 'mahiya') {
      html += '<div>تکوں کی گنتی: ' +
        sh.totals.map(function (t) { return num(t); }).join('، ') + '</div>';
      if (sh.middleShorter != null)
        html += '<div>بیچ والی تک ' +
          (sh.middleShorter ? 'چھوٹی ہے' : 'چھوٹی نہیں ہے') +
          '؛ پہلی اور تیسری تک ' +
          (sh.outerNearEqual ? 'قریب قریب برابر ہیں' : 'برابر نہیں ہیں') +
          '۔</div>';
    } else if (res.form.id === 'boli') {
      html += '<div>ٹپے: ' + num(sh.tappas) + ' — ' +
        (sh.kind === 'short' ? 'چھوٹی بولی کی صورت (2 سے 4 ٹپے)'
          : sh.kind === 'long' ? 'لمبی بولی کی صورت (5 یا زیادہ ٹپے)'
          : 'ایک ہی ٹپا ہے') + '۔</div>';
    }
    return html + '</div></div>';
  }

  function compositeHtml(res) {
    if (!res.composite) return '';
    var c = res.composite;
    var html = '<div class="result-card"><div class="counts">' +
      '<div><b>مرکب صورت</b></div>';
    if (c.chainTail != null) {
      html += '<div>دوہڑے کا آخری ٹکڑا: «' + esc(c.chainTail || '—') +
        '»؛ رولے کا پہلا ٹکڑا: «' + esc(c.chainHead || '—') + '» — ' +
        (c.chainMatch ? '<span class="fit-exact">زنجیر ملتی ہے</span>'
          : 'زنجیر نہیں ملتی') + '</div>';
      html += '<div>پہلا لفظ «' + esc(c.firstWord) + '»، آخری لفظ «' +
        esc(c.lastWord) + '» — ' +
        (c.firstLastMatch ? '<span class="fit-exact">ایک جیسے ہیں</span>'
          : 'ایک جیسے نہیں ہیں') + '</div>';
    }
    return html + '</div></div>';
  }

  function chhandRender(lines) {
    var form = PA.FORMS.filter(function (f) {
      return f.id === state.form;
    })[0];
    var text = lines.join('\n');
    var res = PA.checkForm(text, state.form, dict);
    if (!res) return '';
    var hasOverrides = Object.keys(state.overrides).length > 0;
    if (hasOverrides && !form.varnik) {
      var weightsByLine = {};
      res.lines.forEach(function (r, li) {
        weightsByLine[li] = r.hijjas.map(function (h, i) {
          return state.overrides[li + ':' + i] || h.w;
        });
      });
      res = PA.checkForm(text, state.form, dict,
                         { weightsByLine: weightsByLine });
    }
    var head = '';
    if (form && form.misras && lines.length !== form.misras)
      head = '<p class="info-line">' + esc(form.name) + ' میں ' +
        num(form.misras) + ' مصرعے/تکیں ہوتی ہیں؛ آپ نے ' +
        num(lines.length) + ' سطریں لکھی ہیں۔ ہر سطر الگ جانچی گئی ہے۔</p>';
    return head + res.lines.map(function (r, li) {
      return chhandLineHtml(lines[li], li, r, form, hasOverrides);
    }).join('') + qafiyaHtml(res) + shapeHtml(res) + compositeHtml(res);
  }

  /* ---------- main render ---------- */
  function render() {
    var lines = state.text.split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0; });
    resetBtn.hidden = Object.keys(state.overrides).length === 0;
    if (typeof PA === 'undefined') {
      results.innerHTML = '<p class="empty">انجن لوڈ نہیں ہوا۔ فائلیں اسی ترتیب میں رکھیں۔</p>';
      return;
    }
    if (!lines.length) {
      results.innerHTML = '<p class="empty">مصرع لکھو یا ہیٹھاں توں مثالی مصرع چنو۔</p>';
      return;
    }
    if (!dict && window.PA_ensureDict) { ensureDictThenRender(); return; }
    if (state.mode === 'chhand') {
      results.innerHTML = chhandRender(lines);
      return;
    }
    results.innerHTML = lines.map(ghazalHtml).join('') +
      (window.PA_TOOLS && window.PA_TOOLS.qafiyaRadifHtml
        ? window.PA_TOOLS.qafiyaRadifHtml(lines) : '');
  }

  var debounce = null;
  input.addEventListener('input', function () {
    clearTimeout(debounce);
    debounce = setTimeout(function () {
      if (input.value !== state.text) state.overrides = {};
      state.text = input.value;
      render();
    }, 250);
  });
  $('analyzeBtn').addEventListener('click', function () {
    if (input.value !== state.text) state.overrides = {};
    state.text = input.value;
    render();
  });
  resetBtn.addEventListener('click', function () {
    state.overrides = {};
    render();
  });

  /* Hijja click: toggle 1<->2, re-run matching/counts with the override. */
  results.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('.hijja') : null;
    if (!btn) return;
    var lineIdx = Number(btn.getAttribute('data-line'));
    var flatIdx = Number(btn.getAttribute('data-flat'));
    var lines = state.text.split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0; });
    if (!lines[lineIdx]) return;
    var a = analyzeLine(lines[lineIdx], lineIdx);
    var h = a.flat[flatIdx];
    if (!h) return;
    var key = lineIdx + ':' + flatIdx;
    var flipped = h.w === 1 ? 2 : 1;
    if (flipped === h.origW) delete state.overrides[key];
    else state.overrides[key] = flipped;
    render();
  });

  /* ---------- tabs ---------- */
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var mode = tab.getAttribute('data-mode');
      if (mode !== 'ghazal' && mode !== 'chhand') return; /* tools.js */
      state.mode = mode;
      document.querySelectorAll('.tab').forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      $('legend').style.display = state.mode === 'ghazal' ? '' : 'none';
      $('formPanel').hidden = state.mode !== 'chhand';
      if (state.mode === 'chhand') renderFormList();
      render();
    });
  });

  /* ---------- Urdu names (no English form/poet labels in the UI) ---------- */
  var FORM_UR = {
    'dohra': 'دوہرا', 'kafi': 'کافی', 'bait': 'بیت',
    'mahiya/tappa': 'ماہیا/ٹپا', 'mahiya': 'ماہیا', 'tappa': 'ٹپا',
    'si-harfi': 'سی حرفی', 'barah-mah': 'بارہ ماہ', 'shalok': 'شلوک',
    'ghazal': 'غزل'
  };
  var POET_UR = {
    'Baba Farid': 'بابا فرید', 'Bulleh Shah': 'بلھے شاہ',
    'Shah Hussain': 'شاہ حسین', 'Sultan Bahu': 'سلطان باہو',
    'Waris Shah': 'وارث شاہ', 'Hashim Shah': 'ہاشم شاہ',
    'Fard Faqir': 'فرد فقیر', 'Shah Murad': 'شاہ مراد',
    'Traditional (no known author)': 'روایتی'
  };
  var WORK_UR = {
    'Baba Farid': 'شلوک بابا فرید (گرو گرنتھ صاحب)',
    'Bulleh Shah': 'کافیان بلھے شاہ',
    'Shah Hussain': 'کافیان شاہ حسین',
    'Sultan Bahu': 'ابیات سلطان باہو',
    'Waris Shah': 'ہیر وارث شاہ'
  };
  function formUr(f) { return FORM_UR[f] || f || ''; }
  function poetUr(p) { return POET_UR[p] || p || ''; }
  /* One short Urdu credit line. punjabii.net's condition is naming the
   * printed source named on its page; that name is kept (work + the
   * Wikisource/punjabi-kavita source), the English boilerplate is not
   * shown. Full source data stays in data/corpus.json. */
  function shortCredit(c) {
    var src = String(c.source || ''), work = WORK_UR[c.poet] || '';
    if (src.indexOf('peyaam.com') !== -1)
      return 'روایتی ٹپے — <bdi dir="ltr">peyaam.com</bdi>';
    if (src.indexOf('punjabi-kavita.com') !== -1)
      return esc(work) + ' — <bdi dir="ltr">punjabi-kavita.com</bdi>';
    if (src.indexOf('Wikisource') !== -1)
      return esc(work) + ' — وکی سورس (پنجابی)';
    return esc(work || 'punjabii.net');
  }

  /* ---------- samples: complete kalam units ---------- */
  /* Corpus items carry kalamId (tools/build-corpus.py): each card is
   * one complete kalam/band with every misra, so all wazan can be
   * seen together (user order 28 Dec 2026). */
  function kalamUnits() {
    var units = [], byId = {};
    (corpus || []).forEach(function (c) {
      if (!c || !c.text) return;
      var id = c.kalamId || c.sourceUrl || c.id;
      if (!byId[id]) {
        byId[id] = { id: id, poet: c.poet, form: c.form,
                     title: c.kalamTitle || c.text, unit: c.unit,
                     complete: c.complete !== false, items: [] };
        units.push(byId[id]);
      }
      byId[id].items.push(c);
    });
    units.forEach(function (u) {
      u.items.sort(function (a, b) {
        return (a.misraInKalam || 0) - (b.misraInKalam || 0);
      });
    });
    return units;
  }
  var ISLAAH_FORM = { 'dohra': 'dohra', 'shalok': 'dohra',
    'kafi': 'kafi16', 'bait': 'bait', 'mahiya/tappa': 'mahiya' };
  function unitText(u) {
    return u.items.map(function (c) { return c.text; }).join('\n');
  }
  function renderSamples() {
    var list = $('sampleList'), filters = $('sampleFilters'),
        moreBtn = $('moreSamplesBtn');
    if (!corpus || !corpus.length) {
      filters.innerHTML = '';
      list.innerHTML = '<p class="note small">مثالی کلام ابھی دستیاب نہیں؛ اوپر اپنا مصرع لکھ کر جانچیں۔</p>';
      moreBtn.hidden = true;
      return;
    }
    var units = kalamUnits();
    var forms = [];
    units.forEach(function (u) {
      if (u.form && forms.indexOf(u.form) === -1) forms.push(u.form);
    });
    var fhtml = '<button type="button" class="chip' +
      (state.sampleForm === '' ? ' active' : '') + '" data-form="">سب</button>';
    forms.forEach(function (f) {
      fhtml += '<button type="button" class="chip' +
        (state.sampleForm === f ? ' active' : '') + '" data-form="' +
        esc(f) + '">' + esc(formUr(f)) + '</button>';
    });
    filters.innerHTML = fhtml;

    var shown = units.filter(function (u) {
      return !state.sampleForm || u.form === state.sampleForm;
    });
    list.innerHTML = shown.slice(0, state.sampleShown).map(function (u) {
      var meta = [poetUr(u.poet), formUr(u.form)].filter(Boolean).join(' • ');
      var unitLabel = u.complete ? 'پورا کلام' : 'پورا بند';
      var lines = '', lastBand = 0;
      u.items.forEach(function (c) {
        if (c.band && lastBand && c.band !== lastBand)
          lines += '<span class="k-band-gap"></span>';
        lastBand = c.band || lastBand;
        lines += '<span class="k-line">' + esc(c.text) + '</span>';
      });
      return '<article class="sample kalam" data-kalam="' + esc(u.id) + '">' +
        '<span class="k-head"><span class="k-title">' + esc(u.title) +
        '</span><span class="k-badge">' + unitLabel + ' — ' +
        num(u.items.length) + ' مصرعے</span></span>' +
        '<span class="k-lines">' + lines + '</span>' +
        '<span class="s-meta">' + esc(meta) +
        (meta ? ' — ' : '') + 'ماخذ: ' + shortCredit(u.items[0]) + '</span>' +
        '<span class="k-actions">' +
        '<button type="button" class="ghost-btn k-wazan">سارے مصرعےآں دا وزن ویکھو</button>' +
        '<button type="button" class="ghost-btn k-islaah">اصلاح وچ کھولو</button>' +
        '<button type="button" class="ghost-btn k-taqti">تقطیع وچ کھولو</button>' +
        '</span><span class="k-wazan-box" hidden></span></article>';
    }).join('');
    moreBtn.hidden = shown.length <= state.sampleShown;
    if (!moreBtn.hidden)
      moreBtn.innerHTML = 'ہور کلام دکھاؤ — باقی: ' +
        num(shown.length - state.sampleShown);
  }
  /* In-card per-misra wazan summary for the whole kalam. */
  function kalamWazanHtml(u) {
    var formId = ISLAAH_FORM[u.form];
    var rows = [];
    if (formId && PA.checkForm) {
      var res = PA.checkForm(unitText(u), formId, dict);
      res.lines.forEach(function (r, i) {
        rows.push({ text: u.items[i].text, total: r.total,
          pattern: r.hijjas.map(function (h) { return h.w; }).join(''),
          guess: r.guessWords });
      });
    } else {
      u.items.forEach(function (c) {
        var a = PA.analyzeMisra(c.text, dict), pat = '';
        a.words.forEach(function (w) {
          w.hijjas.forEach(function (h) { pat += h.w; });
        });
        rows.push({ text: c.text,
          total: pat.split('').reduce(function (s, d) {
            return s + Number(d); }, 0),
          pattern: pat, guess: a.guessWords });
      });
    }
    return rows.map(function (r, i) {
      return '<span class="k-wazan-row"><span class="k-wazan-n">' +
        num(i + 1) + '</span><span class="k-wazan-text">' + esc(r.text) +
        '</span><span class="k-wazan-total">کل ماترے: ' + num(r.total) +
        '</span>' + patternHtml(r.pattern) +
        (r.guess ? ' <span class="badge">اندازہ ' + num(r.guess) +
          '</span>' : '') + '</span>';
    }).join('');
  }
  $('sampleFilters').addEventListener('click', function (ev) {
    var chip = ev.target.closest ? ev.target.closest('.chip') : null;
    if (!chip) return;
    state.sampleForm = chip.getAttribute('data-form') || '';
    state.sampleShown = 12;
    renderSamples();
  });
  $('moreSamplesBtn').addEventListener('click', function () {
    state.sampleShown += 12;
    renderSamples();
  });
  $('sampleList').addEventListener('click', function (ev) {
    var card = ev.target.closest ? ev.target.closest('.kalam') : null;
    if (!card || !corpus) return;
    var u = kalamUnits().filter(function (x) {
      return x.id === card.getAttribute('data-kalam');
    })[0];
    if (!u) return;
    if (ev.target.closest('.k-wazan')) {
      var box = card.querySelector('.k-wazan-box');
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = '<span class="k-wazan-row">لغت لوڈ ہو رہی اے…</span>';
      var show = function () { box.innerHTML = kalamWazanHtml(u); };
      if (dict || !window.PA_ensureDict) show();
      else window.PA_ensureDict().then(function (d) {
        dict = d; show();
      }).catch(function () {
        box.innerHTML = '<span class="k-wazan-row">لغت لوڈ نہیں ہوئی۔</span>';
      });
      return;
    }
    if (ev.target.closest('.k-islaah')) {
      if (window.PA_TOOLS && window.PA_TOOLS.openIslaah)
        window.PA_TOOLS.openIslaah(unitText(u),
                                   ISLAAH_FORM[u.form] || 'ghazal');
      return;
    }
    if (ev.target.closest('.k-taqti')) {
      input.value = unitText(u);
      state.text = unitText(u);
      state.overrides = {};
      render();
      input.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  /* ---------- corpus summary (optional, guarded) ---------- */
  function pick(obj, keys) {
    for (var i = 0; i < keys.length; i++)
      if (obj && obj[keys[i]] != null) return obj[keys[i]];
    return null;
  }
  function renderSummary() {
    if (!summary) return;   // section stays hidden
    var total = pick(summary, ['totalMisras', 'total', 'misras', 'count']);
    var exact = pick(summary, ['exact', 'exactFit', 'exactCount']);
    var small = pick(summary, ['smallCost', 'near', 'nearFit', 'small']);
    var noFit = pick(summary, ['noFit', 'none', 'noMatch', 'unmatched']);
    var hit = pick(summary, ['dictHitRate', 'dictionaryHitRate', 'hitRate']);
    var byForm = pick(summary, ['byForm', 'forms', 'perForm']);
    var html = '<div class="summary-lines">';
    if (total != null) html += '<div>کل مصرعے: ' + num(total) + '</div>';
    if (exact != null) html += '<div>مکمل مطابقت: ' + num(exact) + '</div>';
    if (small != null) html += '<div>قریبی مطابقت (چھوٹا فرق): ' + num(small) + '</div>';
    if (noFit != null) html += '<div>کوئی مطابقت نہیں: ' + num(noFit) + '</div>';
    if (hit != null) {
      var pct = (typeof hit === 'number' && hit <= 1)
        ? Math.round(hit * 100) + '%' : String(hit);
      html += '<div>لغت میں ملے الفاظ: ' + num(pct) + '</div>';
    }
    html += '</div>';
    var rows = [];
    if (Array.isArray(byForm)) rows = byForm;
    else if (byForm && typeof byForm === 'object')
      rows = Object.keys(byForm).map(function (k) {
        var v = byForm[k] || {};
        return { form: k, total: pick(v, ['total', 'count', 'misras']),
                 exact: pick(v, ['exact', 'exactFit']),
                 smallCost: pick(v, ['smallCost', 'near']),
                 noFit: pick(v, ['noFit', 'none']) };
      });
    if (rows.length) {
      html += '<table class="summary"><tr><th>صورت</th><th>مصرعے</th>' +
        '<th>مکمل</th><th>قریبی</th><th>نہ ملے</th></tr>';
      rows.forEach(function (r) {
        var cell = function (v) { return v == null ? '—' : esc(v); };
        html += '<tr><td>' + cell(formUr(r.form || r.name)) + '</td><td dir="ltr">' +
          cell(pick(r, ['total', 'count', 'misras'])) + '</td><td dir="ltr">' +
          cell(pick(r, ['exact', 'exactFit'])) + '</td><td dir="ltr">' +
          cell(pick(r, ['smallCost', 'near'])) + '</td><td dir="ltr">' +
          cell(pick(r, ['noFit', 'none'])) + '</td></tr>';
      });
      html += '</table>';
    }
    if (html.indexOf('<div>') === -1 && !rows.length) return;
    $('summaryBody').innerHTML = html;
    $('summaryPanel').hidden = false;
  }

  renderSamples();
  renderSummary();
  render();
})();
