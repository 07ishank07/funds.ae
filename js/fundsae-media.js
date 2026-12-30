/**
 * Funds.ae Videos & Podcasts: the media library (demo content) and how it is drawn.
 *
 *  - Videos.dc.html (Watch & Learn): tabs All / Videos / Podcasts / Interviews / Events (also ?section=<id> in the
 *    address), one white card per section in the home page's look. "All" shows the newest of each section (one large
 *    video with four beside it, then four of each other kind); a tab shows every item of its section.
 *  - PodcastEpisode.dc.html?ep=<id>: one podcast episode's own page.
 *  - this.html: Top Videos, five cards.
 *
 * The library is edited in Sanity (Watch & Learn -> Videos & Podcasts) and published as api/v1/content.json "media".
 * Until something is published (content.json media is null), demo mode shows the built-in demo items below (titles,
 * durations and dates are placeholders; interviews name roles, never real people) and live mode says the library is
 * coming soon. Items link out (https) to where they are hosted (YouTube, Spotify, Apple Podcasts); nothing is
 * embedded. Any item with a summary or topics has its own page (PodcastEpisode.dc.html?ep=<id>). Paid items say
 * "Sponsored". Everything is drawn with textContent.
 */
(function () {
  'use strict';

  var SECTIONS = [
    { id: 'videos', kind: 'video', title: 'Videos', description: 'News clips, interviews and documentaries.', all: 'All videos →' },
    { id: 'podcasts', kind: 'podcast', title: 'Podcasts', description: 'Audio episodes, each with its own episode page.', all: 'All podcasts →' },
    { id: 'interviews', kind: 'interview', title: 'Interviews', description: 'CEOs, investors, developers and fund managers.', all: 'All interviews →' },
    { id: 'events', kind: 'event', title: 'Events', description: 'Conferences, panel discussions and webinars.', all: 'All events →' }
  ];
  var KIND_LABEL = { video: 'Video', podcast: 'Podcast', interview: 'Interview', event: 'Event' };
  var ALL_SHOWN = 4; // per section under "All"
  var FEATURE_SHOWN = 5; // the Videos section: one large, four beside it
  // Watch & Learn: the picture of an item that has none of its own, by its place in its section (newest first). Licensed
  // stock photos (frontend_demo/img/CREDITS.md); no picture shows twice under "All".
  var LIBRARY_PHOTOS = {
    video: ['videos/screens', 're/res-01-dubai-skyline', 'videos/port', 're/res-05-waterfront', 're/res-03-uae-property', 're/com-08-warehousing',
      're/res-08-build-to-rent', 're/com-01-offices', 're/alt-01-data-centres', 're/alt-07-renewables', 're/alt-11-rail', 'pillars/wealth-management'],
    podcast: ['pillars/pc-private-credit', 'pillars/markets-banking', 're/com-04-reits', 'pillars/pc-private-equity', 're/alt-05-infra-funds', 'pillars/grants-programmes'],
    interview: ['re/com-10-mixed-use', 'videos/desk', 're/com-11-free-zones', 'videos/office', 're/com-12-cre-debt', 'pillars/pc-venture'],
    event: ['re/com-09-flexible-offices', 're/com-05-hotels', 're/com-07-business-parks', 're-commercial-card', 're/res-06-villas', 're/com-03-retail']
  };

  // [id, kind, series, title, date, duration, thumb colour 1-7, format (events) or guest role (interviews)]
  var MEDIA = [
    ['capital-briefing-8', 'video', 'The Capital Briefing', 'Sovereign money, record REIT listings and the Gulf’s private credit rush', '2026-11-26', '14:32', 1],
    ['housing-gap', 'video', 'The Capital Briefing', 'The AED 78bn housing gap, and the private capital plan to close it', '2026-11-24', '15:09', 1],
    ['port-takeover-price', 'video', 'Deal Room', 'The port takeover that set a new price for Gulf logistics', '2026-11-24', '10:14', 3],
    ['dubai-residential-money', 'video', 'Real Estate Capital', 'Where the money is going in Dubai residential', '2026-11-24', '8:40', 4],
    ['family-offices-btr', 'video', 'Real Estate Capital', 'Why Gulf family offices are backing build-to-rent', '2026-11-22', '9:48', 4],
    ['abu-dhabi-logistics-price', 'video', 'The Capital Briefing', 'Abu Dhabi logistics takeover: what the price tells us', '2026-11-20', '13:05', 1],
    ['btr-fund-launch', 'video', 'Deal Room', 'Anatomy of a build-to-rent fund launch', '2026-11-20', '9:32', 3],
    ['grade-a-offices', 'video', 'Real Estate Capital', 'Grade A offices: why rents keep rising', '2026-11-20', '7:55', 4],
    ['infrastructure-trade', 'video', 'Documentary', 'Data centres, desalination and the new infrastructure trade', '2026-11-17', '24:02', 7],
    ['solar-water-financing', 'video', 'Deal Room', 'How a solar and water platform was financed', '2026-11-17', '11:48', 3],
    ['pension-infra-debt', 'video', 'Explainers', 'Pension funds and infrastructure debt, explained in five minutes', '2026-11-13', '5:10', 7],
    ['q3-in-numbers', 'video', 'The Capital Briefing', 'Q3 in numbers: Gulf venture and private equity', '2026-11-13', '11:40', 1],

    ['ep-14', 'podcast', 'The Funds.ae Podcast', 'Episode 14 · The private credit boom, and its risks', '2026-11-24', '38 min', 5],
    ['ep-13', 'podcast', 'The Funds.ae Podcast', 'Episode 13 · What sovereign funds want from partners', '2026-11-20', '42 min', 5],
    ['ep-12', 'podcast', 'The Funds.ae Podcast', 'Episode 12 · Islamic finance meets private equity', '2026-11-17', '36 min', 5],
    ['ep-11', 'podcast', 'The Funds.ae Podcast', 'Episode 11 · Raising a first fund in a slow market', '2026-11-13', '40 min', 5],
    ['ep-10', 'podcast', 'The Funds.ae Podcast', 'Episode 10 · Infrastructure debt for beginners', '2026-11-10', '33 min', 5],
    ['ep-9', 'podcast', 'The Funds.ae Podcast', 'Episode 9 · Private credit for SMEs: who is filling the bank gap?', '2026-11-06', '38 min', 5],

    ['never-selling', 'interview', 'GP Conversations', '“We were never selling”: a developer on turning down a billion-dirham offer', '2026-11-25', '18:44', 2, 'Developer'],
    ['credit-founder', 'interview', 'GP Conversations', 'A credit fund founder on lending where banks won’t', '2026-11-24', '31:20', 2, 'Fund manager'],
    ['difc-platform', 'interview', 'CEO Conversations', 'Building a real estate platform from DIFC', '2026-11-20', '27:45', 2, 'CEO'],
    ['family-office-picks', 'interview', 'Investor Conversations', 'How a family office picks its fund managers', '2026-11-17', '24:10', 2, 'Investor'],
    ['banker-to-gp', 'interview', 'GP Conversations', 'From banker to GP: lessons from a first fund', '2026-11-13', '29:58', 2, 'Fund manager'],
    ['venture-debt-lender', 'interview', 'Investor Conversations', 'Venture debt in the Gulf, explained by a lender', '2026-11-10', '22:36', 2, 'Investor'],

    ['lps-first-time', 'event', 'On Stage', 'What LPs want from first-time fund managers', '2026-11-24', '41:12', 6, 'Panel discussion'],
    ['keynote-next-decade', 'event', 'Fund Managers Forum', 'The next decade of Gulf private capital', '2026-11-20', '28:30', 6, 'Conference keynote'],
    ['re-debt-rate-peak', 'event', 'On Stage', 'Real estate debt after the rate peak', '2026-11-17', '37:44', 6, 'Panel discussion'],
    ['webinar-fund-admin', 'event', 'Funds.ae Webinars', 'Choosing a fund administrator in ADGM and DIFC', '2026-11-15', '52:10', 7, 'Webinar'],
    ['family-office-team', 'event', 'Private Wealth Congress', 'Building a family office team', '2026-11-13', '25:16', 6, 'Fireside chat'],
    ['webinar-islamic-funds', 'event', 'Funds.ae Webinars', 'Structuring a Sharia-compliant real estate fund', '2026-11-08', '47:35', 7, 'Webinar']
  ].map(function (m) {
    return { id: m[0], kind: m[1], series: m[2], title: m[3], date: m[4], duration: m[5], thumb: m[6], label: m[7] || null,
      summary: null, topics: [], url: null, sponsored: false, pillar: null, demo: true };
  });

  // Podcast episode pages: a short description and what is covered (demo text).
  var EPISODES = {
    'ep-14': ['Private credit has become the Gulf’s fastest-growing private market. We look at who is lending, on what terms, and where the risks are building.', ['Why banks are stepping back from mid-market lending', 'How credit funds price risk in the Gulf', 'What could go wrong in a downturn']],
    'ep-13': ['Sovereign wealth funds are writing more co-investment cheques than ever. What do they look for in a fund manager, and what makes them walk away?', ['Co-investment versus fund commitments', 'Governance and reporting expectations', 'Building a long-term relationship']],
    'ep-12': ['Sharia-compliant structures are moving into private equity. We cover how deals are structured and what investors should ask.', ['Murabaha, Ijara and equity structures', 'Screening portfolio companies', 'Where demand is coming from']],
    'ep-11': ['Raising a first fund is hard in any market, and harder in a slow one. What first-time managers are doing differently in 2026.', ['Anchor investors and seed deals', 'Track record without a fund', 'Fees, terms and timelines']],
    'ep-10': ['A plain-English introduction to infrastructure debt: what it is, who buys it and why pension funds like it.', ['Senior versus junior infrastructure debt', 'Typical returns and risks', 'Gulf projects coming to market']],
    'ep-9': ['Small and medium-sized companies need credit that banks often will not provide. Who is filling the gap in the UAE?', ['Government-backed SME schemes', 'Private credit and fintech lenders', 'What borrowers should compare']]
  };

  // Demo episodes carry their page text like Sanity items do.
  MEDIA.forEach(function (m) {
    var detail = EPISODES[m.id];
    if (detail) { m.summary = detail[0]; m.topics = detail[1]; }
  });

  var dateFmt = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : null;
  function dateText(iso) { return dateFmt ? dateFmt.format(new Date(iso + 'T00:00:00Z')) : iso; }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function newestFirst(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }
  var library = MEDIA; // replaced by the published library (start())
  var demoLibrary = true;
  function ofKind(kind) { return library.filter(function (m) { return m.kind === kind; }).sort(newestFirst); }
  function hasPage(item) { return !!item.summary || item.topics.length > 0; }
  function episodeHref(item) { return 'PodcastEpisode.dc.html?ep=' + encodeURIComponent(item.id); }

  /** An https link, or null. */
  function safeUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      var u = new URL(value);
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
    } catch (e) { return null; }
  }

  /** The button text for where an item is hosted. */
  function ctaText(item) {
    var host = '';
    try { host = new URL(item.url).hostname.replace(/^www\./, ''); } catch (e) { /* no host */ }
    if (host === 'youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') return 'Watch on YouTube';
    if (host === 'open.spotify.com' || host === 'spotify.com') return 'Listen on Spotify';
    if (host === 'podcasts.apple.com') return 'Listen on Apple Podcasts';
    return item.kind === 'podcast' ? 'Listen now' : 'Watch now';
  }

  function openOutside(a, url, sponsored) {
    a.href = url;
    a.target = '_blank';
    a.rel = (sponsored ? 'sponsored ' : '') + 'noopener noreferrer';
  }

  /** Episode pages: a CSS-only thumbnail: the series name, a play mark and the duration (no images). */
  function thumb(item, big) {
    var box = el('div', 'vp-thumb vp-t' + item.thumb + (big ? ' vp-thumb-big' : ''));
    box.setAttribute('aria-hidden', 'true');
    box.appendChild(el('span', 'vp-mark', item.series));
    box.appendChild(el('span', 'vp-play'));
    box.appendChild(el('span', 'vp-dur', item.duration));
    return box;
  }

  /**
   * Episode pages: one card of "More episodes". An item with its own page links there (the page has the watch or listen button); otherwise a card with
   * a link opens where the item is hosted, and one without says "coming soon". Demo videos stay plain cards.
   */
  function card(item) {
    var url = safeUrl(item.url);
    var page = hasPage(item);
    var node = el(page || url ? 'a' : 'article', 'vp-card');
    if (page) node.href = episodeHref(item);
    else if (url) openOutside(node, url, item.sponsored);
    node.appendChild(thumb(item));
    var kind = el('p', 'vp-kind', KIND_LABEL[item.kind] + (item.label ? ' · ' + item.label : ''));
    if (item.sponsored) kind.appendChild(el('span', 'vp-sponsored', '· Sponsored'));
    node.appendChild(kind);
    node.appendChild(el('h3', 'vp-title', item.title));
    node.appendChild(el('p', 'vp-meta', item.series + ' · ' + dateText(item.date) + ' · ' + item.duration));
    if (!page && url) node.appendChild(el('span', 'vp-cta', ctaText(item) + ' ↗'));
    else if (!page && !item.demo) node.appendChild(el('span', 'vp-cta vp-soon', 'Coming soon'));
    return node;
  }

  /* --------------------------------- Videos page --------------------------------- */

  /**
   * One item of the library. An item with its own page links there (the page has the watch or listen button); otherwise a
   * card with a link opens where the item is hosted, and one without says "Coming soon". Demo videos stay plain cards.
   */
  function libraryCard(item, place) {
    var url = safeUrl(item.url);
    var page = hasPage(item);
    var node = el(page || url ? 'a' : 'article', 'hm-vd-card');
    if (page) node.href = episodeHref(item);
    else if (url) openOutside(node, url, item.sponsored);
    var by = el('p', 'hm-vd-by hm-vd-by--list');
    if (item.sponsored) by.appendChild(el('span', 'hm-vd-badge hm-vd-badge--paid', 'Sponsored'));
    // The kind is the section's own name, so only the format or the guest's role is added.
    [item.label, item.series, dateText(item.date)].forEach(function (text) { if (text) by.appendChild(el('span', null, text)); });
    if (!page && url) by.appendChild(el('span', null, ctaText(item) + ' ↗'));
    else if (!page && !item.demo) by.appendChild(el('span', null, 'Coming soon'));
    var photos = LIBRARY_PHOTOS[item.kind];
    return photoCard(node, topFromLibrary(item), 'img/' + photos[place % photos.length] + '.webp', by);
  }

  function renderLibrary(root) {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-vp-tab]'));
    var advert = document.querySelector('[data-vp-ad]'); // sits below the first section, whatever the tab
    var current = 'all';

    function sectionCard(s, items) {
      var section = el('section', 'hm-sec');
      section.setAttribute('aria-labelledby', 'vp-' + s.id + '-title');
      var box = el('div', 'hm-in');
      var head = el('div', 'hm-head');
      var h2 = el('h2', null, s.title);
      h2.id = 'vp-' + s.id + '-title';
      head.appendChild(h2);
      if (demoLibrary) head.appendChild(el('span', 'hm-sample', 'Sample'));
      var feature = s.kind === 'video' ? FEATURE_SHOWN : 0;
      var shown = current === 'all' ? items.slice(0, feature || ALL_SHOWN) : items;
      if (shown.length < items.length) {
        var more = el('a', 'hm-more', s.all);
        more.href = 'Videos.dc.html?section=' + s.id;
        more.addEventListener('click', function (event) {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a new tab or window
          event.preventDefault();
          choose(s.id, true);
        });
        head.appendChild(more);
      }
      box.appendChild(head);
      box.appendChild(el('p', 'hm-lead', s.description));
      [['hm-vd', 0, feature], ['hm-vd-grid', feature, shown.length]].forEach(function (part) {
        var some = shown.slice(part[1], part[2]);
        if (!some.length) return;
        var list = el('ul', part[0]);
        some.forEach(function (item, i) { list.appendChild(libraryCard(item, part[1] + i)); });
        box.appendChild(list);
      });
      section.appendChild(box);
      return section;
    }

    function draw() {
      root.textContent = '';
      var watch = document.querySelector('[data-vp-watch]'); // the banner's button
      if (watch) watch.hidden = !library.length;
      SECTIONS.forEach(function (s) {
        if (current !== 'all' && current !== s.id) return;
        var items = ofKind(s.kind);
        if (items.length) root.appendChild(sectionCard(s, items));
      });
      if (!root.children.length) {
        var none = el('section', 'hm-sec');
        var box = el('div', 'hm-in');
        box.appendChild(el('p', 'hm-empty', 'New videos and podcasts are coming soon.'));
        none.appendChild(box);
        root.appendChild(none);
      }
      if (advert) root.insertBefore(advert, root.children[1] || null);
    }
    function choose(id, scroll) {
      current = SECTIONS.some(function (s) { return s.id === id; }) ? id : 'all';
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', String(t.getAttribute('data-vp-tab') === current)); });
      try {
        var url = new URL(window.location.href);
        if (current === 'all') url.searchParams.delete('section'); else url.searchParams.set('section', current);
        window.history.replaceState(null, '', url);
      } catch (e) { /* the address just stays as it was */ }
      draw();
      if (scroll) document.querySelector('.vp-tabs').scrollIntoView({ block: 'start' });
    }
    tabs.forEach(function (t) { t.addEventListener('click', function () { choose(t.getAttribute('data-vp-tab'), false); }); });
    choose(new URLSearchParams(window.location.search).get('section') || 'all', false);
  }

  /* ------------------------------ Podcast episode page ------------------------------ */

  function renderEpisode(root) {
    var id = new URLSearchParams(window.location.search).get('ep');
    var item = library.filter(function (e) { return e.id === id && hasPage(e); })[0];
    root.textContent = '';
    if (!item) {
      root.appendChild(el('h1', 'ep-title', 'Episode not found'));
      var back = el('p', 'ep-blurb');
      var link = el('a', null, 'See all podcast episodes');
      link.href = 'Videos.dc.html?section=podcasts';
      back.appendChild(link);
      root.appendChild(back);
      return;
    }
    document.title = item.title + ' · Funds.ae';
    var kind = el('p', 'vp-kind', KIND_LABEL[item.kind] + ' · ' + item.series);
    if (item.sponsored) kind.appendChild(el('span', 'vp-sponsored', '· Sponsored'));
    root.appendChild(kind);
    root.appendChild(el('h1', 'ep-title', item.title));
    root.appendChild(el('p', 'vp-meta', dateText(item.date) + ' · ' + item.duration + (item.label ? ' · ' + item.label : '')));
    var player = el('div', 'ep-player');
    player.appendChild(thumb(item, true));
    var url = safeUrl(item.url);
    if (url) {
      var cta = el('a', 'ep-cta', ctaText(item) + ' ↗');
      openOutside(cta, url, item.sponsored);
      player.appendChild(cta);
    } else {
      player.appendChild(el('p', 'ep-soon', item.demo ? 'Audio coming soon (demo episode).' : 'Coming soon.'));
    }
    root.appendChild(player);
    if (item.summary) root.appendChild(el('p', 'ep-blurb', item.summary));
    if (item.topics.length) {
      root.appendChild(el('h2', 'ep-sub', item.kind === 'podcast' ? 'In this episode' : 'What it covers'));
      var list = el('ul', 'ep-topics');
      item.topics.forEach(function (t) { list.appendChild(el('li', null, t)); });
      root.appendChild(list);
    }
    var others = ofKind(item.kind).filter(function (e) { return e.id !== item.id; });
    if (others.length) {
      var more = el('section', 'vp-section');
      more.setAttribute('aria-labelledby', 'ep-more-title');
      var head = el('div', 'vp-head');
      var h2 = el('h2', null, item.kind === 'podcast' ? 'More episodes' : 'More ' + SECTIONS.filter(function (s) { return s.kind === item.kind; })[0].title.toLowerCase());
      h2.id = 'ep-more-title';
      head.appendChild(h2);
      more.appendChild(head);
      var grid = el('div', 'vp-grid');
      others.slice(0, 4).forEach(function (e) { grid.appendChild(card(e)); });
      more.appendChild(grid);
      root.appendChild(more);
    }
  }

  /* --------------------------- Home page: Top Videos (this.html) --------------------------- */

  var TOP_ITEMS = 5; // one large, four beside it
  var TOP_SPONSORED = 4; // at most four paid "Videos and Podcasts" placements (sponsors.json sponsoredMedia)
  // Shown when an item has no picture of its own, by place (licensed stock photos: frontend_demo/img/CREDITS.md).
  var TOP_PHOTOS = ['img/videos/screens.webp', 'img/videos/boardroom.webp', 'img/videos/port.webp', 'img/videos/desk.webp', 'img/videos/office.webp'];
  var sponsoredMedia = []; // set by start() from sponsors.json

  /** Where one of our cards goes: its own page, where it is hosted, or (no link yet) its section of the Videos page. */
  function topLink(a, item) {
    var url = safeUrl(item.url);
    if (hasPage(item)) a.href = episodeHref(item);
    else if (url) openOutside(a, url, item.sponsored);
    else {
      var section = SECTIONS.filter(function (s) { return s.kind === item.kind; })[0];
      a.href = 'Videos.dc.html' + (section ? '?section=' + section.id : '');
    }
  }

  /** What a card needs, from a library item or a paid placement (its label is VIDEO or PODCAST). */
  function topFromLibrary(item) {
    return { item: item, title: item.title, series: item.series, length: item.duration, image: item.image, audio: item.kind === 'podcast', kind: KIND_LABEL[item.kind], paid: item.sponsored };
  }
  function topFromPlacement(item) {
    var label = item.label ? item.label.charAt(0) + item.label.slice(1).toLowerCase() : 'Video';
    return { placement: item, title: item.title, series: null, length: null, image: item.image, audio: /^podcast$/i.test(label), kind: label, paid: true };
  }

  /** A card in the home page's look (home.css, hm-vd-card): picture, play mark, length, title, then the line `by`. */
  function photoCard(node, v, photo, by) {
    var api = window.FundsAeApi;
    var pic = el('span', 'hm-vd-pic');
    var img = el('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = (api && api.imageUrl(v.image)) || photo;
    pic.appendChild(img);
    var play = el('span', 'hm-vd-play' + (v.audio ? ' is-audio' : ''));
    play.setAttribute('aria-hidden', 'true');
    pic.appendChild(play);
    if (v.length) pic.appendChild(el('span', 'hm-vd-len', v.length));
    node.appendChild(pic);
    node.appendChild(el('h3', 'hm-vd-title', v.title));
    node.appendChild(by);
    var li = el('li');
    li.appendChild(node);
    return li;
  }

  function topCard(v, place) {
    var api = window.FundsAeApi;
    var linked = el('a', 'hm-vd-card');
    var node = linked;
    if (v.item) topLink(linked, v.item);
    // A paid placement links to the sponsor's https address, if it has one.
    else if (!(api && api.setLink(linked, v.placement.url, { sponsored: true, httpsOnly: true }))) node = el('article', 'hm-vd-card');
    var by = el('p', 'hm-vd-by');
    by.appendChild(el('span', 'hm-vd-badge' + (v.paid ? ' hm-vd-badge--paid' : ''), v.paid ? 'Sponsored' : 'Funds.ae original'));
    by.appendChild(el('span', null, v.kind));
    return photoCard(node, v, TOP_PHOTOS[place], by);
  }

  /**
   * Top Videos ([data-vp-top]): our newest video large (else our newest item of any kind), then up to four paid
   * placements, then the newest of the rest of the library. Hidden when there is nothing to show.
   */
  function renderTop(root) {
    var row = root.querySelector('[data-vp-top-row]');
    if (!row) return;
    var latest = library.slice().sort(newestFirst);
    var ours = latest.filter(function (m) { return !m.sponsored; });
    var lead = ours.filter(function (m) { return m.kind !== 'podcast'; })[0] || ours[0];
    var paid = sponsoredMedia.filter(function (m) { return !!m.title; }).slice(0, TOP_SPONSORED).map(topFromPlacement);
    var cards = (lead ? [topFromLibrary(lead)] : []).concat(paid,
      latest.filter(function (m) { return m !== lead; }).map(topFromLibrary)).slice(0, TOP_ITEMS);
    row.textContent = '';
    cards.forEach(function (v, i) { row.appendChild(topCard(v, i)); });
    root.hidden = !cards.length;
  }

  function draw() {
    var box = document.querySelector('[data-vp-library]');
    if (box) renderLibrary(box);
    var episode = document.querySelector('[data-vp-episode]');
    if (episode) renderEpisode(episode);
    var top = document.querySelector('[data-vp-top]');
    if (top) renderTop(top);
  }

  /**
   * The published library from api/v1/content.json: null (nothing published) keeps the demo library in demo mode and
   * shows "coming soon" in live mode. If the API cannot be reached the page keeps the demo library.
   */
  function start() {
    var api = window.FundsAeApi;
    if (!api || !document.querySelector('[data-vp-library], [data-vp-episode], [data-vp-top]')) { draw(); return; }
    var sponsors = document.querySelector('[data-vp-top]')
      ? api.get('sponsors.json', 'sponsors').then(function (doc) {
        sponsoredMedia = api.items(doc && doc.slots && doc.slots.sponsoredMedia, api.valid.sponsorItem, 'sponsoredMedia items');
      }).catch(function (err) { if (api.warn) api.warn('Sponsored videos could not be loaded', err); })
      : null;
    Promise.all([api.meta(), api.get('content.json', 'content'), sponsors]).then(function (res) {
      var media = res[1] && res[1].media;
      if (Array.isArray(media)) {
        library = api.items(media, api.valid.mediaItem, 'Videos & Podcasts items');
        demoLibrary = false;
      } else if (res[0] && res[0].mode === 'live') {
        library = [];
        demoLibrary = false;
      }
    }).catch(function (err) {
      if (api.warn) api.warn('The Videos & Podcasts library could not be loaded; showing the demo library', err);
    }).then(draw);
  }
  window.FundsAeMedia = Object.freeze({ sections: SECTIONS, items: MEDIA, isDemo: function () { return demoLibrary; } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
