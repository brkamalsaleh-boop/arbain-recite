/* Recitation matcher: aligns what was heard against the expected hadith text. */
(function (root) {
  var DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
  function strip(s) { return s.replace(DIAC, '').replace(/ـ/g, ''); }
  function norm(w) {
    return strip(w)
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[^ء-يa-z0-9]/gi, '');
  }
  function tokens(text) {
    text = String(text).replace(/\uFDFA/g, ' \u0635\u0644\u0649 \u0627\u0644\u0644\u0647 \u0639\u0644\u064A\u0647 \u0648\u0633\u0644\u0645 ').replace(/\uFDF2/g, ' \u0627\u0644\u0644\u0647 ');
    return strip(text).replace(/[،؛؟.,:;!?"'()«»\-–—]/g, ' ')
      .split(/\s+/).map(norm).filter(Boolean);
  }
  function lev(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) { d[0][j] = j; }
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function skel(w) { return w.charAt(0) + w.slice(1).replace(/[\u0627\u0648\u064A]/g, ''); }
  function key(w) { return skel(w.replace(/\u0630/g, '\u0632').replace(/\u0638/g, '\u0636').replace(/\u062B/g, '\u0633').replace(/\u0635/g, '\u0633').replace(/\u0637/g, '\u062A').replace(/\u0642/g, '\u0643').replace(/\u0639/g, '')); }
  function same(h, e) {
    if (!h || !e) return false;
    if (h === e) return true;
    if (h.length >= 3 && e.length >= 3 && key(h) === key(e) && key(e).length >= 2) return true;
    if (h.length > 1 && e.length > 1 && skel(h) === skel(e) && skel(e).length >= 2) return true;
    if (h === 'و' + e || e === 'و' + h) return true;
    var L = Math.max(h.length, e.length);
    var r = 1 - lev(h, e) / L;
    if (L <= 4) return false;
    return L <= 6 ? r >= 0.8 : r >= 0.72;
  }
  /* exp: array of display words; heardText: everything heard so far.
     live=true leaves unheard words pending; live=false marks them missed. */
  function align(exp, heardText, live, alts) {
    alts = alts || new Set();
    var E = exp.map(norm), H = tokens(heardText), n = E.length, N = H.length;
    var st = E.map(function () { return 'pending'; }), got = E.map(function () { return ''; });
    var extras = [], i = 0, j = 0, k, f;
    while (j < N && i < n) {
      var h = H[j];
      if (same(h, E[i]) || (alts.has(E[i]) && !(i + 1 < n && same(h, E[i + 1])))) { st[i] = 'ok'; i++; j++; continue; }
      if (j + 1 < N && same(h + H[j + 1], E[i])) { st[i] = 'ok'; i++; j += 2; continue; }
      if (i + 1 < n && same(h, E[i] + E[i + 1])) { st[i] = st[i + 1] = 'ok'; i += 2; j++; continue; }
      if (j + 1 < N && same(H[j + 1], E[i])) { extras.push(h); j++; continue; }
      if (j + 1 < N && i + 1 < n && same(H[j + 1], E[i + 1])) { st[i] = 'wrong'; got[i] = h; i++; j++; continue; }
      f = -1;
      for (k = 1; k <= 3; k++) if (i + k < n && same(h, E[i + k])) { f = k; break; }
      if (f > 0) { for (k = 0; k < f; k++) st[i + k] = 'miss'; st[i + f] = 'ok'; i += f + 1; j++; continue; }
      if (live && j === N - 1) break;
      st[i] = 'wrong'; got[i] = h; i++; j++;
    }
    for (; j < N; j++) if (i >= n) extras.push(H[j]);
    if (!live) for (k = 0; k < n; k++) if (st[k] === 'pending') st[k] = 'miss';
    var ok = st.filter(function (s) { return s === 'ok'; }).length;
    return { states: st, heard: got, extras: extras, ok: ok, total: n, cursor: i,
      score: n ? Math.round(100 * ok / n) : 0 };
  }

  /* Strict mode: the cursor only moves when the current word is said correctly.
     Words said after a mistake are "fixed" (shown red); peeked words are "peeked". */
  function alignStrict(exp, heardText, live, peeked, alts) {
    alts = alts || new Set();
    var E = exp.map(norm), H = tokens(heardText), n = E.length, N = H.length;
    var st = E.map(function () { return 'pending'; }), got = E.map(function () { return ''; });
    var err = E.map(function () { return 0; }), i = 0, j = 0, k;
    peeked = peeked || new Set();
    function done(x) { st[x] = peeked.has(x) ? 'peeked' : (err[x] ? 'fixed' : 'ok'); }
    while (j < N && i < n) {
      var h = H[j];
      if (same(h, E[i])) { done(i); i++; j++; continue; }
      if (j + 1 < N && same(h + H[j + 1], E[i])) { done(i); i++; j += 2; continue; }
      if (i + 1 < n && same(h, E[i] + E[i + 1])) { done(i); done(i + 1); i += 2; j++; continue; }
      if (alts.has(E[i]) && !(i + 1 < n && same(h, E[i + 1]))) { done(i); i++; j++; continue; }
      if (live && j === N - 1) break;
      if ((i > 0 && same(h, E[i - 1])) || (i > 1 && same(h, E[i - 2]))) { j++; continue; }
      if (err[i] >= 2 && i + 1 < n && same(h, E[i + 1])) { st[i] = 'fixed'; i++; continue; }
      err[i]++; got[i] = got[i] ? got[i] + '، ' + h : h; j++;
    }
    if (!live) for (k = 0; k < n; k++) if (st[k] === 'pending') st[k] = err[k] ? 'wrong' : 'miss';
    var ok = st.filter(function (s) { return s === 'ok'; }).length;
    return { states: st, heard: got, extras: [], errors: err, ok: ok, total: n, cursor: i,
      score: n ? Math.round(100 * ok / n) : 0 };
  }
  var api = { strip: strip, norm: norm, tokens: tokens, align: align, alignStrict: alignStrict };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Match = api;
})(this);
