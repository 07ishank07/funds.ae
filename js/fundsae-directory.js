/* UAE Grants & Business Funding Directory (frontend_demo/FundingDirectory.dc.html): filters, sort, counts and the
   filters in the address (?category=sme-finance&place=dubai&q=...). It only reads the cards' data-* attributes and
   text, and sets text with textContent. js/fundsae-connector.js may replace the cards with the programmes published
   from Sanity; it then calls window.__fdRefresh. */
(function () {
  'use strict';
  var grid = document.querySelector('[data-fundsae-slot="funding-directory"]');
  var form = document.querySelector('[data-fd-filters]');
  if (!grid || !form) return;
  var tiles = Array.prototype.slice.call(document.querySelectorAll('[data-fd-cat]'));
  var count = document.querySelector('[data-fd-count]');
  var empty = document.querySelector('[data-fd-empty]');
  var results = document.getElementById('programmes');
  // An emirate also matches the UAE-wide programmes; the four northern emirates also match "Northern Emirates".
  var NORTHERN = { ajman: 1, 'umm-al-quwain': 1, 'ras-al-khaimah': 1, fujairah: 1 };
  var FIELDS = ['q', 'place', 'stage', 'by', 'sort'];
  var state = { category: '', q: '', place: '', stage: '', by: '', sort: '', open: false, all: false };

  function isArabic() { return typeof window.__fundsLang === 'function' && window.__fundsLang() === 'ar'; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function cards() { return Array.prototype.slice.call(grid.querySelectorAll('.fd-card')); }
  function attr(card, name) { return card.getAttribute('data-' + name) || ''; }
  function words(card) {
    if (!card.__fdText) card.__fdText = (card.textContent || '').toLowerCase().replace(/\s+/g, ' ');
    return card.__fdText;
  }

  /** Does the card pass every filter (except the group, when skipCategory)? */
  function matches(card, skipCategory) {
    if (!skipCategory && state.category && attr(card, 'category') !== state.category) return false;
    if (state.place) {
      var place = attr(card, 'place');
      var ok = place === state.place || (state.place !== 'uae' && place === 'uae') || (NORTHERN[state.place] && place === 'northern');
      if (!ok) return false;
    }
    if (state.stage && (' ' + attr(card, 'stages') + ' ').indexOf(' ' + state.stage + ' ') === -1) return false;
    if (state.by && attr(card, 'by') !== state.by) return false;
    if (state.open && !(attr(card, 'rolling') === 'true' || (attr(card, 'deadline') && attr(card, 'deadline') >= today()))) return false;
    if (state.all && attr(card, 'nationals') === 'true') return false;
    if (state.q) {
      var text = words(card);
      var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < terms.length; i++) if (text.indexOf(terms[i]) === -1) return false;
    }
    return true;
  }

  function name(card) { var h = card.querySelector('h3'); return h ? h.textContent : ''; }
  // Rolling programmes after dated ones, programmes with no date last.
  function deadlineKey(card) { return attr(card, 'rolling') === 'true' ? '9998' : (attr(card, 'deadline') || '9999'); }
  function sorter(a, b) {
    if (state.sort === 'az') return name(a).localeCompare(name(b));
    if (state.sort === 'checked') return attr(b, 'checked').localeCompare(attr(a, 'checked')) || name(a).localeCompare(name(b));
    if (state.sort === 'deadline') return deadlineKey(a).localeCompare(deadlineKey(b)) || name(a).localeCompare(name(b));
    return (a.__fdOrder || 0) - (b.__fdOrder || 0);
  }

  function writeAddress() {
    try {
      var url = new URL(window.location.href);
      ['category'].concat(FIELDS).forEach(function (k) { if (state[k]) url.searchParams.set(k, state[k]); else url.searchParams.delete(k); });
      ['open', 'all'].forEach(function (k) { if (state[k]) url.searchParams.set(k, '1'); else url.searchParams.delete(k); });
      window.history.replaceState(null, '', url);
    } catch (e) { /* the address just stays as it was */ }
  }

  function apply() {
    var list = cards();
    list.forEach(function (card, i) { if (card.__fdOrder === undefined) card.__fdOrder = i; });
    var shown = 0;
    list.slice().sort(sorter).forEach(function (card) {
      var ok = matches(card, false);
      card.hidden = !ok;
      if (ok) shown++;
      grid.appendChild(card);
    });
    // The featured card is wide only in the default order with no group chosen.
    list.forEach(function (card) { card.classList.toggle('fd-card--feat', attr(card, 'featured') === 'true' && !state.sort && !state.category); });
    tiles.forEach(function (tile) {
      var id = tile.getAttribute('data-fd-cat');
      var n = list.filter(function (c) { return attr(c, 'category') === id && matches(c, true); }).length;
      var out = tile.querySelector('[data-fd-n]');
      if (out) out.textContent = String(n);
      tile.setAttribute('aria-pressed', String(state.category === id));
    });
    if (count) count.textContent = isArabic() ? 'عرض ' + shown + ' من ' + list.length + ' برنامج' : 'Showing ' + shown + ' of ' + list.length + ' programmes';
    if (empty) empty.hidden = shown !== 0;
    writeAddress();
  }

  function readForm() {
    FIELDS.forEach(function (k) { var el = form.elements[k]; state[k] = el ? String(el.value || '').trim() : ''; });
    state.open = !!(form.elements.open && form.elements.open.checked);
    state.all = !!(form.elements.all && form.elements.all.checked);
  }

  function writeForm() {
    FIELDS.forEach(function (k) {
      var el = form.elements[k];
      if (!el) return;
      // A value that is not one of a list's options is dropped.
      if (el.tagName === 'SELECT' && !Array.prototype.some.call(el.options, function (o) { return o.value === state[k]; })) state[k] = '';
      el.value = state[k];
    });
    if (form.elements.open) form.elements.open.checked = state.open;
    if (form.elements.all) form.elements.all.checked = state.all;
  }

  function clearAll() {
    state = { category: '', q: '', place: '', stage: '', by: '', sort: '', open: false, all: false };
    writeForm();
    apply();
  }

  form.addEventListener('input', function () { readForm(); apply(); });
  form.addEventListener('change', function () { readForm(); apply(); });
  form.addEventListener('submit', function (event) { event.preventDefault(); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-fd-clear]'), function (b) { b.addEventListener('click', clearAll); });
  tiles.forEach(function (tile) {
    tile.addEventListener('click', function () {
      var id = tile.getAttribute('data-fd-cat');
      state.category = state.category === id ? '' : id;
      apply();
      if (state.category && results) results.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  });

  // Opened with filters in the address: restore them (unknown values are dropped).
  try {
    var params = new URLSearchParams(window.location.search);
    var cat = params.get('category') || '';
    state.category = tiles.some(function (t) { return t.getAttribute('data-fd-cat') === cat; }) ? cat : '';
    FIELDS.forEach(function (k) { state[k] = (params.get(k) || '').slice(0, 80); });
    state.open = params.get('open') === '1';
    state.all = params.get('all') === '1';
  } catch (e) { /* no filters */ }
  writeForm();
  apply();
  // The count is written here, so it is redone when the language changes.
  if (window.FundsAeApi && typeof window.FundsAeApi.onLanguageChange === 'function') window.FundsAeApi.onLanguageChange(apply);

  // After the connector has replaced the cards: keep the filters, recount.
  window.__fdRefresh = function () { apply(); if (window.location.hash) { var t = document.getElementById(window.location.hash.slice(1)); if (t) t.scrollIntoView({ block: 'start' }); } };
})();
