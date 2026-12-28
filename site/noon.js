/* Words containing letters Jameel/Nafees lack (ݨ U+0768 and kin) break
 * when only that one glyph falls back to another font: the join into
 * the letter is cut and the word looks torn (user screenshot 28 Dec
 * 2026: سجݨ ہݨ وہنڈے). Fix: wrap each such WORD in .noon-word so the
 * whole word is shaped by Noto Nastaliq Urdu, which has every letter.
 * Textareas/inputs cannot hold spans; CSS gives them Noto first. */
(function () {
  'use strict';
  var MISSING = /[\u0604\u0609-\u060b\u061c\u061e\u0620\u063b-\u0640\u0654\u0658\u0659\u065d-\u065f\u066c\u066e\u066f\u0671-\u0673\u067a-\u067d\u067f-\u0681\u0683-\u0685\u0687\u0689-\u068f\u0693\u0696\u0699\u069a\u069e\u06a1\u06a4\u06a6\u06ab\u06b0\u06b1\u06b3\u06b7\u06bb\u06bc\u06c0\u06c4\u06c6\u06c7\u06ca\u06cd\u06d0\u06d3\u06d5\u06dd\u06de\u06e0\u06e1\u06e9\u06ee\u06ef\u06ff\u0759\u075c\u0763\u0767-\u077d]/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1 };

  function wrapTextNode(node) {
    var text = node.nodeValue;
    if (!MISSING.test(text)) return;
    var parts = text.split(/(\s+)/);
    var frag = document.createDocumentFragment();
    var changed = false;
    parts.forEach(function (part) {
      if (part && !/^\s+$/.test(part) && MISSING.test(part)) {
        var span = document.createElement('span');
        span.className = 'noon-word';
        span.textContent = part;
        frag.appendChild(span);
        changed = true;
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    });
    if (changed && node.parentNode) node.parentNode.replaceChild(frag, node);
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (SKIP[root.tagName]) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var p = node.parentNode;
        while (p && p !== root) {
          if (SKIP[p.tagName] || (p.className && String(p.className).indexOf('noon-word') !== -1)) {
            return NodeFilter.FILTER_REJECT;
          }
          p = p.parentNode;
        }
        return MISSING.test(node.nodeValue)
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(wrapTextNode);
  }

  function start() {
    scan(document.body);
    if (window.MutationObserver) {
      var queued = false;
      var observer = new MutationObserver(function () {
        if (queued) return;
        queued = true;
        setTimeout(function () { queued = false; scan(document.body); }, 60);
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
  window.PA_noonScan = scan;
})();
