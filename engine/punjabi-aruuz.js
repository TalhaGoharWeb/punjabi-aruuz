/*
 * Punjabi Aruuz engine — standalone testing project (separate from Nigaarish).
 * Plain JS: browser global `PA`, Node `module.exports`. No dependencies.
 *
 * Scope: Majhi-base Punjabi in Shahmukhi script. Saraiki is OUT of scope.
 * Honesty rules baked into the API:
 *  - A guessed wazan is always flagged `guess:true, source:"guess"`.
 *  - Nothing in this API is ever labelled "verified". Dictionary entries are
 *    labelled source:"dict" only; their own provenance lives in the data file.
 *  - Mahiya/tappa: earlier research found no fixed matra count; one source
 *    supplied by the owner (Javed Sadiq, chhandabandi article, rules taken
 *    in our own words, see SOURCES.md) gives 12 matra per tuk. The API
 *    labels that count per-source and still issues no "wrong" verdict.
 *
 * Bahr list (PA.BAHRS): extracted from the project owner's own bahr data,
 *   ~/workspace/nigaarish-theme-plugin/m360-nigaarish/data/nigaarish.json
 *   (`behars`: 125 entries; `feet`: foot -> "-=" pattern, "-"=short=1, "="=long=2),
 * with foot patterns supplemented from mustamal-buhoor.json beside it.
 * See engine/bahrs.json (same list + source note) and engine/extract-bahrs.js.
 * No bahr name or pattern here is invented.
 *
 * The Urdu taqti engine in Nigaarish was studied for STRUCTURE only
 * (normalise -> per-word variants -> DP alignment, final hijja free, hazf
 * flips). No Urdu word-weight dictionary or estimator word codes were copied;
 * the Punjabi estimator below is original code written for Shahmukhi rules.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PA = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Character constants (Shahmukhi / Urdu script)
   * ------------------------------------------------------------------ */
  var SHADDA = '\u0651';            // ّ  addhak mark when written
  var SUKUN = '\u0652';             // ْ
  var ZABAR = '\u064E', ZER = '\u0650', PESH = '\u064F';
  var SUPER_ALIF = '\u0670';        // ٰ long aa
  var DO_CHASHMI_HE = '\u06BE';     // ھ aspirate / tone marker
  var HE = '\u06C1';                // ہ
  var NUN_GHUNNA = '\u06BA';        // ں
  var ALIF = '\u0627', ALIF_MADDA = '\u0622';       // ا آ
  var WAW = '\u0648', YE = '\u06CC', BARI_YE = '\u06D2'; // و ی ے
  var HAMZA_WAW = '\u0624', HAMZA_YE = '\u0626';    // ؤ ئ
  var HE_HAMZA = '\u06C2', BARI_YE_HAMZA = '\u06D3';// ۂ ۓ
  var AIN = '\u0639';               // ع

  // Voiced aspirates: in spoken (Majhi) Punjabi the ھ of بھ جھ ڈھ دھ گھ ڑھ
  // (and sonorant+ھ: لھ مھ نھ رھ وھ یھ) marks TONE, not a breathy consonant.
  // Rule: ھ is merged into the preceding consonant and is weightless — it
  // never closes a hijja by itself (Abbas & Asif 2020 "weightless aspiration",
  // via the project research report §7). Voiceless aspirates (پھ تھ ٹھ چھ کھ)
  // are real single consonants; ھ merges the same way, also never a coda.
  var TONE_BASES = 'بجڈدگڑلمنروی'; // bases where ھ = tone mark

  var COMBINING = /[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/;

  /* ------------------------------------------------------------------ *
   * PA.normalize(text)
   * Shahmukhi normalization:
   *  - Arabic-script variants folded to Shahmukhi/Urdu forms:
   *    ي->ی, ك->ک, ه->ہ, ى->ی, ة->ہ.
   *  - Sindhi spellings of Shahmukhi sounds folded: ڻ->ݨ (retroflex
   *    nasal), ڪ->ک, ڦ->پھ, ڀ->بھ, ڍ->ڈھ, ٿ->تھ; retroflex lateral
   *    written ڵ (U+06B5) or ل + khari zair (U+0656) folded to ࣇ
   *    (U+08C7), the form the dictionary uses. Saraiki implosives
   *    ڳ ٻ ڄ ڏ are NOT folded: distinct sounds, plain consonants here.
   *  - Tatweel (ـ), zero-width and bidi-control chars stripped.
   *  - Shadda (addhak) and a'raab (zabar/zer/pesh/sukun/superscript alif)
   *    are PRESERVED: if the input marks addhak, we never silently destroy
   *    it — analyzeWord uses it to close the previous hijja.
   *  - Whitespace collapsed; punctuation left in place (analyzeMisra
   *    strips it when splitting words).
   * ------------------------------------------------------------------ */
  function normalize(text) {
    if (text == null) return '';
    var s = String(text).normalize('NFC');
    s = s.replace(/\u064A/g, YE)          // ي -> ی
         .replace(/\u0643/g, '\u06A9')    // ك -> ک
         .replace(/\u0647/g, HE)          // ه -> ہ
         .replace(/\u0649/g, YE)          // ى -> ی
         .replace(/\u0629/g, HE)          // ة -> ہ
         .replace(/\u06BB/g, '\u0768')    // ڻ -> ݨ
         .replace(/\u06AA/g, '\u06A9')    // ڪ -> ک
         .replace(/\u06A6/g, '\u067E\u06BE') // ڦ -> پھ
         .replace(/\u0680/g, '\u0628\u06BE') // ڀ -> بھ
         .replace(/\u068D/g, '\u0688\u06BE') // ڍ -> ڈھ
         .replace(/\u067F/g, '\u062A\u06BE') // ٿ -> تھ
         .replace(/\u06B5/g, '\u08C7')    // ڵ -> ࣇ (retroflex lateral)
         .replace(/\u0644\u0656/g, '\u08C7') // ل + khari zair -> ࣇ
         .replace(/\u0640/g, '')          // tatweel
         .replace(/[\u200B-\u200F\u2066-\u2069\u061C\uFEFF]/g, ''); // ZW/bidi
    return s.replace(/\s+/g, ' ').trim();
  }

  // Lookup key with a'raab/shadda removed (dictionary words are usually
  // stored unvocalised; a vocalised input word should still find them).
  function stripMarks(s) {
    return s.replace(/[\u064B-\u065F\u0670]/g, '');
  }

  /* ------------------------------------------------------------------ *
   * Tokenise a word into units: base letter + its combining marks.
   * ھ merges into the previous consonant unit (tone/aspirate, weightless).
   * ------------------------------------------------------------------ */
  function tokenize(word) {
    var units = [];
    var chars = Array.from(word);
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (COMBINING.test(ch)) {
        if (units.length) {
          units[units.length - 1].text += ch;
          units[units.length - 1].marks += ch;
        }
        continue;
      }
      if (ch === DO_CHASHMI_HE && units.length &&
          units[units.length - 1].base !== NUN_GHUNNA) {
        var prev = units[units.length - 1];
        prev.text += ch;
        prev.aspirate = true;
        prev.tone = TONE_BASES.indexOf(prev.base) !== -1;
        continue;
      }
      units.push({ base: ch, text: ch, marks: '', aspirate: false, tone: false });
    }
    return units;
  }

  function hasMark(unit, mark) { return unit.marks.indexOf(mark) !== -1; }
  function hasShortVowelMark(unit) {
    return hasMark(unit, ZABAR) || hasMark(unit, ZER) || hasMark(unit, PESH);
  }

  /* ------------------------------------------------------------------ *
   * Assign each unit a role: 'C' consonant, 'VL' long-vowel nucleus,
   * 'VS' short-vowel nucleus, 'N' nun ghunna.
   *
   * Shahmukhi vowel rules implemented here:
   *  - Long vowels: آ always; ا medial/final (aa); و after a consonant
   *    (oo/o/au); ی after a consonant (ee/ai); ے (e/ai); ۓ; superscript
   *    alif on a consonant makes its hijja long.
   *  - و / ی before another long-vowel letter are consonant onsets
   *    (ہوا ha-waa, دیا di-yaa); word-initial و/ی are consonants
   *    (وچ vich, یاد yaad).
   *  - Word-initial ا is a short-vowel carrier (اک ik), unless آ.
   *  - Final ہ after a consonant is a short vowel (بچہ ba-cha); final ہ
   *    after a long vowel is silent/coda (شاہ shaah). Initial/medial ہ
   *    is the consonant h (ہوا, بہار ba-haar).
   *  - ئ final after a long vowel is a short hijja (بھائی bhaa-ii);
   *    medial ئ/ؤ act as hamza onsets / long nuclei respectively.
   *  - ۂ final is the izafat-like short ending (خانۂ khaa-na-e).
   *  - ں nun ghunna is its own role; weight handled in syllabify/variants.
   * ------------------------------------------------------------------ */
  function assignRoles(units) {
    var n = units.length;
    for (var i = 0; i < n; i++) {
      var u = units[i], b = u.base;
      var prev = i > 0 ? units[i - 1] : null;
      var next = i + 1 < n ? units[i + 1] : null;
      var nextIsLongVowelLetter = next &&
        (next.base === ALIF || next.base === ALIF_MADDA ||
         next.base === BARI_YE || next.base === BARI_YE_HAMZA);
      u.role = 'C';
      if (b === NUN_GHUNNA) u.role = 'N';
      else if (i === 1 && prev && prev.base === ALIF &&
               (b === YE || b === WAW || b === BARI_YE)) u.role = 'G';
      // Word-initial ا + ی/و/ے is ONE long vowel (ای e/ai, او o/au,
      // اے e): ایک ek, اوہ oh, ایسا aisaa. The glide letter merges
      // into the nucleus (role 'G'), never a hijja of its own.
      else if (b === ALIF_MADDA || b === BARI_YE || b === BARI_YE_HAMZA) u.role = 'VL';
      else if (b === ALIF) {
        u.role = (i === 0 && !(next && (next.base === YE ||
          next.base === WAW || next.base === BARI_YE))) ? 'VS' : 'VL';
      }
      else if (b === WAW || b === YE) {
        if (i === 0 || nextIsLongVowelLetter) u.role = 'C';
        // ویں / یوں after a long vowel: the و/ی onsets its own hijja
        // (جاویں jaa-veen, لٹاویں la-taa-veen), it is not a diphthong
        // glide plus a stray یں/وں hijja.
        else if (prev && prev.role === 'VL' && next &&
                 ((b === WAW && next.base === YE) ||
                  (b === YE && next.base === WAW)) &&
                 i + 2 < n && units[i + 2].base === NUN_GHUNNA) u.role = 'C';
        // و after a long vowel, before a consonant, onsets the next
        // hijja (لاون laa-van, پاوندا paa-van-daa, ملاوو mi-laa-vo),
        // it does not glue onto the long vowel as a diphthong.
        else if (b === WAW && prev && prev.role === 'VL' && next &&
                 next.base !== NUN_GHUNNA &&
                 [ALIF, ALIF_MADDA, BARI_YE].indexOf(next.base) === -1)
          u.role = 'C';
        // ی after a long vowel before و/ی likewise onsets (بھلایوئی
        // bhu-laa-yo-ee), never glues onto the long vowel.
        else if (b === YE && prev && prev.role === 'VL' && next &&
                 (next.base === WAW || next.base === YE)) u.role = 'C';
        else if (prev && prev.role === 'C') u.role = 'VL';
        else u.role = 'VL'; // after a vowel: diphthong glide, merged later
      }
      else if (b === HAMZA_WAW) {
        // Medial ؤ before a consonant is the hamza closing its hijja
        // (مؤمن mu'-min = 22), not a long nucleus swallowing the rest.
        u.role = (next && prev && prev.role === 'C') ? 'C' : 'VL';
      }
      else if (b === HAMZA_YE) {
        if (!next && prev && prev.role === 'VL') u.role = 'VS';
        else if (!next) u.role = 'VS';
        else u.role = 'C'; // hamza onset, following ی/ے carries the vowel
      }
      else if (b === HE_HAMZA) u.role = 'VS'; // izafat-like ending
      else if (b === HE) {
        if (!next && prev && prev.role === 'C') u.role = 'VS'; // بچہ
        else if (!next && prev && prev.role === 'VL') u.role = 'C'; // شاہ: coda
        else u.role = 'C';
      }
      // ع and everything else: consonant.
    }
    return units;
  }

  /* ------------------------------------------------------------------ *
   * Syllabify (guess path). Punjabi hijja = (onset C) + nucleus + (coda C).
   * Weight: long vowel OR closed hijja = 2; short open hijja = 1.
   *
   * Decisions (each documented; ambiguity is exposed as variants, below):
   *  - Onset is at most one consonant (native Punjabi); a consonant before
   *    another consonant closes the previous hijja (سردار sar-daar).
   *  - A single medial consonant before a vowel letter is the NEXT onset,
   *    leaving the current hijja open/short (کتاب ki-taab). The closed
   *    reading (لڑکا laṛ-kaa, unmarked addhak بچہ bac-cha) cannot be known
   *    from spelling — it is offered as a variant, never as the primary.
   *  - Explicit shadda (addhak written): previous hijja is closed/long and
   *    the doubled consonant onsets the next hijja (بچّہ bac-cha = 21).
   *  - Sukun-marked consonant is a coda. Zabar/zer/pesh confirm a short
   *    open nucleus. Superscript alif makes the hijja long.
   *  - Word-final consonant closes the last hijja (دل dil = 2); extra
   *    final consonants pile on as superheavy coda, still weight 2
   *    (وقت waqt, دست dast). CVCC vs CVCVC (گرم garm vs کرم karam) is
   *    not decidable from spelling; primary reading is CVCC, dictionary
   *    is expected to fix loanwords. Known weakness, see README.
   *  - Nun ghunna ں: word-final, primary reading weightless
   *    (nasalization only, per Abbas & Asif via research §7);
   *    closing/guru reading is a variant. Word-medial before a
   *    consonant it is a nasal coda (tippi in Gurmukhi; nasalization is
   *    phonemic, Lata et al. 2015; Javed Sadiq counts اں as 2 matra),
   *    so that hijja is guru (2) primary, weightless reading variant.
   *  - Final ہ after long vowel merges as silent coda (شاہ = 2, one hijja).
   *  - Izafat: final consonant with zer (دلِ di-le) or final ۂ forms its
   *    own short hijja in the primary reading; variant without it offered.
   * ------------------------------------------------------------------ */
  function syllabify(word) {
    var units = assignRoles(tokenize(word));
    var hijjas = [];
    var i = 0, n = units.length;

    function newHijja() {
      return { text: '', w: 1, onset: null, nucleus: null, coda: [],
               closedByAddhak: false, nasal: false, nasalCoda: false,
               izafat: false, vowelFinal: false, open: true };
    }
    function finish(h) {
      var longNucleus = h.nucleus && h.nucleus.role === 'VL';
      var superAlif = h.onset && hasMark(h.onset, SUPER_ALIF);
      h.w = (longNucleus || superAlif || h.coda.length > 0 ||
             h.closedByAddhak || h.nasalCoda) ? 2 : 1;
      h.open = h.coda.length === 0 && !h.closedByAddhak && !h.nasalCoda;
      hijjas.push(h);
      return h;
    }
    // After a nucleus, decide whether following consonant(s) close this hijja.
    // Returns true if units[i] was consumed as coda.
    function takeCoda(h) {
      if (i >= n) return false;
      var u = units[i];
      if (u.role === 'N') { // nun ghunna attaches to this hijja
        h.text += u.text; h.nasal = true;
        // Medial (more of the word follows): nasal coda, hijja guru.
        // Word-final: nasalization only, weightless primary.
        if (i + 1 < n) h.nasalCoda = true;
        i++; return takeCoda(h);
      }
      if (u.role !== 'C') return false;
      var next = i + 1 < n ? units[i + 1] : null;
      // Hamza glide ئ after a long vowel, before یا/وا, is its own
      // short hijja (پائیا paa-i-yaa = 212, user-confirmed 28 Dec 2026;
      // ہوئیاں ho-i-yaan likewise), never a coda glued to the long
      // vowel (پائ/یا was wrong in text and weight).
      if (u.base === HAMZA_YE && h.nucleus && h.nucleus.role === 'VL' &&
          next && (next.base === YE || next.base === WAW) &&
          i + 2 < n && (units[i + 2].base === ALIF ||
                        units[i + 2].base === ALIF_MADDA))
        return false;
      // Hamza letters onset the next hijja before a true consonant,
      // never pile on as coda (سائل saa-'il = 21, کوءِ ko-'i = 21).
      // Before a glide و/ی they stay coda (نندئیے nan-di-yye = 222).
      if ((u.base === HAMZA_YE || u.base === '\u0621') && next &&
          next.role === 'C' && next.base !== WAW && next.base !== YE)
        return false;
      if (hasMark(u, SHADDA) && !next && h.nucleus) {
        // Word-final geminate (دسّ dass, نیٹّ net — gemination is
        // phonemic, Lata et al. 2015): coda only, no extra hijja.
        h.text += u.text; h.coda.push(u); h.closedByAddhak = true;
        i++; return true;
      }
      if (hasMark(u, SHADDA) && hijjas.length >= 0 && h.nucleus) {
        // Addhak: geminate closes THIS hijja; consonant onsets the next.
        // Split the grapheme for display: بچّہ -> بچْ + چہ.
        h.text += u.base + SUKUN;
        h.closedByAddhak = true;
        u.text = u.base + (u.aspirate ? DO_CHASHMI_HE : '') +
                 u.marks.replace(SHADDA, '');
        u.marks = u.marks.replace(SHADDA, '');
        return false; // u stays for next hijja onset
      }
      if (hasMark(u, SUKUN)) { h.text += u.text; h.coda.push(u); i++; return true; }
      if (!next) {
        // Final consonant. Izafat zer on it -> it onsets its own short hijja.
        if (hasMark(u, ZER) && (hijjas.length > 0 || h.nucleus)) return false;
        h.text += u.text; h.coda.push(u); i++; return true;
      }
      // و onset after a long vowel never closes that hijja
      // (لاون laa-van, not laav-n).
      if (u.base === WAW && h.nucleus && h.nucleus.role === 'VL')
        return false;
      if (next.role === 'C' || next.role === 'N') {
        h.text += u.text; h.coda.push(u); i++; return true; // cluster: coda
      }
      return false; // before a vowel: next onset (open hijja; variant flips)
    }

    while (i < n) {
      var u = units[i];
      if (u.role === 'N') { // stray nun ghunna: attach to previous hijja
        if (hijjas.length) {
          var prevN = hijjas[hijjas.length - 1];
          prevN.text += u.text; prevN.nasal = true;
          if (i + 1 < n) { prevN.nasalCoda = true; prevN.w = 2; prevN.open = false; }
        }
        i++; continue;
      }
      // Leftover final consonant(s) after a closed hijja: superheavy coda.
      if (u.role === 'C' && hijjas.length &&
          hijjas[hijjas.length - 1].coda.length > 0 &&
          !hasShortVowelMark(u) && !hasMark(u, SHADDA) &&
          units.slice(i).filter(function (x) { return x.role === 'C'; }).length === 1 &&
          units.slice(i).every(function (x) { return x.role === 'C' || x.role === 'N'; })) {
        var last = hijjas[hijjas.length - 1];
        while (i < n) {
          if (units[i].role === 'N') last.nasal = true;
          last.text += units[i].text;
          if (units[i].role === 'C') last.coda.push(units[i]);
          i++;
        }
        break;
      }
      var h = newHijja();
      if (u.role === 'C') {
        h.onset = u; h.text += u.text; i++;
        if (hasMark(u, SHADDA) && hijjas.length) {
          // Shadda reached as onset (previous hijja already finished):
          // geminate still closes the previous hijja.
          var prevH = hijjas[hijjas.length - 1];
          if (prevH.w === 1) { prevH.w = 2; prevH.closedByAddhak = true; prevH.open = false; }
        }
        if (i < n && (units[i].role === 'VL' || units[i].role === 'VS')) {
          h.nucleus = units[i]; h.text += units[i].text;
          h.vowelFinal = true;
          if (units[i].base === HE_HAMZA) h.izafat = true;
          i++;
          // Diphthong glide و/ی right after a long nucleus merges (گاؤں).
          if (h.nucleus.role === 'VL' && i < n &&
              (units[i].base === WAW || units[i].base === YE) &&
              units[i].role === 'VL' &&
              !(i + 1 < n && (units[i + 1].role === 'VL' || units[i + 1].role === 'VS'))) {
            h.text += units[i].text; i++;
          }
        } else {
          h.nucleus = { role: 'VS', base: '', text: '' }; // inherent short vowel
          if (hasMark(u, ZER) && i >= n && hijjas.length) h.izafat = true;
        }
      } else { // vowel-initial hijja (آج, اک, ۂ ending, ئ ending)
        h.nucleus = u; h.text += u.text; h.vowelFinal = true;
        if (u.base === HE_HAMZA) h.izafat = true;
        i++;
        // Initial diphthong glide merges (ایک, اوہ, اے): one nucleus.
        if (i < n && units[i].role === 'G') { h.text += units[i].text; i++; }
      }
      h.headText = h.text; // onset+nucleus text, before any coda (for splits)
      takeCoda(h);
      // Nun ghunna after coda etc. is handled inside takeCoda recursion;
      // also catch a trailing ں here.
      if (i < n && units[i].role === 'N') {
        h.text += units[i].text; h.nasal = true;
        if (i + 1 < n) h.nasalCoda = true;
        i++;
      }
      finish(h);
    }
    // Punjabi final ہ after a consonant is ā, guru (بچہ ba-chaa = 22,
    // ستارہ = 122) — not Urdu short -a. Single-hijja کہ/نہ keep 1.
    if (hijjas.length > 1) {
      var lh = hijjas[hijjas.length - 1];
      if (lh.nucleus && lh.nucleus.base === HE && !lh.coda.length)
        lh.w = 2;
    }
    if (!hijjas.length && word) {
      hijjas.push({ text: word, w: 1, onset: null, nucleus: null, coda: [],
                    closedByAddhak: false, nasal: false, izafat: false,
                    vowelFinal: false, open: true });
    }
    return hijjas;
  }

  /* ------------------------------------------------------------------ *
   * Variant wazan codes for a guessed word. Aik lafz ke aik se zyada
   * wazan qabool: matching picks the best; every variant here is still a
   * guess. Sources of variants:
   *  1. Nun ghunna closing the hijja (1->2) vs weightless primary.
   *  2. Unmarked addhak / cluster reading: a non-final short open hijja
   *     before a consonant onset may really be closed (بچہ 11 -> 21).
   *     One flip per variant; flagged guess like everything here.
   *  3. Final-vowel hazf: word-final ا/و/ی/ے/ہ may shorten in taqti
   *     (last hijja 2->1), or a final short vowel hijja may drop/merge
   *     (last digit removed) — Urdu taqti practice.
   *  4. Izafat ending present vs dropped.
   * ------------------------------------------------------------------ */
  // Superheavy hijja: long vowel + coda (خاک khaak), or 2+ codas (دوست).
  // Dictionary convention (tools/build-dict.py): non-final superheavy
  // counts 2+1, misra-final counts 2. User-confirmed 27 Dec 2026:
  // خاک in the middle of a misra is خا(2) + ک(1).
  function isSuperheavy(h) {
    return !!h && ((h.nucleus && h.nucleus.role === 'VL' && h.coda.length >= 1) ||
                   h.coda.length >= 2);
  }
  // Split a superheavy hijja's text into [long part, sakin part]:
  // خاک -> [خا, ک], دوست -> [دوس, ت], کیہ -> [کی, ہ].
  function splitSuperheavyTexts(h) {
    var head = h.headText || h.text;
    if (h.coda.length >= 2 && h.coda[0]) head += h.coda[0].text;
    if (head.length >= h.text.length) return [h.text, ''];
    return [h.text.slice(0, head.length), h.text.slice(head.length)];
  }
  // Index of a short open hijja before a tone-aspirate onset hijja
  // (بلھا: ب + لھا). The unmarked-addhak reading closes the first hijja
  // and splits بل + لھا. User-confirmed 27 Dec 2026: بلھا = بل(2) لھا(2).
  function toneAddhakIndex(hijjas) {
    for (var i = 0; i + 1 < hijjas.length; i++) {
      var next = hijjas[i + 1];
      if (hijjas[i].w === 1 && hijjas[i].open && next.onset &&
          next.onset.aspirate && next.onset.tone &&
          next.nucleus && next.nucleus.role === 'VL') return i;
    }
    return -1;
  }
  // Words whose taqti the user has confirmed himself (ground truth).
  var USER_CONFIRMED = { 'بلھا': '22', 'بلھے': '22' };

  function guessVariants(hijjas) {
    var base = hijjas.map(function (h) { return h.w; });
    var out = [base.join('')];
    function add(digits) {
      if (!digits.length) return;
      var s = digits.join('');
      if (out.indexOf(s) === -1) out.push(s);
    }
    function addCode(s) { if (s && out.indexOf(s) === -1) out.push(s); }
    hijjas.forEach(function (h, idx) {
      if (h.nasal && h.w === 1) { var d = base.slice(); d[idx] = 2; add(d); }
      // Medial nun ghunna: guru primary, weightless reading kept as an
      // equal-standing variant (books read 27 Dec 2026 say ghunna
      // generally carries no matra — Taseer p.104, Asif Khan chhanda-
      // bandi essay; pronunciation before a stop can still close the
      // hijja, so the guru candidate is kept too. Matching may pick
      // either; neither is labelled the only correct reading).
      // Exception: nun ghunna before a NASAL letter is a geminate nasal
      // (tippi+nasal, 04 §8.2/8.4) and is weight-bearing, so no
      // weightless candidate is generated for that hijja.
      if (h.nasalCoda && h.w === 2 && h.coda.length === 0 &&
          !(h.nucleus && h.nucleus.role === 'VL') &&
          !(hijjas[idx + 1] && hijjas[idx + 1].onset &&
            'نمݨ'.indexOf(hijjas[idx + 1].onset.base) !== -1)) {
        var dn = base.slice(); dn[idx] = 1; add(dn);
      }
      if (idx < hijjas.length - 1 && h.w === 1 && h.open &&
          hijjas[idx + 1].onset) {
        var d2 = base.slice(); d2[idx] = 2; add(d2); // addhak/cluster reading
      }
      if (idx < hijjas.length - 1 && isSuperheavy(h)) {
        // Word-internal superheavy may count 2+1 (راستہ -> 211 variant).
        addCode(base.slice(0, idx).join('') + '21' +
                base.slice(idx + 1).join(''));
      }
    });
    var lastH = hijjas[hijjas.length - 1];
    if (lastH && lastH.vowelFinal && lastH.open) {
      if (lastH.w === 2) { var d3 = base.slice(); d3[d3.length - 1] = 1; add(d3); }
      if (base.length > 1) {
        // Hazf: final vowel drops, its onset closes the previous hijja
        // (بچہ ba-cha -> bach = 2; ستارہ si-taa-ra -> si-taar = 12).
        var d4 = base.slice(0, -1); d4[d4.length - 1] = 2; add(d4);
      }
    }
    if (lastH && lastH.izafat && base.length > 1) {
      // Izafat dropped: دلِ di-le -> dil = 2 (previous hijja closes).
      var d5 = base.slice(0, -1); d5[d5.length - 1] = 2; add(d5);
    }
    return out.slice(0, 8);
  }

  /* ------------------------------------------------------------------ *
   * Dictionary handling. Expected format (data worker):
   *   { word: { w: ["212", ...], src: "...", form: "..." } }
   * Defensive: also accepts { word: ["212"] } or { word: "212" }.
   * Lookup: exact normalized word, then mark-stripped word.
   * ------------------------------------------------------------------ */
  function dictLookup(word, dict) {
    if (!dict || typeof dict !== 'object') return null;
    var keys = [word, stripMarks(word)];
    for (var k = 0; k < keys.length; k++) {
      var entry = dict[keys[k]];
      if (entry == null) continue;
      var w = null;
      if (Array.isArray(entry)) w = entry;
      else if (typeof entry === 'string') w = [entry];
      else if (Array.isArray(entry.w)) w = entry.w;
      else if (typeof entry.w === 'string') w = [entry.w];
      if (!w) continue;
      w = w.map(function (x) { return String(x).replace(/[^12]/g, ''); })
           .filter(function (x) { return x.length > 0; });
      if (w.length) return { w: w, entry: entry };
    }
    return null;
  }

  // Split word text into exactly `count` hijja texts for display when the
  // dictionary wazan length differs from the guess splitter's count.
  function chunkHijjaTexts(word, count, guessHijjas) {
    if (guessHijjas.length === count)
      return guessHijjas.map(function (h) { return h.text; });
    var units = tokenize(word);
    if (count >= units.length) {
      var texts = units.map(function (u) { return u.text; });
      while (texts.length < count) texts.push('');
      return texts.slice(0, count);
    }
    var out = [], per = units.length / count, pos = 0;
    for (var c = 0; c < count; c++) {
      var end = Math.round((c + 1) * per);
      out.push(units.slice(pos, end).map(function (u) { return u.text; }).join(''));
      pos = end;
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Display split for a known wazan code: find the phonetically
   * plausible hijja texts whose weights ARE the code, instead of
   * chunking the spelling mechanically. Mechanical chunking produced
   * م/یاں for میاں (22), لاو/ن for لاون (22), سہ/ن for سہن (12) —
   * right totals, wrong hijjas (user correction, 28 Dec 2026:
   * میاں = می2 آں2, لاون = لا2 ون2, سہن = س1 ہن2).
   *
   * DP over spelling units. A hijja is onset + nucleus + coda(s);
   * a sakin-only hijja (خاک = خا2 ک1) and an unwritten-addhak
   * duplicate coda (سچی = سچ2 چی2, بلھا = بل2 لھا2) are allowed.
   * Scoring prefers: ہ as onset over coda, و/ی as long nucleus over
   * glide onset, no diphthong-glued و/ی, fewest sakin/duplicate
   * devices. Returns null when no parse matches the code exactly
   * (caller falls back to chunking; the code itself is never bent).
   * ------------------------------------------------------------------ */
  function parseHijjaTexts(word, code) {
    var units = tokenize(word);
    var n = units.length, digits = String(code).split('').map(Number);
    if (!n || !digits.length) return null;
    var VOWEL = [ALIF, ALIF_MADDA, WAW, YE, BARI_YE, BARI_YE_HAMZA];
    function isVowel(u) { return u && VOWEL.indexOf(u.base) !== -1; }
    function isCons(u) {
      return u && !isVowel(u) && u.base !== NUN_GHUNNA &&
             u.base !== HE_HAMZA;
    }
    function cleanText(u) { return u.text.replace(SHADDA, ''); }
    var memo = {};
    // Nucleus options starting at pos (after onset): {end,text,long,score}
    function nuclei(pos) {
      var out = [], u = units[pos];
      if (!u) return out;
      function opt(end, text, long, score) {
        out.push({ end: end, text: text, long: long, score: score });
      }
      if (isVowel(u)) {
        var end = pos + 1, text = u.text;
        // Glide nucleus یا/وا/یو/یے/ویں-type: ی/و + ا/و/ے (+ ں).
        if ((u.base === YE || u.base === WAW) && units[end] &&
            (units[end].base === ALIF || units[end].base === ALIF_MADDA ||
             units[end].base === WAW || units[end].base === BARI_YE)) {
          text += units[end].text; end++;
          if (units[end] && units[end].base === NUN_GHUNNA) {
            text += units[end].text; end++;
          }
          opt(end, text, true, units[pos].base === units[pos + 1].base ? 8 : 1);
        }
        // Plain long nucleus (+ ں; یوں = ی + وں).
        end = pos + 1; text = u.text;
        if (u.base === YE && units[end] && units[end].base === WAW &&
            units[end + 1] && units[end + 1].base === NUN_GHUNNA) {
          text += units[end].text + units[end + 1].text; end += 2;
        } else if (units[end] && units[end].base === NUN_GHUNNA) {
          text += units[end].text; end++;
        }
        opt(end, text, true, 0);
      }
      if (u.base === HAMZA_YE || u.base === HAMZA_WAW) {
        // مؤ / نئیں type nucleus.
        var e2 = pos + 1, t2 = u.text;
        if (units[e2] && units[e2].base === NUN_GHUNNA) {
          t2 += units[e2].text; e2++;
        }
        opt(e2, t2, true, 1);
      }
      return out;
    }
    // Coda endings from pos: {end,text,closed,score,pending}
    function codas(pos, longNucleus) {
      var out = [{ end: pos, text: '', closed: false, score: 0, pending: null }];
      var u = units[pos];
      if (u && u.base === NUN_GHUNNA) {
        out.push({ end: pos + 1, text: u.text, closed: true, score: 0,
                   pending: null });
        // ں + consonant coda (جنگل-type nasal then sakin in one hijja
        // is not used; the consonant onsets/sakins separately).
      }
      if (isCons(u)) {
        var sc = u.base === HE ? 2 : (u.base === HAMZA_YE ||
                 u.base === HAMZA_WAW ? 4 : 0);
        if (hasMark(u, SHADDA) && pos + 1 < n) {
          // Written addhak: closes this hijja, onsets the next (بچّہ).
          out.push({ end: pos + 1, text: u.base + SUKUN, closed: true, score: 1,
                     pending: cleanText(u) });
        } else {
          out.push({ end: pos + 1,
                     text: hasMark(u, SHADDA) && pos + 1 === n
                       ? u.text : cleanText(u),
                     closed: true, score: sc, pending: null });
          var v = units[pos + 1];
          if (isCons(v)) {
            out.push({ end: pos + 2, text: cleanText(u) + cleanText(v),
                       closed: true, score: sc + 6, pending: null });
          }
          if (v && v.base === NUN_GHUNNA) {
            out.push({ end: pos + 2, text: cleanText(u) + v.text,
                       closed: true, score: sc, pending: null });
          }
        }
        // Unwritten addhak: next onset also closes this hijja
        // (سچی سچ/چی, بنا بن/نا, بلھا بل/لھا). Duplicate is written
        // in both boxes, as the user writes بل / لھا.
        if (!longNucleus && units[pos + 1] &&
            (isVowel(units[pos + 1]) || units[pos + 1].base === HE ||
             units[pos + 1].base === NUN_GHUNNA)) {
          out.push({ end: pos, text: u.base, closed: true,
                     score: u.base === HE ? 8 : 2,
                     pending: null, duplicate: true });
        }
      }
      return out;
    }
    function solve(pos, idx, pending) {
      if (idx === digits.length)
        return pos === n && !pending ? { score: 0, texts: [] } : null;
      if (pos >= n && !pending) return null;
      var key = pos + '|' + idx + '|' + (pending || '');
      if (key in memo) return memo[key];
      var digit = digits[idx], best = null;
      function consider(nextPos, text, weight, score, pendingNext) {
        if (weight !== digit || !text) return;
        var rest = solve(nextPos, idx + 1, pendingNext || null);
        if (!rest) return;
        var total = score + rest.score;
        if (!best || total < best.score)
          best = { score: total, texts: [text].concat(rest.texts) };
      }
      var u = units[pos];
      // Sakin-only hijja (خا/ک, حم/د, ان/ت/ر): never word-initial.
      if (!pending && idx > 0 && digit === 1 && isCons(u) &&
          u.base !== HAMZA_YE) {
        consider(pos + 1, cleanText(u), 1, 4, null);
      }
      // Vowel-initial hijja.
      if (!pending && u && (u.base === ALIF || u.base === ALIF_MADDA ||
          u.base === HAMZA_YE || u.base === HAMZA_WAW ||
          u.base === HE_HAMZA || u.base === BARI_YE ||
          ((u.base === YE || u.base === WAW) && idx > 0))) {
        var ends = [];
        if (u.base === ALIF || u.base === ALIF_MADDA) {
          var e = pos + 1, t = u.text, long = u.base === ALIF_MADDA;
          if (pos === 0 && u.base === ALIF && units[e] && (units[e].base === YE ||
              units[e].base === WAW || units[e].base === BARI_YE)) {
            t += units[e].text; e++; long = true; // ایک، اوہ، اے
          }
          if (units[e] && units[e].base === NUN_GHUNNA) {
            t += units[e].text; e++; long = true;
            if (idx > 0 && u.base === ALIF) t = ALIF_MADDA + NUN_GHUNNA;
          }
          if (idx > 0 && u.base === ALIF && e === pos + 1) {
            t = ALIF_MADDA; long = true; // medial ا = آ (ماہیا ما/ہی/آ)
          }
          ends.push({ end: e, text: t, long: long, score: idx ? 6 : 0 });
        } else if (u.base === HAMZA_YE) {
          if (units[pos + 1] && (units[pos + 1].base === YE ||
              units[pos + 1].base === BARI_YE)) {
            ends.push({ end: pos + 2, text: u.text + units[pos + 1].text,
                        long: true, score: 0 }); // ئی، ئے
          }
          ends.push({ end: pos + 1, text: u.text, long: false,
                      score: 0 }); // ئ own short hijja (پائیا پا/ئ/یا)
        } else if (u.base === HE_HAMZA) {
          ends.push({ end: pos + 1, text: u.text, long: false, score: 0 });
        } else {
          var e3 = pos + 1, t3 = u.text;
          if (units[e3] && units[e3].base === NUN_GHUNNA) {
            t3 += units[e3].text; e3++;
          }
          ends.push({ end: e3, text: t3, long: true, score: 9 });
        }
        ends.forEach(function (en) {
          codas(en.end, en.long).forEach(function (cd) {
            var w = en.long || cd.closed ? 2 : 1;
            consider(cd.end, en.text + cd.text, w,
                     en.score + cd.score, cd.pending);
          });
        });
      }
      // Onset hijja.
      var onsetText = null, onsetEnd = pos, onsetScore = 0, onsetUnit = null;
      if (pending) {
        onsetText = pending; onsetUnit = { base: pending.charAt(0), marks: '' };
      } else if (u && (isCons(u) || u.base === YE || u.base === WAW)) {
        onsetText = cleanText(u); onsetEnd = pos + 1; onsetUnit = u;
        if (u.base === YE || u.base === WAW) onsetScore = 3; // glide onset
      }
      if (onsetText !== null) {
        var nucs = nuclei(onsetEnd);
        // Final ہ as short nucleus (بچہ چہ, خالصہ صہ when code says 1).
        if (units[onsetEnd] && units[onsetEnd].base === HE &&
            onsetEnd + 1 === n) {
          nucs.push({ end: onsetEnd + 1, text: HE, long: false, score: 0,
                      heFinal: true });
        }
        // Inherent short vowel (no vowel letter).
        nucs.push({ end: onsetEnd, text: '', long:
                    !!(onsetUnit && hasMark(onsetUnit, SUPER_ALIF)),
                    score: 1, inherent: true });
        nucs.forEach(function (nc) {
          codas(nc.end, nc.long).forEach(function (cd) {
            if (nc.heFinal && cd.end !== nc.end) return;
            var w;
            if (nc.long || cd.closed) w = 2;
            else if (nc.inherent && cd.end === n && idx === digits.length - 1 &&
                     onsetEnd === n) w = 2; // final lone onset (اوّل ل)
            else w = 1;
            consider(cd.end, onsetText + nc.text + cd.text, w,
                     onsetScore + nc.score + cd.score +
                     (nc.inherent && cd.end === n && onsetEnd === n ? 6 : 0),
                     cd.pending);
          });
        });
      }
      memo[key] = best;
      return best;
    }
    var solved = solve(0, 0, null);
    return solved ? solved.texts : null;
  }

  /* ------------------------------------------------------------------ *
   * PA.analyzeWord(word, dict, opts?)
   * -> { word, hijjas:[{text,w}], wazan, variants:[...],
   *      source:"dict"|"guess", guess:boolean }
   * Dictionary first; rule-based estimate fallback flagged guess.
   * Dictionary variants get final-vowel hazf shortening added (taqti
   * practice) when the word ends in a vowel letter.
   * opts.nonFinal: word is not the last word of the misra. A word-final
   * superheavy hijja then splits 2+1 (خاک mid-misra = خا2 ک1, user-
   * confirmed 27 Dec 2026); misra-final it stays 2.
   * Tone-addhak words (بلھا): the بل(2) ھا(2) reading is always among the
   * variants; for user-confirmed words and dictionary forms written with
   * shadda it is the primary reading.
   * ------------------------------------------------------------------ */
  function analyzeWord(word, dict, opts) {
    var nonFinal = !!(opts && opts.nonFinal);
    var matraMode = !!(opts && opts.matra);
    var w = normalize(word).replace(/[\s\u060C\u061B\u061F\uFDFa.,!?;:"'()\[\]{}«»\-–—\/\\|]+/g, '');
    if (!w) return { word: w, hijjas: [], wazan: '', variants: [], source: 'guess', guess: true };
    var hit = dictLookup(w, dict);
    var guessHijjas = syllabify(w);
    var guessBase = guessHijjas.map(function (h) { return h.w; });
    var variants, source, guess, izafatWritten = false;
    if (hit) {
      variants = hit.w.slice();
      source = 'dict'; guess = false;
      var lastUnit = tokenize(w).pop();
      var endsVowel = lastUnit && [ALIF, ALIF_MADDA, WAW, YE, BARI_YE, HE, HE_HAMZA]
        .indexOf(lastUnit.base) !== -1;
      var guessLast = guessHijjas[guessHijjas.length - 1];
      hit.w.forEach(function (code) {
        if (endsVowel && guessLast && guessLast.open &&
            code.charAt(code.length - 1) === '2') {
          var shortened = code.slice(0, -1) + '1';
          if (variants.indexOf(shortened) === -1) variants.push(shortened);
          // Sung hazf may drop the final vowel hijja whole
          // (ماہیا -> ما, چکا -> چ) — evidenced mahiya reading.
          if (code.length > 1) {
            var dropped = code.slice(0, -1);
            if (variants.indexOf(dropped) === -1) variants.push(dropped);
          }
        }
      });
      // Alt readings from other sources are evidenced variants too
      // (3,603 entries carried them unused — audit 28 Dec 2026).
      if (hit.entry && Array.isArray(hit.entry.alt)) {
        hit.entry.alt.forEach(function (a) {
          if (a && a.w && variants.indexOf(a.w) === -1) variants.push(a.w);
        });
      }
      // Written izafat zer on a final consonant counts one laghu
      // (وصلِ دل vasal-e-dil = و1 صل2 ِ1; Kartar Singh, Punjabi
      // Pingal p.39 davayya line scans 28 only with it — Gurmukhi
      // has no zer-e-izafat mark, so transcription must write it).
      // Dictionary lookup strips marks, so add it back here; the
      // bare reading stays as a variant.
      if (!endsVowel && lastUnit && hasMark(lastUnit, ZER)) {
        izafatWritten = true;
        variants = hit.w.map(function (code) { return code + '1'; })
          .concat(variants.filter(function (v) {
            return hit.w.map(function (c) { return c + '1'; })
              .indexOf(v) === -1;
          }));
      }
    } else {
      variants = guessVariants(guessHijjas);
      source = 'guess'; guess = true;
    }
    if (hit) {
      // Same medial nun-ghunna weightless variant for dictionary words
      // (see guessVariants): flip the ghunna hijja 2->1 when the code
      // aligns with the guess hijjas and no nasal geminate is involved.
      guessHijjas.forEach(function (h, idx) {
        if (!(h.nasalCoda && h.w === 2 && h.coda.length === 0 &&
              !(h.nucleus && h.nucleus.role === 'VL') &&
              !(guessHijjas[idx + 1] && guessHijjas[idx + 1].onset &&
                'نمݨ'.indexOf(guessHijjas[idx + 1].onset.base) !== -1)))
          return;
        hit.w.forEach(function (code) {
          if (code.length === guessHijjas.length &&
              code.charAt(idx) === '2') {
            var v = code.slice(0, idx) + '1' + code.slice(idx + 1);
            if (variants.indexOf(v) === -1) variants.push(v);
          }
        });
      });
    }

    // Tone-addhak reading (بلھا = بل ھا): never lose it to the dictionary.
    var toneIdx = toneAddhakIndex(guessHijjas);
    var toneCode = null, tonePrimary = false;
    if (toneIdx >= 0) {
      var flipped = guessBase.slice(); flipped[toneIdx] = 2;
      toneCode = flipped.join('');
      if (variants.indexOf(toneCode) === -1) variants.push(toneCode);
      var dictForm = hit && hit.entry && hit.entry.form;
      tonePrimary = USER_CONFIRMED[w] === toneCode ||
        !!(dictForm && String(dictForm).indexOf(SHADDA) !== -1);
      if (tonePrimary) {
        variants = [toneCode].concat(variants.filter(function (v) {
          return v !== toneCode;
        }));
      }
    }

    // Non-final superheavy split: خاک -> 21, کتاب -> 121. A code already
    // carrying the split (دوست dict 21, one guess hijja) stays as is.
    var lastH = guessHijjas[guessHijjas.length - 1];
    // Checked entries keep their book reading mid-misra (ایہ = 2,
    // آرام = 22); final ہ coda is silent/tone, never a sakin split.
    var checkedEntry = hit && hit.entry &&
      String(hit.entry.src || '').indexOf('checked') === 0;
    // Matra (chhand) counting splits EVERY final superheavy/geminate
    // 2+1, misra-final too: بھکّھ/دکّھ = 3 (Asif Khan, Nik Sukk
    // tasveer 143; Taseer p.133 table), واہ/سالاہ/پوہ = وا2 ہ1 etc.
    // (soratha 11+13 only scans so; Nabha p.80). Ghazal taqti keeps
    // the final hijja at 2 (دسّ, واہ) unless mid-misra.
    // Unmarked final geminate known only from the dictionary form
    // (بھکھ form بھِکّھ, دکھ form دُکّھ — 450 entries; users type
    // unmarked, audit 28 Dec 2026): matra counts it 2+1 too.
    var dictFormStr = hit && hit.entry && hit.entry.form
      ? String(hit.entry.form) : '';
    var formFinalGem = /[ّੱ][^ّੱاےویؤئہں]{0,2}$/.test(dictFormStr) &&
      !lastH.closedByAddhak;
    // Final ہ = ā after glide ی/و (آریہ، آوہ) is a vowel, not a coda:
    // never split it. After ا (چاہ، واہ) it is a coda and splits.
    var heAaFinal = /[یو]ہ$/.test(w);
    // Final CVVC by spelling: long vowel + ONE final consonant
    // (رام، تاب، مان، واہ، خاک) splits 2+1. حاضر (ا + ض + ر) ends
    // CVC ضر = 2, no split — guess syllabify merges it into one
    // superheavy hijja and must not drive the split (davayya 28).
    var bareW = stripMarks(w);
    var finalCVVC = /[اآویے][^اآویےہں]ھ?$/.test(bareW) ||
      /[او]ہ$/.test(bareW);
    var splitFinal = (nonFinal || matraMode) &&
      (finalCVVC ||
       (izafatWritten && guessHijjas.length > 1 &&
        guessHijjas[guessHijjas.length - 2].nucleus &&
        guessHijjas[guessHijjas.length - 2].nucleus.role === 'VL') ||
       (matraMode && (lastH.closedByAddhak || formFinalGem))) &&
      !checkedEntry && !heAaFinal &&
      !(lastH.coda.length && lastH.coda[lastH.coda.length - 1].base === HE &&
        !matraMode);
    if (splitFinal) {
      var seen = {};
      variants = variants.map(function (code) {
        // Split by final-hijja shape, not code length: codes already
        // carrying an INTERNAL split (آسمان 212) still split final
        // (212 -> 2121); the old length guard skipped 1,961 entries.
        if (izafatWritten && code.length > 1 &&
            code.charAt(code.length - 1) === '1' &&
            code.charAt(code.length - 2) === '2')
          return code.slice(0, -1) + '11'; // کتابِ 121 -> 1211
        if (code.charAt(code.length - 1) === '2') return code + '1';
        return code;
      }).filter(function (code) {
        if (seen[code]) return false; seen[code] = true; return true;
      });
      // Unsplit reading stays an evidenced variant (سد/دس in book
      // lines scan 2, not 2+1 — liberty the fitting may choose).
      variants.slice().forEach(function (code) {
        if (code.length > 1 && code.slice(-2) === '21') {
          var un = code.slice(0, -1);
          if (variants.indexOf(un) === -1) variants.push(un);
        }
      });
    }
    // Caller may force a variant code (matra target fitting picks the
    // evidenced hazf/liberty reading that reaches the form/book count).
    if (opts && opts.code && variants.indexOf(opts.code) !== -1) {
      variants = [opts.code].concat(variants.filter(function (v) {
        return v !== opts.code;
      }));
    }
    var primary = variants[0];

    // Display boxes. Checked hijja texts and the user-confirmed
    // tone-addhak split win; otherwise the phonetic DP split for the
    // primary code (parseHijjaTexts) — never mechanical chunking,
    // which mislabelled میاں/لاون/سہن (28 Dec 2026 correction).
    var boxes = null;
    if (hit && hit.entry && Array.isArray(hit.entry.hijja) &&
        hit.entry.hijja.length === primary.length) {
      boxes = hit.entry.hijja.map(function (t, idx) {
        return { text: t, w: Number(primary.charAt(idx)) || 1 };
      });
    }
    if (!boxes && izafatWritten && hit && hit.entry &&
        Array.isArray(hit.entry.hijja) &&
        hit.entry.hijja.length === primary.length - 1) {
      // وصلِ boxes: و1 صل2 ِ1 — izafat vowel its own laghu box.
      boxes = hit.entry.hijja.map(function (t, idx) {
        return { text: t, w: Number(primary.charAt(idx)) || 1 };
      });
      boxes.push({ text: ZER, w: 1 });
    }
    if (!boxes && tonePrimary && primary === toneCode &&
        primary.length === guessHijjas.length) {
      boxes = guessHijjas.map(function (h, idx) {
        return { text: h.text, w: Number(primary.charAt(idx)) || h.w };
      });
      var toneOnset = guessHijjas[toneIdx + 1].onset;
      // Geminated consonant appears in BOTH hijjas (user-confirmed
      // 27 Dec 2026, written by him as "بل 2 لھا 2"): first hijja closes
      // with sakin ل, second opens with the same ل again: بل / لھا.
      boxes[toneIdx].text += toneOnset.base;              // ب + ل = بل
      // boxes[toneIdx + 1] stays لھا unchanged.
    }
    if (!boxes && splitFinal && lastH.closedByAddhak &&
        lastH.coda.length && primary.length === guessHijjas.length + 1) {
      // Final geminate in matra counting: geminate in BOTH boxes,
      // like بل/لھا — بھکّھ = بھکّ2 کھ1, دسّ = دسّ2 س1.
      var gem = lastH.coda[lastH.coda.length - 1];
      boxes = guessHijjas.slice(0, -1).map(function (h, idx) {
        return { text: h.text, w: Number(primary.charAt(idx)) || 1 };
      });
      boxes.push(
        { text: (lastH.headText || '') + gem.base + SHADDA, w: 2 },
        { text: gem.base + (gem.aspirate ? DO_CHASHMI_HE : ''), w: 1 });
    }
    if (!boxes && formFinalGem && primary.slice(-2) === '21') {
      // بھکھ = بھکّ2 کھ1, سد = سدّ2 د1: geminate in both boxes.
      var gemMatch = w.match(/^(.*?)(.)(ھ?)$/);
      if (gemMatch) {
        var headBoxes = guessHijjas.slice(0, -1).map(function (h, idx) {
          return { text: h.text, w: Number(primary.charAt(idx)) || 1 };
        });
        // guessHijjas may be one hijja (بھکھ) — head is the word minus
        // final cluster; earlier hijjas only when code has more digits.
        boxes = (primary.length > 2 ? headBoxes : []).concat([
          { text: (primary.length > 2 ? lastH.headText || gemMatch[1]
                                      : gemMatch[1]) +
                  gemMatch[2] + SHADDA, w: 2 },
          { text: gemMatch[2] + gemMatch[3], w: 1 }]);
        if (boxes.length !== primary.length) boxes = null;
      }
    }
    if (!boxes) {
      var parsed = parseHijjaTexts(w, primary);
      if (parsed && parsed.length === primary.length) {
        boxes = parsed.map(function (t, idx) {
          return { text: t, w: Number(primary.charAt(idx)) || 1 };
        });
      }
    }
    if (!boxes && splitFinal) {
      var parts = splitSuperheavyTexts(lastH);
      var pw = function (idx) { return Number(primary.charAt(idx)) || 1; };
      if (primary.length === guessHijjas.length + 1 && parts[1]) {
        boxes = guessHijjas.slice(0, -1).map(function (h, idx) {
          return { text: h.text, w: pw(idx) };
        });
        boxes.push({ text: parts[0], w: pw(boxes.length) },
                   { text: parts[1], w: pw(boxes.length + 1) });
      }
    }
    if (!boxes) {
      if (hit) {
        var texts = chunkHijjaTexts(w, primary.length, guessHijjas);
        boxes = texts.map(function (t, idx) {
          return { text: t, w: Number(primary.charAt(idx)) || 1 };
        });
      } else if (primary.length === guessHijjas.length) {
        boxes = guessHijjas.map(function (h, idx) {
          return { text: h.text, w: Number(primary.charAt(idx)) || h.w };
        });
      } else {
        // Dropped-hijja code (قدماں sung as one guru): boxes must sum
        // to the code, never to the guess hijjas (jhook card bug).
        boxes = [{ text: w, w: primary.split('').reduce(function (a, d) {
          return a + Number(d);
        }, 0) }];
      }
    }
    return {
      word: w,
      hijjas: boxes,
      wazan: primary,
      variants: variants,
      source: source,
      guess: guess,
      // Sound-combination rules (user-supplied texts 27 Dec 2026):
      // ڑ, hamza (ء ئ ؤ) and bari ye ے never occur word-initially in
      // Punjabi. A token starting with one is likely a spelling/OCR
      // error. Weight is still computed; the flag lets the UI say so
      // instead of silently weighting it.
      suspect: w.charAt(0) === '\u0691' ? 'ra-initial'
        : (w.charAt(0) === '\u0621' || w.charAt(0) === HAMZA_YE ||
           w.charAt(0) === HAMZA_WAW) ? 'hamza-initial'
        : w.charAt(0) === BARI_YE ? 'bari-ye-initial' : null
    };
  }

  function splitWords(text) {
    // ﷺ ligature is never a word, even attached to one (عالمﷺ -> عالم).
    return normalize(text).replace(/\uFDFa/g, ' ')
      .split(/[\s\u060C\u061B\u061F\u06D4.,!?;:"'()\[\]{}«»\-–—\/\\|]+/)
      .filter(function (x) { return x.length > 0; });
  }

  /* ------------------------------------------------------------------ *
   * PA.analyzeMisra(text, dict)
   * -> { text, words:[analyzeWord...], wazan (primary concat),
   *      variants:[combined codes, primary first, capped],
   *      guessWords: n }
   * Combined variants: cartesian product of per-word variants, capped at
   * 128, ordered by total variant-index (primary readings first).
   * ------------------------------------------------------------------ */
  function analyzeMisra(text, dict) {
    var rawWords = splitWords(text);
    var words = rawWords.map(function (w, idx) {
      return analyzeWord(w, dict, { nonFinal: idx < rawWords.length - 1 });
    });
    var combos = [{ code: '', rank: 0 }];
    words.forEach(function (word) {
      var next = [];
      combos.forEach(function (c) {
        word.variants.forEach(function (v, vi) {
          next.push({ code: c.code + v, rank: c.rank + vi });
        });
      });
      next.sort(function (a, b) { return a.rank - b.rank; });
      combos = next.slice(0, 128);
    });
    var seen = {}, variants = [];
    combos.forEach(function (c) {
      if (!seen[c.code]) { seen[c.code] = true; variants.push(c.code); }
    });
    return {
      text: normalize(text),
      words: words,
      wazan: words.map(function (w) { return w.wazan; }).join(''),
      variants: variants,
      guessWords: words.filter(function (w) { return w.guess; }).length,
      suspectWords: words.filter(function (w) { return w.suspect; }).length
    };
  }

  /* ------------------------------------------------------------------ *
   * Bahr data — extracted, not invented. See header + bahrs.json.
   * ------------------------------------------------------------------ */
  var BAHRS = /*__BAHRS__*/[{"name":"بحر ہزج مثمن سالم","afaail":["مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن"],"pattern":"1222122212221222"},{"name":"بحر ہزج مثمن محذوف","afaail":["مفاعیلن","مفاعیلن","مفاعیلن","فعولن"],"pattern":"122212221222122"},{"name":"بحر ہزج مثمن مقبوض","afaail":["مفاعلن","مفاعلن","مفاعلن","مفاعلن"],"pattern":"1212121212121212"},{"name":"بحر ہزج مثمن اشتر","afaail":["فاعلن","مفاعیلن","فاعلن","مفاعیلن"],"pattern":"21212222121222"},{"name":"بحر ہزج مثمن مقبوض سالم","afaail":["مفاعلن","مفاعیلن","مفاعلن","مفاعیلن"],"pattern":"1212122212121222"},{"name":"بحر ہزج مثمن اخرب مکفوف سالم","afaail":["مفعولُ","مفاعیل","مفاعیل","مفاعیلن"],"pattern":"2211221221222"},{"name":"بحر ہزج مثمن اخرب سالم","afaail":["مفعولُ","مفاعیلن","مفعولُ","مفاعیلن"],"pattern":"22112222211222"},{"name":"بحر ہزج مثمن اخرب مکفوف محذوف","afaail":["مفعولُ","مفاعیلُ","مفاعیلُ","فعولن"],"pattern":"22112211221122"},{"name":"بحر ہزج مسدس سالم","afaail":["مفاعیلن","مفاعیلن","مفاعیلن"],"pattern":"122212221222"},{"name":"بحر ہزج مسدس محذوف","afaail":["مفاعیلن","مفاعیلن","فعولن"],"pattern":"12221222122"},{"name":"بحر ہزج مسدس اخرب مقبوض محذوف","afaail":["مفعول","مفاعلن","فعولن"],"pattern":"221212122"},{"name":"بحر ہزج مسدس اخرم اشتر محذوف","afaail":["مفعولن","فاعلن","فعولن"],"pattern":"222212122"},{"name":"بحر ہزج مربع اشتر مقبوض مضاعف","afaail":["فاعلن","مفاعلن","فاعلن","مفاعلن"],"pattern":"21212122121212"},{"name":"بحر ہزج مربع محذوف","afaail":["مفاعیلن","فعولن"],"pattern":"1222122"},{"name":"بحر ہزج مربع محذوف مضاعف","afaail":["مفاعیلن","فعولن","مفاعیلن","فعولن"],"pattern":"12221221222122"},{"name":"بحر رجز مثمن سالم","afaail":["مستفعلن","مستفعلن","مستفعلن","مستفعلن"],"pattern":"2212221222122212"},{"name":"بحر رجز مثمن مطوی","afaail":["مفتعلن","مفتعلن","مفتعلن","مفتعلن"],"pattern":"2112211221122112"},{"name":"بحر رجز مثمن مطوی مخبون","afaail":["مفتعلن","مفاعلن","مفتعلن","مفاعلن"],"pattern":"2112121221121212"},{"name":"بحر رجز مثمن مخبون مطوی","afaail":["مفاعلن","مفتعلن","مفاعلن","مفتعلن"],"pattern":"1212211212122112"},{"name":"بحر رجز مسدس سالم","afaail":["مستفعلن","مستفعلن","مستفعلن"],"pattern":"221222122212"},{"name":"بحر رجز مسدس مطوی","afaail":["مفتعلن","مفتعلن","مفتعلن"],"pattern":"211221122112"},{"name":"بحر رمل مثمن سالم","afaail":["فاعلاتن","فاعلاتن","فاعلاتن","فاعلاتن"],"pattern":"2122212221222122"},{"name":"بحر رمل مثمن محذوف","afaail":["فاعلاتن","فاعلاتن","فاعلاتن","فاعلن"],"pattern":"212221222122212"},{"name":"بحر رمل مثمن سالم مخبون محذوف","afaail":["فاعلاتن","فعِلاتن","فعِلاتن","فعِلن"],"pattern":"212211221122112"},{"name":"بحر رمل مثمن مشکول","afaail":["فعِلاتُ","فاعلاتن","فعِلاتُ","فاعلاتن"],"pattern":"1121212211212122"},{"name":"بحر رمل مثمن مخبون","afaail":["فعلاتن","فعلاتن","فعلاتن","فعلاتن"],"pattern":"1122112211221122"},{"name":"بحر رمل مسدس سالم","afaail":["فاعلاتن","فاعلاتن","فاعلاتن"],"pattern":"212221222122"},{"name":"بحر رمل مسدس محذوف","afaail":["فاعلاتن","فاعلاتن","فاعلن"],"pattern":"21222122212"},{"name":"بحر رمل مسدس سالم مخبون محذوف","afaail":["فاعلاتن","فعِلاتن","فعِلن"],"pattern":"21221122112"},{"name":"بحر رمل مسدس مخبون","afaail":["فعلاتن","فعلاتن","فعلاتن"],"pattern":"112211221122"},{"name":"بحر متقارب مثمن سالم","afaail":["فعولن","فعولن","فعولن","فعولن"],"pattern":"122122122122"},{"name":"بحر متقارب مثمن سالم مضاعف","afaail":["فعولن","فعولن","فعولن","فعولن","فعولن","فعولن","فعولن","فعولن"],"pattern":"122122122122122122122122"},{"name":"بحر متقارب مثمن محذوف","afaail":["فعولن","فعولن","فعولن","فعو"],"pattern":"12212212212"},{"name":"بحر متقارب مثمن اثرم مقبوض","afaail":["فاع","فعولُ","فعولُ","فعولن"],"pattern":"2121121122"},{"name":"بحر متقارب مثمن اثرم مقبوض محذوف","afaail":["فاع","فعولُ","فعولُ","فعو"],"pattern":"212112112"},{"name":"بحر متقارب مثمن اثرم مقبوض مضاعف","afaail":["فاع","فعولُ","فعولُ","فعولُ","فعولُ","فعولُ","فعولُ","فعولن"],"pattern":"2121121121121121121122"},{"name":"بحر متقارب مثمن اثرم مقبوض محذوف مضاعف","afaail":["فاع","فعولُ","فعولُ","فعولُ","فعولُ","فعولُ","فعولُ","فعو"],"pattern":"212112112112112112112"},{"name":"بحر متقارب مسدس سالم","afaail":["فعولن","فعولن","فعولن"],"pattern":"122122122"},{"name":"بحر متقارب مسدس محذوف","afaail":["فعولن","فعولن","فعو"],"pattern":"12212212"},{"name":"بحر متقارب مربع اثلم سالم مضاعف","afaail":["فعلن","فعولن","فعلن","فعولن"],"pattern":"2212222122"},{"name":"بحر متدارک مثمن سالم","afaail":["فاعلن","فاعلن","فاعلن","فاعلن"],"pattern":"212212212212"},{"name":"بحر متدارک مثمن مخبون","afaail":["فعِلن","فعِلن","فعِلن","فعِلن"],"pattern":"112112112112"},{"name":"بحر متدارک مثمن مخبون مضاعف","afaail":["فعِلن","فعِلن","فعِلن","فعِلن","فعِلن","فعِلن","فعِلن","فعِلن"],"pattern":"112112112112112112112112"},{"name":"بحر متدارک مثمن سالم مقطوع","afaail":["فاعلن","فاعلن","فاعلن","فعلن"],"pattern":"21221221222"},{"name":"بحر متدارک مسدس سالم","afaail":["فاعلن","فاعلن","فاعلن"],"pattern":"212212212"},{"name":"بحر کامل مثمن سالم","afaail":["متفاعلن","متفاعلن","متفاعلن","متفاعلن"],"pattern":"11212112121121211212"},{"name":"بحر کامل مسدس سالم","afaail":["متفاعلن","متفاعلن","متفاعلن"],"pattern":"112121121211212"},{"name":"بحر وافر مثمن سالم","afaail":["مفاعلتن","مفاعلتن","مفاعلتن","مفاعلتن"],"pattern":"12112121121211212112"},{"name":"بحر وافر مسدس سالم","afaail":["مفاعلتن","مفاعلتن","مفاعلتن"],"pattern":"121121211212112"},{"name":"بحر وافر مسدس مقطوف","afaail":["مفاعلتن","مفاعلتن","فعولن"],"pattern":"1211212112122"},{"name":"بحر مضارع مثمن مکفوف محذوف","afaail":["مفاعیل","فاعلات","مفاعیل","فاعلن"],"pattern":"122212122212"},{"name":"بحر مضارع مثمن اخرب","afaail":["مفعولُ","فاعلاتن","مفعولُ","فاعلاتن"],"pattern":"22121222212122"},{"name":"بحر مضارع مثمن اخرب مکفوف محذوف","afaail":["مفعولُ","فاعلاتُ","مفاعیلُ","فاعلن"],"pattern":"22121211221212"},{"name":"بحر مضارع مسدس اخرب مکفوف","afaail":["مفعول","فاعلاتُ","مفاعیلن"],"pattern":"2221211222"},{"name":"بحر مجتث مثمن مخبون","afaail":["مفاعلن","فعِلاتن","مفاعلن","فعلاتن"],"pattern":"1212112212121122"},{"name":"بحر مجتث مثمن مخبون محذوف","afaail":["مفاعلن","فعِلاتن","مفاعلن","فعِلن"],"pattern":"121211221212112"},{"name":"بحر مجتث مسدس مخبون","afaail":["مفاعلن","فعلاتن","مفاعلن"],"pattern":"121211221212"},{"name":"بحر منسرح مثمن مطوی مکسوف","afaail":["مفتعلن","فاعلن","مفتعلن","فاعلن"],"pattern":"21122122112212"},{"name":"بحر منسرح مثمن مطوی موقوف مکسوف","afaail":["مفتعلن","فاعلاتُ","مفتعلن","فاعلن"],"pattern":"211221212112212"},{"name":"بحر منسرح مثمن مطوی منحور","afaail":["مفتعلن","فاعلاتُ","مفتعلن","فع"],"pattern":"2112212121122"},{"name":"بحر منسرح مسدس مطوی مکسوف","afaail":["مفتعلن","فاعلن","مفتعلن"],"pattern":"21122122112"},{"name":"بحر مقتضب مثمن مطوی","afaail":["فاعلاتُ","مفتعلن","فاعلاتُ","مفتعلن"],"pattern":"2121211221212112"},{"name":"بحر سریع مسدس مطوی مکسوف","afaail":["مفتعلن","مفتعلن","فاعلن"],"pattern":"21122112212"},{"name":"بحر سریع مسدس مخبون مکسوف","afaail":["مستفعلن","مستفعلن","فعولن"],"pattern":"22122212122"},{"name":"بحر خفیف مسدس مخبون","afaail":["فعلاتن","مفاعلن","فعلاتن"],"pattern":"112212121122"},{"name":"بحر خفیف مسدس مخبون محذوف","afaail":["فاعلاتن","مفاعلن","فعِلن"],"pattern":"21221212112"},{"name":"بحر خفیف مسدس سالم مخبون مقلوع محذوف","afaail":["فاعلاتن","مفاعلن","فع"],"pattern":"212212122"},{"name":"بحر طویل مثمن سالم","afaail":["فعولن","مفاعیلن","فعولن","مفاعیلن"],"pattern":"12212221221222"},{"name":"بحر طویل مثمن سالم مقبوض","afaail":["فعولن","مفاعیلن","فعولن","مفاعلن"],"pattern":"12212221221212"},{"name":"بحر طویل مثمن مقبوض","afaail":["فعولن","مفاعلن","فعولن","مفاعلن"],"pattern":"12212121221212"},{"name":"بحر مدید مثمن سالم","afaail":["فاعلاتن","فاعلن","فاعلاتن","فاعلن"],"pattern":"21222122122212"},{"name":"بحر مدید مثمن مخبون","afaail":["فعِلاتن","فعِلُن","فعِلاتن","فعِلُن"],"pattern":"11221121122112"},{"name":"بحر مدید مثمن سالم مخبون","afaail":["فاعلاتن","فعِلن","فاعلاتن","فعِلن"],"pattern":"21221122122112"},{"name":"بحر بسیط مثمن سالم","afaail":["مستفعلن","فاعلن","مستفعلن","فاعلن"],"pattern":"22122122212212"},{"name":"بحر بسیط مثمن مخبون","afaail":["مفاعلن","فعِلن","مفاعلن","فعِلن"],"pattern":"12121121212112"},{"name":"بحر قریب مسدس اخرب مکفوف","afaail":["مفعول","مفاعیل","فاعلاتن"],"pattern":"221222122"},{"name":"بحر جدید مسدس سالم","afaail":["فاعلاتن","فاعلاتن","مستفعلن"],"pattern":"212221222212"},{"name":"بحر جدید مسدس مخبون","afaail":["فعلاتن","فعلاتن","مفاعلن"],"pattern":"112211221212"},{"name":"بحر مشاکل مسدس سالم","afaail":["فاعلاتن","مفاعیلن","مفاعیلن"],"pattern":"212212221222"},{"name":"بحر مشاکل مسدس مکفوف محذوف","afaail":["فاعلاتُ","مفاعیل","فعولن"],"pattern":"2121122122"},{"name":"بحر جمیل مثمن سالم","afaail":["مفاعلاتن","مفاعلاتن","مفاعلاتن","مفاعلاتن"],"pattern":"12122121221212212122"},{"name":"بحر جمیل مسدس سالم","afaail":["مفاعلاتن","مفاعلاتن","مفاعلاتن"],"pattern":"121221212212122"},{"name":"بحر جمیل مربع سالم","afaail":["مفاعلاتن","مفاعلاتن"],"pattern":"1212212122"},{"name":"بحر رمل مثمن مخبون محذوف مقطوع","afaail":["فاعلاتن","فعِلاتن","فعِلاتن","فعلن"],"pattern":"21221122112222"},{"name":"بحر رمل مثمن مخبون محذوف","afaail":["فعِلاتن","فعِلاتن","فعِلاتن","فعِلن"],"pattern":"112211221122112"},{"name":"بحر رمل مثمن مخبون محذوف مقطوع","afaail":["فعِلاتن","فعِلاتن","فعِلاتن","فعلن"],"pattern":"11221122112222"},{"name":"بحر رمل مسدس مخبون محذوف","afaail":["فعِلاتن","فعِلاتن","فعِلن"],"pattern":"11221122112"},{"name":"بحر رمل مسدس مخبون محذوف مقطوع","afaail":["فاعلاتن","فعِلاتن","فعلن"],"pattern":"2122112222"},{"name":"بحر متدارک مربع مخلع مضاعف","afaail":["فاعلن","فعو","فاعلن","فعو"],"pattern":"2121221212"},{"name":"بحر مضارع مثمن سالم","afaail":["مفاعیلن","فاعلاتن","مفاعیلن","فاعلاتن"],"pattern":"1222212212222122"},{"name":"بحر مضارع مثمن اخرب محذوف","afaail":["مفعول","فاعلاتن","مفعول","فاعلن"],"pattern":"22212222212"},{"name":"بحر مجتث مثمن سالم","afaail":["مستفعلن","فاعلاتن","مستفعلن","فاعلاتن"],"pattern":"2212212222122122"},{"name":"بحر مجتث مثمن مخبون محذوف مقطوع","afaail":["مفاعلن","فعِلاتن","مفاعلن","فعلن"],"pattern":"12121122121222"},{"name":"بحر منسرح مثمن سالم","afaail":["مستفعلن","مفعولاتُ","مستفعلن","مفعولاتُ"],"pattern":"2212222122122221"},{"name":"بحر مقتضب مثمن سالم","afaail":["مفعولاتُ","مستفعلن","مفعولاتُ","مستفعلن"],"pattern":"2221221222212212"},{"name":"بحر سریع مسدس سالم","afaail":["مستفعلن","مستفعلن","مفعولاتُ"],"pattern":"221222122221"},{"name":"بحر خفیف مثمن سالم","afaail":["فاعلاتن","مستفعلن","فاعلاتن","مستفعلن"],"pattern":"2122221221222212"},{"name":"بحر خفیف مسدس سالم","afaail":["فاعلاتن","مستفعلن","فاعلاتن"],"pattern":"212222122122"},{"name":"بحر خفیف مسدس مخبون محذوف مقطوع","afaail":["فاعلاتن","مفاعلن","فعلن"],"pattern":"2122121222"},{"name":"بحر قریب مسدس سالم","afaail":["مفاعیلن","مفاعیلن","فاعلاتن"],"pattern":"122212222122"},{"name":"بحر ہزج مربع اشتر","afaail":["فاعلن","مفاعیلن"],"pattern":"2121222"},{"name":"بحر ہزج مربع سالم","afaail":["مفاعیلن","مفاعیلن"],"pattern":"12221222"},{"name":"بحر ہزج مثمن مقبوض محذوف","afaail":["مفاعلن","مفاعلن","مفاعلن","فعو"],"pattern":"12121212121212"},{"name":"بحر رمل مربع سالم","afaail":["فاعلاتن","فاعلاتن"],"pattern":"21222122"},{"name":"بحر متقارب مربع سالم","afaail":["فعولن","فعولن"],"pattern":"122122"},{"name":"بحر کامل مربع سالم","afaail":["متفاعلن","متفاعلن"],"pattern":"1121211212"},{"name":"بحر طویل مربع سالم","afaail":["فعولن","مفاعیلن"],"pattern":"1221222"},{"name":"بحر مدید مربع سالم","afaail":["فاعلاتن","فاعلن"],"pattern":"2122212"},{"name":"بحر ہزج مثمن سالم مضاعف","afaail":["مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن","مفاعیلن"],"pattern":"12221222122212221222122212221222"},{"name":"بحر ہزج مسدس مقبوض","afaail":["مفاعلن","مفاعلن","مفاعلن"],"pattern":"121212121212"},{"name":"بحر متدارک مثمن محذوف مضاعف","afaail":["فاعلن","فاعلن","فاعلن","فع","فاعلن","فاعلن","فاعلن","فع"],"pattern":"21221221222122122122"},{"name":"بحر زمزمہ / متدارک مثمن مضاعف","afaail":["فعلن","فعلن","فعلن","فعلن","فعلن","فعلن","فعلن","فعلن"],"pattern":"2222222222222222"},{"name":"بحر رباعی اخرب ۱","afaail":["مفعول","مفاعیلن","مفعولن","فع"],"pattern":"2212222222"},{"name":"بحر رباعی اخرب ۳","afaail":["مفعول","مفاعیلن","مفعول","فعِل"],"pattern":"2212222212"},{"name":"بحر رباعی اخرب ۵","afaail":["مفعول","مفاعیل","مفاعیلن","فع"],"pattern":"2212212222"},{"name":"بحر رباعی اخرب ۷","afaail":["مفعول","مفاعیل","مفاعیل","فعِل"],"pattern":"2212212212"},{"name":"بحر رباعی اخرب ۹","afaail":["مفعول","مفاعلن","مفاعیلن","فع"],"pattern":"22121212222"},{"name":"بحر رباعی اخرب ۱۱","afaail":["مفعول","مفاعلن","مفاعیل","فعِل"],"pattern":"22121212212"},{"name":"بحر رباعی اخرم ۱","afaail":["مفعولن","مفعولن","مفعولن","فع"],"pattern":"2222222222"},{"name":"بحر رباعی اخرم ۳","afaail":["مفعولن","مفعولن","مفعول","فعِل"],"pattern":"2222222212"},{"name":"بحر رباعی اخرم ۵","afaail":["مفعولن","مفعول","مفاعیلن","فع"],"pattern":"2222212222"},{"name":"بحر رباعی اخرم ۷","afaail":["مفعولن","مفعول","مفاعیل","فعِل"],"pattern":"2222212212"},{"name":"بحر رباعی اخرم ۹","afaail":["مفعولن","فاعلن","مفاعیلن","فع"],"pattern":"22221212222"},{"name":"بحر رباعی اخرم ۱۱","afaail":["مفعولن","فاعلن","مفاعیل","فعِل"],"pattern":"22221212212"},{"name":"بحر ہندی / متقارب مثمن مضاعف","afaail":["فعلن","فعلن","فعلن","فعلن","فعلن","فعلن","فعلن","فع"],"pattern":"222222222222222"}];

  /* ------------------------------------------------------------------ *
   * PA.matchBahrs(text, dict, opts?)
   * Ranked [{ name, afaail:[...], pattern, cost, exact, aligned:[code per
   * word], guessWords }] best first. DP over words x pattern position,
   * choosing each word's best variant; cost = digit mismatches.
   *  - Final hijja free (Urdu practice): a mismatch on the very last
   *    pattern digit costs 0.
   *  - One extra final sakin hijja beyond the pattern also costs 0
   *    (mustamal-buhoor general rule: آخری رکن کے بعد ایک ساکن حرف کی اجازت).
   *  - Other length differences cost 2 per hijja.
   * exact === (cost === 0). Nothing is labelled verified; guessWords tells
   * the UI how much of the fit rests on guessed wazan.
   * ------------------------------------------------------------------ */
  function matchOneBahr(words, bahr) {
    var pattern = bahr.pattern, P = pattern.length, n = words.length;
    // dp[i] = Map patternPos -> {cost, prevPos, code}
    var layers = [new Map([[0, { cost: 0, prev: -1, code: null }]])];
    for (var i = 0; i < n; i++) {
      var cur = new Map();
      layers[i].forEach(function (state, pos) {
        words[i].variants.forEach(function (code) {
          var cost = state.cost;
          for (var d = 0; d < code.length; d++) {
            var p = pos + d;
            if (p < P) {
              var isFinalDigit = (i === n - 1) && (p === P - 1) &&
                                 (d === code.length - 1);
              if (!isFinalDigit && code.charAt(d) !== pattern.charAt(p)) cost += 1;
            } else if (p === P && i === n - 1 && d === code.length - 1) {
              // extra final sakin: free
            } else cost += 2;
          }
          var np = pos + code.length;
          var old = cur.get(np);
          if (!old || cost < old.cost)
            cur.set(np, { cost: cost, prev: pos, code: code });
        });
      });
      layers.push(cur);
    }
    var best = null;
    layers[n].forEach(function (state, pos) {
      var total = state.cost;
      if (pos < P) total += (P - pos) * 2;
      // pos === P+1 with the extra digit already free-handled above;
      // pos > P+1 already paid 2 per extra digit.
      if (!best || total < best.cost) best = { cost: total, pos: pos };
    });
    var aligned = new Array(n), pos = best.pos;
    for (var j = n - 1; j >= 0; j--) {
      var st = layers[j + 1].get(pos);
      aligned[j] = st.code;
      pos = st.prev;
    }
    return { cost: best.cost, aligned: aligned };
  }

  function matchBahrs(text, dict, opts) {
    var limit = (opts && opts.limit) || 10;
    var misra = analyzeMisra(text, dict);
    if (!misra.words.length) return [];
    var results = BAHRS.map(function (bahr) {
      var m = matchOneBahr(misra.words, bahr);
      return {
        name: bahr.name,
        afaail: bahr.afaail.slice(),
        pattern: bahr.pattern,
        cost: m.cost,
        exact: m.cost === 0,
        aligned: m.aligned,
        guessWords: misra.guessWords
      };
    });
    results.sort(function (a, b) {
      return a.cost - b.cost ||
             Math.abs(a.pattern.length - misra.wazan.length) -
             Math.abs(b.pattern.length - misra.wazan.length) ||
             (a.name < b.name ? -1 : 1);
    });
    return results.slice(0, limit);
  }

  /* ------------------------------------------------------------------ *
   * Chhand (matra) forms.
   *
   * Rules below are stated in our own words from factual counts in:
   * Javed Sadiq, chhandabandi (Punjabi aruuz) article, supplied by the
   * owner via punjabiandpunjab.com (reference-only wording; see
   * SOURCES.md), combined with the earlier project research and the
   * book-reading notes of 27 Dec 2026 (reports/book-notes-*.md:
   * Taseer, Joginder Singh, Kartar Singh, Kahn Singh Nabha (PD),
   * Asif Khan, Jamil Ahmad Pal — counts/rules in own words only,
   * conflicts labelled per source, never silently merged).
   *
   * Matra counting: laghu = 1, guru = 2, counted by pronunciation.
   * A superheavy ending (long vowel + final consonant) counts 2+1 in
   * matra counting even at the end of a misra: ہیر = ہی(2) ر(1),
   * فرید = ف(1) ری(2) د(1); a short closed hijja counts 2:
   * وارث = وا(2) رث(2), اَمُل = ا(1) مل(2), سوہنی = سو(2) ہ(1) نی(2).
   * (In ghazal-bahr matching the misra-final superheavy stays 2, the
   * aruuz convention; matra mode therefore analyses every word with
   * the non-final split.)
   *
   * Chaal: in matrik chhand only the laghu/guru at the bisram (pause)
   * and at the end are bound; the rest is free as long as the total
   * count is complete. A word split across the bisram is the defect
   * called shikast-e-narwa and is flagged.
   * ------------------------------------------------------------------ */
  var CHHAND_SOURCE = 'Javed Sadiq, chhandabandi article (via ' +
    'punjabiandpunjab.com), rules in own words; see SOURCES.md';
  var FORMS = [
    { id: 'bait', name: 'بینت / بیت (ہیر والا)', misras: 4, total: 40, qafiya: 'all', group: 'matra',
      bisram: [20, 20], liberty: [38, 42], ending: null,
      bisramVariants: [[20, 20], [19, 20], [20, 19], [21, 20],
                       [20, 21], [19, 19], [21, 21], [19, 21],
                       [21, 19]],
      sourceNote: 'book-notes: Taseer pp.83-88 + Asif Khan + Diwakar ' +
        'p.167 (Waris 20+20 or 19+20) + Kartar Singh (bisram never ' +
        'before 19, liberty 38-42)',
      note: 'چار مصرعے؛ معیاری تول 40 ماترے، وسرام 20 پر (20 + 20)۔ ' +
            'شاعر 38 سے 42 تک کی کھُلھ لیتے ہیں؛ وارث شاہ کی ہیر میں ' +
            '41 ماترے اور وسرام 19 + 20 بھی ملتا ہے۔ ایک کتاب کے ' +
            'مطابق وسرام 19 ماترے سے پہلے نہیں آتا۔ پرانی صورتیں ' +
            '26، 27، 28 ماترے کی بھی ہیں، یہ صورت صرف ہیر والی ہے۔' },
    { id: 'dohra', name: 'دوہڑا', misras: 2, total: 24, qafiya: 'all', group: 'matra',
      bisram: [13, 11], ending: [1],
      note: 'ہر مصرع 24 ماترے، وسرام 13 پر، آخر میں لگھو (1) چال ہے۔' },
    { id: 'soratha', name: 'سورٹھا', misras: 2, total: 24, qafiya: 'bisram', group: 'matra',
      bisram: [11, 13], ending: null,
      note: 'دوہڑے کا الٹ: 11 + 13؛ قافیہ آخر میں نہیں، پہلے وسرام پر آتا ہے۔' },
    { id: 'davayya', group: 'matra', name: 'دویّا', misras: 4, total: 28,
      bisram: [16, 12], ending: [2, 2],
      sourceNote: 'book-notes: Taseer p.88 / Asif Khan / Pingal books ' +
        '28=16+12 end two guru; Diwakar: end guru, end two guru is ' +
        'sar/lalit pad — conflict labelled',
      note: 'چار مصرعے، ہر مصرع 28 ماترے، وسرام 16 پر (16 + 12)، ' +
            'آخر میں دو گرو (2، 2)۔ ایک قدیم کتاب میں آخر ایک گرو ' +
            'ہے اور دو گرو والی صورت کا نام لالت پد ہے؛ اختلاف ' +
            'نوٹ میں رکھا ہے۔' },
    { id: 'bishanpada', group: 'matra', name: 'بشن پدا', misras: 4, total: 28,
      bisram: [16, 12], ending: null,
      note: 'چار مصرعے، ہر مصرع 28 ماترے، وسرام 16 پر۔' },
    { id: 'sad', group: 'matra', name: 'سد', misras: 4, total: 28,
      bisram: [16, 12], ending: null,
      note: 'چار مصرعے، ہر مصرع 28 ماترے، وسرام 16 پر؛ دویّا جیسا، ' +
            'مگر ردیف کی پابندی نہیں۔' },
    { id: 'ratta', group: 'matra', name: 'رتّا', misras: 4, total: 26,
      bisram: [14, 12], ending: [2, 1, 2],
      note: 'چار مصرعے، ہر مصرع 26 ماترے، وسرام 14 پر، آخر میں ' +
            'گرو + لگھو + گرو (2، 1، 2)۔' },
    { id: 'chitrakala', group: 'matra', name: 'چترکلا', misras: 4, total: null,
      charanTargets: [16, 16, 16, [13, 14, 15, 16]], bisram: null,
      ending: null,
      sourceNote: 'book-notes2: Taseer p.93 fourth tukang 13/14/15 ' +
        '(Bulleh 15); Asif Khan examples 13 and 15 (no 12 found, ' +
        'notes2 niksuk); Kartar Singh forms 61-64, fourth tukang ' +
        '13-16; Nabha ghanakala 63=16+16+16+15 one charan — ' +
        'unit conflict labelled per source',
      note: 'ایک تک کے چار ٹکڑے: پہلے تین 16، 16، 16 ماترے۔ ' +
            'چوتھے ٹکڑے میں کتابوں کا اختلاف ہے: 13، 14، 15 یا ' +
            '16 (بلھے شاہ کی مثال 15)۔ نابھا کے ہاں یہی ونڈ ایک ' +
            'چرن 63 ماترے کی ہے؛ اختلاف ماخذ کے ساتھ رکھا ہے۔' },
    { id: 'kafi16', group: 'matra', name: 'کافی — ایک ٹکڑا (16 ماترے)',
      misras: null, total: 16, bisram: null, ending: null,
      perSource: true,
      sourceNote: 'book-notes: Taseer pp.30,97 + Asif Khan + Kartar ' +
        'Singh: kafi is a genre, not a chhand, no fixed count; ' +
        'Joginder Singh: 30=16+14 or 16+16 (16 is one segment); ' +
        'Javed Sadiq: Bulleh segment ~16 — per-source, no verdict',
      note: 'کافی چھند نہیں، صنف ہے؛ مختلف چھندوں میں لکھی جاتی ہے ' +
            'اور اس کی کوئی مقررہ ماترا گنتی کتابوں سے ثابت نہیں۔ ' +
            '16 ماترے ایک ٹکڑا ہے (ایک کتاب میں 16 + 14 یا ' +
            '16 + 16)؛ جاوید صادق کے مطابق بلھے شاہ کی کافیوں کا ' +
            'ٹکڑا لگ بھگ 16 کا ہے۔ یہ صرف معلومات ہے، غلط کا حکم نہیں۔' },
    { id: 'chaupai', group: 'matra', name: 'چوپائی', misras: 4, total: 15,
      targets: [15, 16], bisram: [8, 7],
      bisramVariants: [[8, 7], [8, 8]], ending: null,
      endingByTotal: { 15: [1], 16: [2] },
      sourceNote: 'book-notes: Pingal books + Asif Khan + Diwakar: ' +
        'chaupai 15=8+7 end laghu primary; 16=8+8 end guru ' +
        '(roop-chaupai) also sanctioned',
      note: 'اصل صورت 15 ماترے، وسرام 8 پر (8 + 7)، آخر میں لگھو۔ ' +
            '16 ماترے والی صورت (8 + 8، آخر میں گرو) بھی کتابوں ' +
            'میں ہے؛ دونوں قبول ہیں۔' },
    { id: 'mahiya', name: 'ماہیا / ٹپا', misras: 3, total: 12, qafiya: 'mahiya', group: 'matra',
      bisram: null, ending: null, perSource: true,
      sourceNote: 'book-notes2: Taseer pp.117-119 3 tuk x 12 matra, ' +
        'equal tol; Javed Sadiq 12 per tuk; Asif Khan/Nabha no ' +
        'count — per-source, no verdict',
      note: 'ڈیڑھ مصرع، تین تکیں۔ تاثیر اور جاوید صادق کے مطابق ' +
            'ہر تک 12 ماترے، تینوں تک برابر تول؛ آصف خان اور نابھا ' +
            'کے ہاں گنتی درج نہیں۔ سب ماخذ ' +
            'صورت پر متفق ہیں: پہلی اور تیسری تک کا قافیہ ملتا ہے، ' +
            'بیچ والی تک چھوٹی ہوتی ہے۔ یہاں گنتی اور صورت دونوں ' +
            'صرف دکھائے جاتے ہیں، غلط کا حکم نہیں۔ ٹپا لفظ بھی دو ' +
            'معنوں میں آتا ہے: ایک سطر (دو ٹکڑے) یا یہی تین تک والا ' +
            'ماہیا۔' },
    { id: 'kabit', name: 'کبت (ورنک)', misras: null, total: null, qafiya: 'all', group: 'varnik',
      targets: [31, 32], bisram: null, bisramTargets: [8, 16, 24],
      ending: null, varnik: true,
      note: 'ورنک چھند: ماترا نہیں، ورن (حرف) گنے جاتے ہیں۔ چار لمبی ' +
            'تکیں، بعض کبت دو تک کے بھی ہوتے ہیں؛ ہر تک 31 یا 32 ورن۔ ' +
            'وسرام 8، 8، 8 ورن پر اور آخری حصہ 7 یا 8 ورن کا؛ کبھی ایک ' +
            'تک میں دو وسرام ہوتے ہیں، پہلا 16 ورن پر، دوسرا آخر پر۔ ' +
            'ہر تک کے آخر میں قافیہ (تکانت) ضروری ہے۔ حروفِ علت ' +
            '(ا، و، ی، ے) ورن نہیں گنے جاتے، البتہ ان پر حرکت ' +
            '(زبر، زیر، پیش) ہو تو وہ بھی ورن بن جاتے ہیں۔ ہر تک ' +
            'ایک سطر میں لکھیں۔' },
    /* Forms below: counts from the 27 Dec 2026 deep-research reports
     * (reports/deep-research/01 + 05), restated in own words; per-form
     * source notes in SOURCES.md. Study-only sources contributed
     * numbers/rules only, no text. */
    { id: 'nishani', name: 'نشانی', misras: null, total: 23,
      bisram: [13, 10], bisramVariants: [[13, 10], [14, 9]],
      ending: [2, 2], qafiya: 'all', group: 'matra',
      sourceNote: 'book-notes: Diwakar p.139 + Taseer pp.96-97 + Asif ' +
        'Khan 23=13+10 end two guru; Kartar Singh 14+9 end two ' +
        'guru — both splits accepted, labelled',
      note: 'ہر مصرع 23 ماترے، آخر میں دو گرو۔ وسرام کی تقسیم میں ' +
            'اختلاف ہے: زیادہ کتابیں 13 + 10 دیتی ہیں، ایک کتاب ' +
            '14 + 9 دیتی ہے؛ دونوں تقسیمیں قبول ہیں۔ واروں میں ' +
            'استعمال ہوتی ہے۔' },
    { id: 'sirkhandi', name: 'سرکھنڈی', misras: null, total: 21,
      targets: [21, 20, 22, 23], bisram: [12, 9],
      bisramVariants: [[12, 9], [11, 9], [12, 10], [13, 9], [14, 9]],
      ending: [2], group: 'matra',
      sourceNote: 'book-notes: Diwakar pp.75-76 forms 21=12+9, ' +
        '22=12+10, 23=14+9; Asif Khan also 20=11+9 and 22=13+9; ' +
        'Pingal books 21=12+9 main — all matching totals accepted',
      note: 'اصل صورت 21 ماترے، وسرام 12 پر (12 + 9)، آخر میں گرو۔ ' +
            'اور صورتیں بھی کتابوں میں ہیں: 20 ماترے (11 + 9)، ' +
            '22 ماترے (12 + 10؛ ایک کتاب میں 13 + 9) اور 23 ماترے ' +
            '(14 + 9)۔ 20 والی صورت کا آخر ایک کتاب میں لگھو ہے۔ ' +
            'قافیہ آخر میں ضروری نہیں؛ چال ہی پہچان ہے۔ تاثیر کے ' +
            'ہاں سرکھنڈی بے قافیہ نظم کا نام بھی ہے۔' },
    { id: 'hansgati', name: 'ہنس گتی', misras: null, total: 20,
      targets: [20, 21], bisram: [11, 9],
      bisramVariants: [[11, 9], [11, 10]], ending: null,
      group: 'matra',
      sourceNote: 'book-notes2: Taseer p.91 + Joginder Singh p.36 + Nabha p.86 + ' +
        'Asif Khan: hans gati 20=11+9 (Joginder: end laghu+guru in ' +
        'Punjabi use); 21=11+10 kept as labelled variant (earlier ' +
        'single-source count, also sirkhandi form in Kartar Singh)',
      note: 'اصل صورت 20 ماترے، وسرام 11 پر (11 + 9)؛ تین کتابیں ' +
            'یہی گنتی دیتی ہیں، ایک کے مطابق آخر لگھو + گرو ہوتا ' +
            'ہے۔ 21 ماترے (11 + 10) والی پرانی گنتی بھی صورت کے ' +
            'طور پر رکھی ہے۔' },
    { id: 'rola', name: 'رولا', misras: 4, total: 24,
      bisram: [11, 13], ending: null, group: 'matra',
      chaalMatra: [{ matra: 11, weight: 1 }],
      sourceNote: 'book-notes: Diwakar/Mahan Kosh + Taseer p.91 + ' +
        'Kartar Singh: 24=11+13, 11th matra laghu required; ending ' +
        'disputed (Taseer/Asif two guru, Joginder one guru) so no ' +
        'hard ending check; Asif Khan second-matra-laghu noted only',
      note: 'چار چرن، ہر چرن 24 ماترے، وسرام 11 پر (11 + 13)۔ ' +
            'چال کی شرط: گیارھواں ماترا لگھو ہو۔ آخر کے بارے میں ' +
            'کتابوں کا اختلاف ہے (دو گرو یا ایک گرو)، اس لیے آخر ' +
            'پر سخت حکم نہیں۔' },
    { id: 'tatank', name: 'تاٹنک', misras: 4, total: 30,
      bisram: [16, 14], ending: [2, 2, 2], group: 'matra',
      sourceNote: 'book-notes2: Kartar Singh + Taseer p.94 + Nabha ' +
        'p.124 tatank 30=16+14 end magan (2,2,2) or one guru; ' +
        'Asif Khan names it matatank, same count/ending',
      note: 'چار چرن، ہر چرن 30 ماترے، وسرام 16 پر (16 + 14)، ' +
            'آخر میں تین گرو (2، 2، 2)؛ ایک گرو والی صورت بھی ' +
            'کتابوں میں ہے۔ آصف خان اسے ماتاٹنک کہتے ہیں۔' },
    { id: 'jhoolna', name: 'جھولنا', misras: null, total: 37,
      targets: [37, 40],
      bisram: [10, 27], bisramTargets: [10, 20, 30], ending: null,
      endingByTotal: { 37: [1, 2, 2], 40: [1, 2] },
      group: 'matra',
      sourceNote: 'book-notes: Pingal books + Diwakar form 3: ' +
        '37=10+10+10+7 end guru; Taseer pp.94-95 + Asif Khan + ' +
        'Kartar Singh variant: 40=10+10+10+10 — both accepted',
      note: 'دو صورتیں کتابوں میں ہیں: 37 ماترے (10 + 10 + 10 + 7، ' +
            'آخر میں لگھو + دو گرو) اور 40 ماترے ' +
            '(10 + 10 + 10 + 10، آخر لگھو + گرو)۔ ' +
            'وسرام ہر 10 ماترے پر آتا ہے۔' },
    { id: 'ullala', name: 'اُلال', misras: 2, total: 28,
      targets: [28, 26], bisram: [15, 13],
      bisramVariants: [[15, 13], [13, 13]], ending: null,
      group: 'matra',
      sourceNote: 'book-notes: Taseer p.88 + Asif Khan + Diwakar + ' +
        'Joginder Singh: ullala 28=15+13 primary; Kartar Singh ' +
        'chhappe form 3 sanctions 26=13+13 also — both labelled',
      note: 'اصل صورت 28 ماترے (15 + 13)؛ زیادہ کتابیں یہی دیتی ' +
            'ہیں۔ 26 ماترے (13 + 13) والی صورت بھی ایک کتاب میں ' +
            'چھپے کی صورت کے طور پر ہے۔ چھپے کے آخری دو چرن اُلال ' +
            'کے ہوتے ہیں۔' },
    { id: 'savaiya', name: 'سوئیا (ورنک)', misras: 4, total: null,
      targets: [23, 24], bisram: null, bisramTargets: [12],
      ending: null, varnik: true, qafiya: 'all', group: 'varnik',
      sourceNote: 'deep-research 01/05: school textbook count ' +
        '23 varn = 12+11 or 24 varn = 12+12; general varnik savaiya ' +
        'runs 22-26 varn by type (not checked here)',
      note: 'ورنک چھند: ورن گنے جاتے ہیں، ماترا نہیں۔ چار چرن، ہر ' +
            'چرن 23 ورن (12 + 11) یا 24 ورن (12 + 12)، وسرام ' +
            '12 ورن پر۔ آخر میں قافیہ آتا ہے۔ سوئیے کی اور صورتیں ' +
            '22 سے 26 ورن تک بھی ہیں؛ یہاں صرف درسی گنتی جانچی ' +
            'جاتی ہے۔' },
    { id: 'korra', name: 'کورڑا (ورنک)', misras: null, total: null,
      targets: [13, 14], bisram: null, bisramTargets: [6],
      bisramByTotal: { 13: [6], 14: [7] },
      ending: null, varnik: true, qafiya: 'pairs', group: 'varnik',
      sourceNote: 'book-notes: Taseer p.83 + Asif Khan + Diwakar + ' +
        'Pingal books: korra 13 varn = 6+7, ending laghu+guru ' +
        '(Joginder/Nabha; Taseer p.83 states no ending rule); Kartar ' +
        'Singh also sanctions 14 = 7+7 — both, different totals',
      note: 'ورنک چھند: اصل صورت ہر تک 13 ورن، وسرام 6 ورن پر ' +
            '(6 + 7)، آخر لگھو + گرو۔ 14 ورن (7 + 7) والی صورت ' +
            'بھی ایک کتاب میں ہے؛ دونوں قبول ہیں۔ تکیں جوڑوں میں ' +
            'قافیہ ملاتی ہیں۔' },
    { id: 'kundliya', name: 'کنڈلیا', misras: 6, total: null,
      bisram: null, ending: null, group: 'composite',
      composite: [{ form: 'dohra', lines: 2 }, { form: 'rola', lines: 4 }],
      sourceNote: 'deep-research 01: 6 charan = doha + rola; doha ' +
        'last tukra = rola first; first word = last word',
      note: 'چھ چرن: پہلے دو دوہڑے کے (24 ماترے، 13 + 11)، پھر چار ' +
            'رولے کے (24 ماترے، 11 + 13)۔ دوہڑے کا آخری ٹکڑا رولے ' +
            'کا پہلا ٹکڑا ہوتا ہے، اور پہلا لفظ آخری لفظ جیسا ہوتا ہے۔' },
    { id: 'chhappe', name: 'چھپے', misras: 6, total: null,
      bisram: null, ending: null, group: 'composite',
      composite: [{ form: 'rola', lines: 4 }, { form: 'ullala', lines: 2 }],
      sourceNote: 'deep-research 01: 6 charan = rola x4 + ullala x2',
      note: 'چھ چرن: پہلے چار رولے کے (24 ماترے، 11 + 13)، آخری دو ' +
            'اُلال کے (26 یا 28 ماترے)۔' },
    { id: 'arill', name: 'ارل', misras: 4, total: 21,
      targets: [21, 16], bisram: [11, 10],
      bisramVariants: [[11, 10], [8, 8]], ending: null,
      endingByTotal: { 21: [2], 16: [2, 1, 1] }, group: 'matra',
      sourceNote: 'book-notes: Taseer p.90 + Asif Khan + Pingal ' +
        'books: arill 21=11+10 end guru (Kartar/Nabha 21-form end ' +
        'ragan 2,1,2); second shape 16=8+8 (Pingal/Diwakar end ' +
        'bhagan 2,1,1; Diwakar bhed 2 end yagan 1,2,2)',
      note: 'چار مصرعے، اصل صورت 21 ماترے، وسرام 11 پر (11 + 10)، ' +
            'آخر میں گرو۔ دوسری صورت 16 ماترے (8 + 8) بھی ہے۔' },
    { id: 'rasaval', name: 'رساول', misras: 4, total: 24,
      bisram: [11, 13], ending: [2, 1, 1], group: 'matra',
      sourceNote: 'book-notes: Asif Khan + Kartar Singh + Diwakar ' +
        'form 2: rasaval 24=11+13 end bhagan (2,1,1), a rola ' +
        'family form; Joginder Singh end laghu — conflict noted; ' +
        'Taseer p.93 same count, rola type',
      note: 'چار مصرعے، ہر مصرع 24 ماترے، وسرام 11 پر (11 + 13)، ' +
            'آخر میں گرو + لگھو + لگھو (2، 1، 1)۔ رولے کی قسم ' +
            'ہے؛ ایک کتاب آخر صرف لگھو کہتی ہے۔' },
    { id: 'geeta', name: 'گیتا', misras: 4, total: 26,
      bisram: [14, 12], ending: [2, 1], group: 'matra',
      sourceNote: 'book-notes: Taseer p.92 geeta 26 end guru+laghu; ' +
        'Kartar Singh geeta/geetika 26=14+12 end 2,1; Asif Khan ' +
        'geetka same ending — distinguished from ratta/sariga ' +
        'only by ending',
      note: 'چار مصرعے، ہر مصرع 26 ماترے، وسرام 14 پر (14 + 12)، ' +
            'آخر میں گرو + لگھو (2، 1)۔ رتّے اور ساریگا سے فرق ' +
            'صرف آخر کی چال کا ہے۔' },
    { id: 'sariga', name: 'ساریگا', misras: 4, total: 26,
      bisram: [14, 12], ending: [1, 2], group: 'matra',
      sourceNote: 'book-notes2: Taseer p.92 sariga 26 end laghu+guru; ' +
        'Kartar Singh calls the 26=14+12 end 1,2 form geetika, ' +
        'not sariga; Nabha p.99 geetika same pattern; Asif Khan ' +
        'same third shape — name conflict labelled',
      note: 'چار مصرعے، ہر مصرع 26 ماترے، وسرام 14 پر (14 + 12)، ' +
            'آخر میں لگھو + گرو (1، 2)۔ گیتا سے فرق صرف آخر کی ' +
            'چال کا ہے۔' },
    { id: 'lalitpad', name: 'لالت پد', misras: 4, total: 28,
      bisram: [16, 12], ending: [2, 2], qafiya: 'all', group: 'matra',
      sourceNote: 'book-notes: Kartar Singh lalit pad 28=16+12 end ' +
        'two guru, all four rhyme; Diwakar sar/lalitpad same ' +
        'skeleton (davayya shape, end two guru)',
      note: 'چار مصرعے، ہر مصرع 28 ماترے، وسرام 16 پر (16 + 12)، ' +
            'آخر میں دو گرو (2، 2) اور چاروں مصرعوں کا قافیہ ' +
            'ملتا ہے۔ دویّا جیسی صورت ہے۔' },
    { id: 'deodh', name: 'دیوڑھ', misras: null, total: 36,
      targets: [36, 40], bisram: [16, 20], ending: null,
      bisramTargetsByTotal: { 36: [16, 28], 40: [10, 18, 32] },
      perSource: true, group: 'matra',
      sourceNote: 'book-notes: CONFLICT kept labelled — Asif Khan ' +
        'diordh + Kartar Singh + Diwakar form 2: 36=16+12+8; ' +
        'Diwakar form 1: 40=10+8+14+8; Joginder Singh 40 with ' +
        'different splits — per-source, no hard verdict',
      note: 'اس نام کی گنتی میں کتابوں کا اختلاف ہے: ایک صورت ' +
            '36 ماترے (16 + 12 + 8) اور دوسری 40 ماترے ' +
            '(10 + 8 + 14 + 8)۔ دونوں دکھائی جاتی ہیں، غلط کا ' +
            'حکم نہیں۔' },
    { id: 'jhook', name: 'جھوک', misras: null, total: 23,
      bisram: [12, 11], ending: null, group: 'matra',
      sourceNote: 'book-notes2: Asif Khan (niksuk image 151) jhook ' +
        '23=12+11, lines end in ji; second roop 23-26 wandering; ' +
        'Joginder Singh p.37 regular 23=12+11, Satguru jhok ' +
        '~26=14+12 — distinct from jhoolna',
      note: 'ہر مصرع 23 ماترے، وسرام 12 پر (12 + 11)؛ مثالوں میں ' +
            'مصرع «جی» پر ختم ہوتا ہے۔ دوسرا روپ 23 سے 26 ماترے ' +
            'تک جاتا ہے۔ یہ جھولنا سے الگ صورت ہے۔' },
    { id: 'gayamalti', name: 'گیا مالتی', misras: 4, total: 28,
      bisram: [13, 15], bisramVariants: [[13, 15], [14, 14], [16, 12]],
      ending: [2, 1, 2], group: 'matra',
      sourceNote: 'book-notes2: Asif Khan gaya malti 28=13+15 end ' +
        '2,1,2, davayya roop; Taseer pp.92-93 visram 14+14 end ' +
        '2,1,2; Joginder/Kartar gia malti 28=16+12 end ragan ' +
        '(14+14 variant also) — splits labelled per source',
      note: 'چار مصرعے، ہر مصرع 28 ماترے، آخر میں گرو + لگھو + ' +
            'گرو (2، 1، 2)۔ وسرام کی تقسیم میں اختلاف ہے: آصف ' +
            'خان 13 + 15، تاثیر 14 + 14، پنگل کتابیں 16 + 12؛ ' +
            'تینوں قبول ہیں۔ دویّا کا روپ ہے۔' },
    { id: 'boli', name: 'بولی (صورت)', misras: null, total: null,
      bisram: null, ending: null, perSource: true, shapeOnly: true,
      qafiya: 'all', group: 'matra',
      sourceNote: 'deep-research 05: boli = chain of 2-4 tappas ' +
        '(short) or 5+ (long), final-word rhyme; tappa flexible ' +
        'within 8 rhythm counts — shape only, no matra verdict',
      note: 'بولی کی مقررہ ماترا گنتی نہیں ملتی؛ صرف صورت دکھائی ' +
            'جاتی ہے: چھوٹی بولی میں 2 سے 4 ٹپے، لمبی میں 5 یا زیادہ، ' +
            'اور ہر ٹپے کا آخری لفظ قافیے میں ملتا ہے۔ ٹپے کی چال ' +
            'لچکدار بتائی جاتی ہے، اس لیے غلط کا حکم نہیں۔' }
  ];
  FORMS.forEach(function (f) {
    f.source = f.sourceNote
      ? f.sourceNote + '; see SOURCES.md' : CHHAND_SOURCE;
  });
  /* Kabit rules: Shahzad Ahmad Shad, excerpt from the Punjab Academy
   * Punjabi poetry course as cited on the page supplied by the owner
   * (reference-only wording; rules in own words, see SOURCES.md §6.8). */
  FORMS.forEach(function (f) {
    if (f.id === 'kabit')
      f.source = 'Shahzad Ahmad Shad, Punjab Academy Punjabi poetry ' +
        'course excerpt (page supplied by owner), rules in own words; ' +
        'see SOURCES.md';
  });

  function formById(id) {
    for (var i = 0; i < FORMS.length; i++)
      if (FORMS[i].id === id) return FORMS[i];
    return null;
  }

  /* Matra hijjas for one misra: every word analysed with the non-final
   * superheavy split (matra convention above). opts.weights, when given
   * (user-toggled hijja weights from the site), replaces the primary
   * weights positionally; word boundaries stay from the analysis. */
  function matraLine(text, dict, opts) {
    var rawWords = splitWords(text);
    var words = rawWords.map(function (w) {
      return analyzeWord(w, dict, { nonFinal: true, matra: true });
    });
    /* Target fitting: when a form/book total is given and the primary
     * readings miss it, choose per-word variant codes (hazf, liberty,
     * nun-ghunna readings the engine already evidences) that reach the
     * target with the fewest departures from primary, preferring a
     * word boundary at the bisram. Counting primary-only was an engine
     * error: e.g. chaupai چوپائی 221 and mahiya نالے/ساڈی hazf reach
     * the book count. No variant is invented here. */
    var fitted = false;
    var targetTotal = opts && opts.target != null ? Number(opts.target) : null;
    if (targetTotal != null && !(opts && opts.weights)) {
      var primaryTotal = words.reduce(function (s, wd) {
        return s + wd.wazan.split('').reduce(function (a, d) {
          return a + Number(d);
        }, 0);
      }, 0);
      if (primaryTotal !== targetTotal) {
        var bisramAt = opts.bisram != null ? Number(opts.bisram) : null;
        // DP: state = cumulative|bisramHit -> {cost, codes, bounds}.
        // Bisram on a word boundary is preferred (bishan pada line
        // fits 28 two ways; only one puts bisram 16 on a boundary).
        // Cost grows with departure size so one hazf beats five.
        var states = { '0|0': { cost: 0, codes: [], bounds: [], cum: 0, hit: 0 } };
        words.forEach(function (wd) {
          var primSum = wd.wazan.split('').reduce(function (a, d) {
            return a + Number(d);
          }, 0);
          var next = {};
          Object.keys(states).forEach(function (key) {
            var st = states[key];
            wd.variants.forEach(function (code, vi) {
              var sum = code.split('').reduce(function (a, d) {
                return a + Number(d);
              }, 0);
              var ncum = st.cum + sum;
              if (ncum > targetTotal + 6) return;
              var hit = st.hit || (bisramAt != null && ncum === bisramAt) ? 1 : 0;
              var cost = st.cost + (vi ? 4 + Math.abs(sum - primSum) * 2 : 0);
              var cand = { cost: cost, codes: st.codes.concat([code]),
                           bounds: st.bounds.concat([ncum]),
                           cum: ncum, hit: hit };
              var k = ncum + '|' + hit;
              if (!next[k] || cand.cost < next[k].cost) next[k] = cand;
            });
          });
          states = next;
        });
        var best = states[targetTotal + '|1'] || states[targetTotal + '|0'] || null;
        if (best) {
          words = rawWords.map(function (w, wi) {
            return analyzeWord(w, dict,
              { nonFinal: true, matra: true, code: best.codes[wi] });
          });
          fitted = true;
        }
      }
    }
    var hijjas = [], boundaries = [], cum = 0;
    var override = opts && Array.isArray(opts.weights) ? opts.weights : null;
    var flatIdx = 0;
    words.forEach(function (word, wi) {
      word.hijjas.forEach(function (h) {
        var w = override && override[flatIdx] != null
          ? Number(override[flatIdx]) : h.w;
        hijjas.push({ text: h.text, w: w, origW: h.w, word: wi,
                      guess: word.guess });
        cum += w; flatIdx++;
      });
      boundaries.push(cum);
    });
    var minTotal = 0, maxTotal = 0;
    words.forEach(function (word) {
      var sums = word.variants.map(function (v) {
        return v.split('').reduce(function (s, d) { return s + Number(d); }, 0);
      });
      minTotal += Math.min.apply(null, sums);
      maxTotal += Math.max.apply(null, sums);
    });
    return { text: normalize(text), words: words, hijjas: hijjas,
             total: cum, minTotal: minTotal, maxTotal: maxTotal,
             boundaries: boundaries, fitted: fitted,
             guessWords: words.filter(function (w) { return w.guess; }).length };
  }

  /* Bisram feasibility at `target` matra:
   *  - exact: a word boundary falls exactly at the target;
   *  - shikast: the target falls inside a word (word would split across
   *    the bisram — shikast-e-narwa), naming that word;
   *  - nearest word-boundary split either way. */
  function bisramCheck(line, target) {
    var cum = 0, splitAfter = -1, nearest = null;
    line.hijjas.forEach(function (h, i) {
      cum += h.w;
      if (cum === target && splitAfter === -1) splitAfter = i + 1;
    });
    line.boundaries.forEach(function (b, wi) {
      var diff = Math.abs(b - target);
      if (!nearest || diff < nearest.difference)
        nearest = { at: b, afterWord: wi, difference: diff };
    });
    var shikast = null, start = 0;
    line.words.forEach(function (word, wi) {
      var end = line.boundaries[wi];
      if (start < target && target < end)
        shikast = { word: word.word, wordIndex: wi,
                    wordStart: start, wordEnd: end };
      start = end;
    });
    return {
      target: target,
      exact: line.boundaries.indexOf(target) !== -1,
      splitAfter: splitAfter,
      first: target,
      second: line.total - target,
      nearest: nearest,
      shikast: shikast
    };
  }

  function endingCheck(line, ending) {
    if (!ending) return null;
    var tail = line.hijjas.slice(-ending.length).map(function (h) { return h.w; });
    return {
      target: ending.slice(),
      actual: tail,
      ok: tail.length === ending.length &&
          tail.every(function (w, i) { return w === ending[i]; })
    };
  }

  /* ------------------------------------------------------------------ *
   * PA.countVarn(text) — varnik (letter) counting for Kabit.
   *
   * Rule (own words, source above): every letter of the alif-be is a
   * varn except the huroof-e-illat ا و ی ے; an illat letter carrying
   * a harkat (zabar/zer/pesh) stops being illat and counts as a varn.
   * Decisions measured against the two examples on the supplied page
   * (Daulat Ram 2 tuk, Shad Kharal 4 tuk; see SOURCES.md §6.8):
   *  - آ is illat like ا (not counted).
   *  - ھ combos (بھ چھ کھ لھ نھ ڑھ ...) count as ONE varn: tokenize
   *    already merges ھ into the previous consonant. Counting ھ
   *    separately pushed every example tuk over 32.
   *  - Shadda (addhak) counts once, not twice: counting it twice
   *    pushed a 32-varn tuk to 33.
   *  - Nun ghunna ں counts as a varn (نئیوں = ن + ئ + ں = 3, which
   *    the exact 8+8+8+8 first tuk needs).
   *  - Hamza and its carriers ء ؤ ئ count (کوئی = ک + ئ = 2);
   *    ۂ/ۓ count once for the hamza. ہ and ع count as consonants
   *    (نہ = 2). Sukun, superscript alif and tanween marks add nothing.
   * With these rules 4 of the 6 example tuks land on 31/32; the other
   * two measure 34 and 28 as transcribed — reported, not adjusted.
   * Returns { total, words:[{word, count}], boundaries:[cumulative] }.
   * ------------------------------------------------------------------ */
  var ILLAT = {};
  [ALIF, ALIF_MADDA, WAW, YE, BARI_YE].forEach(function (c) {
    ILLAT[c] = true;
  });
  function countVarn(text) {
    var rawWords = splitWords(text);
    var words = [], boundaries = [], cum = 0;
    rawWords.forEach(function (w) {
      var count = 0;
      var units = tokenize(w);
      units.forEach(function (u, idx) {
        if (u.base === NUN_GHUNNA) {
          // Tippi/bindi is not an akhar (جپیں = ج پ ی = 2 varn).
        } else if (u.base === 'ن' && idx > 0 && units[idx + 1] &&
                   !ILLAT[units[idx + 1].base] &&
                   units[idx - 1].base !== 'ن') {
          // Medial nun as tippi before a consonant is not an akhar
          // (چند = چ د, پھنند = پھ ن د); onset nun counts (نساچر).
        } else if (ILLAT[u.base]) {
          if (hasShortVowelMark(u)) count++;
          // Consonantal و word-initially before a consonant and
          // glide ی before ا/ئ are varn, not illat (وڈیائی = و ڈ ی ئ
          // = 4; booklet korra card, book count 13).
          else if (u.base === WAW && idx === 0 && units[1] &&
                   !ILLAT[units[1].base]) count++; // وراگ، وڈیائی
          else if ((u.base === ALIF || u.base === ALIF_MADDA) && idx === 0)
            count++; // initial independent vowel is an akhar: اک، ایویں
          else if (u.base === WAW && idx > 0 &&
                   (units[idx - 1].base === ALIF ||
                    units[idx - 1].base === YE ||
                    (units[idx + 1] && units[idx + 1].base === ALIF) ||
                    (idx === units.length - 1 &&
                     units.some(function (x) { return x.base === ALIF; }))))
            count++; // consonantal v: دانو، دیو، بھوان (not منو)
          else if (u.base === YE && units[idx + 1] &&
                   (units[idx + 1].base === HAMZA_YE ||
                    (units[idx + 1].base === ALIF && units[idx + 2] &&
                     units[idx + 2].base === HAMZA_YE))) count++;
        } else if (u.base === HE && idx === units.length - 1 && idx > 0 &&
                   !ILLAT[units[idx - 1].base]) {
          // Final ہ as vowel ā/a after a consonant is not an akhar
          // (نہ = ن, بچہ); after a vowel letter it is coda ہ (دیہ).
        } else if (/[\u0621-\u064A\u066E-\u06D3\u08C7]/.test(u.base)) {
          count++;
        }
      });
      words.push({ word: w, count: count });
      cum += count;
      boundaries.push(cum);
    });
    return { total: cum, words: words, boundaries: boundaries };
  }

  /* Bisram feasibility in varn counts, same shape as bisramCheck but
   * over word varn counts: exact word boundary, nearest boundary, and
   * shikast when the target falls inside a word. */
  function varnBisramCheck(counted, target) {
    var nearest = null, shikast = null, start = 0;
    counted.boundaries.forEach(function (b, wi) {
      var diff = Math.abs(b - target);
      if (!nearest || diff < nearest.difference)
        nearest = { at: b, afterWord: wi, difference: diff };
    });
    counted.words.forEach(function (word, wi) {
      var end = counted.boundaries[wi];
      if (start < target && target < end)
        shikast = { word: word.word, wordIndex: wi,
                    wordStart: start, wordEnd: end };
      start = end;
    });
    return {
      target: target,
      exact: counted.boundaries.indexOf(target) !== -1,
      nearest: nearest,
      shikast: shikast
    };
  }

  /* ------------------------------------------------------------------ *
   * Qafiya (tukant) heuristic — labelled heuristic, NOT classical
   * qafiya science and NOT a qawafi dictionary (none exists for
   * Punjabi; deep-research 01 §C, 05). Method, documented so it can
   * be judged: take the line-final word, syllabify it (guess path),
   * and build a rhyme key from the final hijja: its nucleus letter
   * (ا و ی ے آ, or a short-vowel mark, or 'ə' for an unwritten short
   * vowel) + its coda consonants + nun ghunna; if the final hijja is
   * a short closed one and the previous hijja carries a long vowel,
   * that long vowel is prepended (the radeef-side weight pattern).
   * Spelling folds: آ->ا, ؤ->و, ئ/ۓ->ی/ے, ھ dropped (tone/aspirate
   * spelling, weightless), final silent ہ dropped, marks stripped.
   * یار/کار/بار all key to ار; دل/پل key to əl. Two lines "match"
   * only on identical keys; same final consonant with a different
   * vowel is reported as 'near', never as a match.
   * ------------------------------------------------------------------ */
  function qafiyaKeyOfWord(word) {
    var w = normalize(word).replace(/[\s،؛؟.,!?;:"'()\[\]{}«»\-–—\/\\|]+/g, '');
    if (!w) return null;
    var hijjas = syllabify(w);
    if (!hijjas.length) return null;
    var last = hijjas[hijjas.length - 1];
    var prev = hijjas.length > 1 ? hijjas[hijjas.length - 2] : null;
    function nucleusKey(h) {
      if (!h || !h.nucleus) return 'ə';
      var b = h.nucleus.base;
      if (b === ALIF_MADDA) return ALIF;
      if (b === HAMZA_WAW) return WAW;
      if (b === HAMZA_YE) return YE;
      if (b === BARI_YE_HAMZA) return BARI_YE;
      if (b === HE || b === HE_HAMZA) return 'ə';
      if (b) return b;
      if (h.onset && hasMark(h.onset, SUPER_ALIF)) return ALIF;
      if (h.onset && hasMark(h.onset, ZABAR)) return 'a';
      if (h.onset && hasMark(h.onset, ZER)) return 'i';
      if (h.onset && hasMark(h.onset, PESH)) return 'u';
      return 'ə';
    }
    var tail = nucleusKey(last);
    (last.coda || []).forEach(function (c) {
      if (c.base !== HE) tail += c.base; // silent final ہ not rhyme
    });
    if (last.nasal) tail += NUN_GHUNNA;
    var head = '';
    if (prev && prev.nucleus && prev.nucleus.role === 'VL' &&
        last.w === 2 && last.coda && last.coda.length &&
        !(last.nucleus && last.nucleus.role === 'VL'))
      head = nucleusKey(prev);
    var key = head + tail;
    var finalCons = last.coda && last.coda.length
      ? last.coda[last.coda.length - 1].base : '';
    return { word: w, key: key, finalConsonant: finalCons,
             hijja: last.text };
  }
  function qafiyaKey(lineText) {
    var words = splitWords(lineText || '');
    if (!words.length) return null;
    return qafiyaKeyOfWord(words[words.length - 1]);
  }
  /* Word ending at/before a matra bisram (soratha inner rhyme). */
  function qafiyaKeyAtBisram(lineText, dict, target) {
    var line = matraLine(lineText, dict);
    var wi = -1;
    line.boundaries.forEach(function (b, i) { if (b <= target) wi = i; });
    if (wi < 0) wi = 0;
    var word = line.words[wi] ? line.words[wi].word : '';
    return word ? qafiyaKeyOfWord(word) : null;
  }
  function qafiyaPairsFor(form, rawLines, dict) {
    if (!form.qafiya || rawLines.length < 2) return null;
    var idx = [];
    if (form.qafiya === 'mahiya') idx = [[0, 2]];
    else if (form.qafiya === 'pairs') {
      for (var i = 0; i + 1 < rawLines.length; i += 2) idx.push([i, i + 1]);
    } else {
      for (var j = 0; j + 1 < rawLines.length; j++) idx.push([j, j + 1]);
    }
    var pairs = idx.filter(function (pr) {
      return rawLines[pr[0]] != null && rawLines[pr[1]] != null;
    }).map(function (pr) {
      var ka = form.qafiya === 'bisram'
        ? qafiyaKeyAtBisram(rawLines[pr[0]], dict, form.bisram[0])
        : qafiyaKey(rawLines[pr[0]]);
      var kb = form.qafiya === 'bisram'
        ? qafiyaKeyAtBisram(rawLines[pr[1]], dict, form.bisram[0])
        : qafiyaKey(rawLines[pr[1]]);
      var match = !!(ka && kb && ka.key === kb.key);
      var near = !match && !!(ka && kb && ka.finalConsonant &&
        ka.finalConsonant === kb.finalConsonant);
      return { a: pr[0], b: pr[1], wordA: ka ? ka.word : '',
               wordB: kb ? kb.word : '', keyA: ka ? ka.key : '',
               keyB: kb ? kb.key : '', match: match, near: near };
    });
    return { heuristic: true, required: form.qafiya !== 'bisram',
             kind: form.qafiya, pairs: pairs };
  }

  /* Mahiya/boli shape facts (display only, deep-research 05 §3-4):
   * mahiya: 3 tuk, 1st and 3rd rhyme and near-equal, middle shorter.
   * boli: 2-4 tappas short, 5+ long, final-word rhyme across tappas.
   * No pass/fail verdict is issued for either. */
  function shapeCheck(form, lines, qafiya) {
    if (form.id === 'mahiya') {
      var totals = lines.map(function (l) { return l.total; });
      return { displayOnly: true, totals: totals,
        middleShorter: totals.length === 3
          ? totals[1] < totals[0] && totals[1] < totals[2] : null,
        outerNearEqual: totals.length === 3
          ? Math.abs(totals[0] - totals[2]) <= 2 : null,
        rhyme13: qafiya && qafiya.pairs.length
          ? qafiya.pairs[0].match : null };
    }
    if (form.id === 'boli') {
      return { displayOnly: true, tappas: lines.length,
        kind: lines.length >= 2 && lines.length <= 4 ? 'short'
          : lines.length >= 5 ? 'long' : 'single',
        totals: lines.map(function (l) { return l.total; }) };
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * PA.checkForm(text, formId, dict, opts?)
   * text may hold several lines (misras/tuks). Returns:
   * { form, lines: [{ text, total, minTotal, maxTotal, hijjas, words,
   *     guessWords, target, targets, difference, withinLiberty,
   *     bisram, ending, status, subForm? }], misraCount,
   *   expectedMisras, qafiya, shape, composite }
   * status is arithmetic only: 'standard' | 'liberty' | 'difference' |
   * 'per-source'. Nothing is labelled verified or "wrong".
   * opts.weightsByLine: { lineIndex: [weights] } user-set weights.
   * Composite forms (kundliya/chhappe) check each line against its
   * sub-form and add chain facts; qafiya is a labelled heuristic.
   * ------------------------------------------------------------------ */
  function checkForm(text, formId, dict, opts) {
    var form = formById(formId);
    if (!form) return null;
    var rawLines = String(text == null ? '' : text).split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0; });

    if (form.composite) {
      var plan = [];
      form.composite.forEach(function (part) {
        for (var k = 0; k < part.lines; k++) plan.push(part.form);
      });
      var compLines = rawLines.map(function (raw, li) {
        var subId = plan[Math.min(li, plan.length - 1)];
        var w = opts && opts.weightsByLine ? opts.weightsByLine[li] : null;
        var sub = checkForm(raw, subId, dict,
          w ? { weightsByLine: { 0: w } } : null);
        var line = sub.lines[0];
        line.subForm = subId;
        line.subFormName = sub.form.name;
        return line;
      });
      var composite = { plan: plan };
      if (form.id === 'kundliya' && rawLines.length >= 3) {
        var wordsOf = function (t) { return splitWords(t); };
        var l2 = matraLine(rawLines[1], dict);
        var l3 = matraLine(rawLines[2], dict);
        var tailWords = l2.words.filter(function (wd, wi) {
          return l2.boundaries[wi] > 13;
        }).map(function (wd) { return wd.word; });
        var headWords = l3.words.filter(function (wd, wi) {
          return l3.boundaries[wi] <= 11;
        }).map(function (wd) { return wd.word; });
        composite.chainTail = tailWords.join(' ');
        composite.chainHead = headWords.join(' ');
        composite.chainMatch = tailWords.length > 0 &&
          tailWords.join(' ') === headWords.join(' ');
        var allWords = rawLines.reduce(function (acc, t) {
          return acc.concat(wordsOf(t));
        }, []);
        composite.firstWord = allWords[0] || '';
        composite.lastWord = allWords[allWords.length - 1] || '';
        composite.firstLastMatch = !!composite.firstWord &&
          composite.firstWord === composite.lastWord;
      }
      return { form: form, lines: compLines,
               misraCount: compLines.length,
               expectedMisras: form.misras, qafiya: null, shape: null,
               composite: composite };
    }

    var lines = rawLines.map(function (raw, li) {
      if (form.varnik) {
        var counted = countVarn(raw);
        var targetsV = form.targets.slice();
        var nearestTarget = targetsV.reduce(function (best, t) {
          return Math.abs(counted.total - t) <
                 Math.abs(counted.total - best) ? t : best;
        }, targetsV[0]);
        var bisTargets = (form.bisramByTotal &&
            form.bisramByTotal[counted.total]) || form.bisramTargets;
        var checks = bisTargets.map(function (t) {
          return varnBisramCheck(counted, t);
        });
        return {
          text: normalize(raw),
          words: counted.words.map(function (w) {
            return { word: w.word, count: w.count, guess: false,
                     hijjas: [{ text: w.word, w: w.count }] };
          }),
          hijjas: counted.words.map(function (w, wi) {
            return { text: w.word, w: w.count, origW: w.count,
                     word: wi, guess: false };
          }),
          total: counted.total, minTotal: counted.total,
          maxTotal: counted.total, guessWords: 0,
          target: nearestTarget, targets: targetsV,
          difference: counted.total - nearestTarget,
          withinLiberty: false,
          status: targetsV.indexOf(counted.total) !== -1
            ? 'standard' : 'difference',
          bisram: {
            targets: bisTargets.slice(),
            checks: checks,
            exact: checks.every(function (c) { return c.exact; }),
            at16: counted.boundaries.indexOf(16) !== -1,
            splitAfter: 0,
            shikast: (checks.filter(function (c) {
              return c.shikast;
            })[0] || {}).shikast || null
          },
          ending: null
        };
      }
      var weights = opts && opts.weightsByLine
        ? opts.weightsByLine[li] : null;
      var line = matraLine(raw, dict, weights ? { weights: weights } : null);
      var target = form.total, targets = null;
      if (form.targets) {
        targets = form.targets.slice();
        target = targets.reduce(function (best, t) {
          return Math.abs(line.total - t) < Math.abs(line.total - best)
            ? t : best;
        }, targets[0]);
      }
      if (form.charanTargets) {
        var lineNo = (opts && opts.lineIndex != null ? opts.lineIndex : 0) + li;
        var t = form.charanTargets[Math.min(lineNo, form.charanTargets.length - 1)];
        targets = Array.isArray(t) ? t.slice() : [t];
        target = targets[0];
      }
      // Fit evidenced variant readings to a form target when the
      // primary readings miss it but a target is inside the range.
      // Among candidate targets prefer one whose bisram lands on a
      // word boundary (chaupai definitional line: 15 with bisram 8
      // exact beats primary 16 with bisram inside چوپائی).
      if (!weights && target != null) {
        var candTargets = targets && targets.length ? targets : [target];
        var bisramAt = form.bisram ? form.bisram[0] : null;
        var primaryBisramOk = bisramAt == null ||
          line.boundaries.indexOf(bisramAt) !== -1;
        if (!(candTargets.indexOf(line.total) !== -1 && primaryBisramOk)) {
          var bestFit = null;
          candTargets.forEach(function (ct) {
            if (ct < line.minTotal || ct > line.maxTotal) return;
            var fl = ct === line.total ? line
              : matraLine(raw, dict, { target: ct, bisram: bisramAt });
            if (fl.total !== ct) return;
            var score = (bisramAt != null &&
              fl.boundaries.indexOf(bisramAt) !== -1 ? 0 : 10) +
              Math.abs(ct - line.total);
            if (!bestFit || score < bestFit.score)
              bestFit = { line: fl, target: ct, score: score };
          });
          if (bestFit) { line = bestFit.line; target = bestFit.target; }
        }
      }
      var difference = target == null ? null : line.total - target;
      var withinLiberty = !!(form.liberty &&
        line.total >= form.liberty[0] && line.total <= form.liberty[1]);
      var status;
      if (form.perSource) status = 'per-source';
      else if (targets && targets.indexOf(line.total) !== -1) status = 'standard';
      else if (difference === 0) status = 'standard';
      else if (withinLiberty) status = 'liberty';
      else status = 'difference';
      /* Bisram: variant forms pick the split matching the line total;
       * multi-bisram forms (jhoolna) check every yati point. */
      var bisram = null;
      var multiTargets = (form.bisramTargetsByTotal &&
          form.bisramTargetsByTotal[line.total]) || form.bisramTargets;
      if (multiTargets && multiTargets.length > 1) {
        var bchecks = multiTargets.map(function (bt) {
          return bisramCheck(line, bt);
        });
        bisram = { target: multiTargets[0],
          targets: multiTargets.slice(), checks: bchecks,
          exact: bchecks.every(function (c) { return c.exact; }),
          splitAfter: bchecks[0].splitAfter,
          first: multiTargets[0],
          second: line.total - multiTargets[0],
          nearest: bchecks[0].nearest,
          shikast: (bchecks.filter(function (c) {
            return c.shikast;
          })[0] || {}).shikast || null };
      } else if (form.bisram) {
        var split = form.bisram;
        if (form.bisramVariants) {
          var matchVars = form.bisramVariants.filter(function (v) {
            return v[0] + v[1] === line.total;
          });
          // Prefer a sanctioned split whose bisram lands exactly on a
          // word boundary (e.g. bait 19+20, nishani 14+9, sirkhandi
          // 22 as 12+10 or 13+9); otherwise the first listed split.
          var exactVar = matchVars.filter(function (v) {
            return line.boundaries.indexOf(v[0]) !== -1;
          })[0];
          if (exactVar) split = exactVar;
          else if (matchVars.length) split = matchVars[0];
        }
        bisram = bisramCheck(line, split[0]);
        bisram.split = split.slice();
      }
      var ending = form.ending;
      if (form.endingByTotal)
        ending = form.endingByTotal[line.total] || null;
      var chaal = null;
      if (form.chaalMatra) {
        chaal = form.chaalMatra.map(function (c) {
          var cum = 0, actual = null;
          line.hijjas.forEach(function (h) {
            if (cum === c.matra - 1) actual = h.w;
            cum += h.w;
          });
          return { matra: c.matra, target: c.weight, actual: actual,
                   ok: actual === c.weight };
        });
      }
      return {
        text: line.text, words: line.words, hijjas: line.hijjas,
        total: line.total, minTotal: line.minTotal, maxTotal: line.maxTotal,
        guessWords: line.guessWords, fitted: !!line.fitted,
        target: target, targets: targets, difference: difference,
        withinLiberty: withinLiberty, status: status,
        bisram: bisram, chaal: chaal,
        ending: endingCheck(line, ending)
      };
    });
    var qafiya = qafiyaPairsFor(form, rawLines, dict);
    return { form: form, lines: lines, misraCount: lines.length,
             expectedMisras: form.misras, qafiya: qafiya,
             shape: shapeCheck(form, lines, qafiya), composite: null };
  }

  /* ------------------------------------------------------------------ *
   * PA.matra(text, dict) — kept for compatibility; now counts with the
   * matra convention (final superheavy = 2+1) and carries the
   * per-source mahiya count without a verdict.
   * ------------------------------------------------------------------ */
  function matraSplit(hijjas, targetFirst, targetSecond) {
    var total = hijjas.reduce(function (s, h) { return s + h.w; }, 0);
    var best = { first: 0, second: total, splitAfter: 0,
                 difference: Math.abs(total - (targetFirst + targetSecond)) +
                             Math.abs(0 - targetFirst) };
    var cum = 0;
    for (var i = 0; i < hijjas.length; i++) {
      cum += hijjas[i].w;
      var diff = Math.abs(cum - targetFirst) +
                 Math.abs((total - cum) - targetSecond);
      if (diff < best.difference)
        best = { first: cum, second: total - cum, splitAfter: i + 1, difference: diff };
    }
    return { target: [targetFirst, targetSecond], first: best.first,
             second: best.second, splitAfter: best.splitAfter,
             difference: best.difference };
  }

  function matra(text, dict, opts) {
    var line = matraLine(text, dict, opts);
    return {
      total: line.total,
      minTotal: line.minTotal,
      maxTotal: line.maxTotal,
      hijjas: line.hijjas,
      guessWords: line.guessWords,
      fitted: line.fitted,
      splits: {
        dohra: matraSplit(line.hijjas, 13, 11),
        soratha: matraSplit(line.hijjas, 11, 13),
        chaupai: { target: 15, targets: [15, 16], total: line.total,
                   difference: Math.min(Math.abs(line.total - 15),
                                        Math.abs(line.total - 16)) },
        mahiya: { displayOnly: true, perSource: true, target: 12,
                  total: line.total },
        tappa: { displayOnly: true, perSource: true, target: 12,
                 total: line.total }
      }
    };
  }

  return {
    normalize: normalize,
    analyzeWord: analyzeWord,
    analyzeMisra: analyzeMisra,
    matchBahrs: matchBahrs,
    matra: matra,
    countVarn: countVarn,
    checkForm: checkForm,
    qafiyaKey: qafiyaKey,
    FORMS: FORMS,
    BAHRS: BAHRS
  };
});
