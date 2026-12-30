/*!
 * Funds.ae connector: fills the page's data slots from the API.
 * Needs js/fundsae-api.js loaded first.
 *
 * A slot is any element with data-fundsae-slot="<name>" (the full list is the
 * "UI contract" table in backend/README.md). For each slot the connector
 * clones one of the slot's own placeholder rows as a template, so the page's
 * styling is kept, and fills the clone with API data using textContent only.
 *
 * Demo data never passes as real:
 *  - live mode: placeholders are always replaced; if the API has nothing for a
 *    slot, a short "nothing yet" note is shown instead;
 *  - demo mode: API demo data replaces the placeholders and a "Demo data"
 *    badge is shown;
 *  - API unreachable: the page keeps its built-in content (and says so in the console).
 */
(function () {
  'use strict';

  var api = window.FundsAeApi;
  if (!api) {
    try { console.warn('[Funds.ae] fundsae-api.js must be loaded before fundsae-connector.js'); } catch (e) { /* no console */ }
    return;
  }

  var LIMITS = { tileHeadline: 110, eventsPerList: 10, eventsMax: 100 };
  // The six news pillars (backend/config/taxonomy.json "pillars"): short labels for source lines, events and tags.
  var PILLAR_SHORT = { 'real-estate': 'Real Estate', funds: 'Funds', 'private-capital': 'Private Capital', 'business-funding': 'SME Funding', wealth: 'Wealth', markets: 'Markets' };
  var SPONSORED_POSTS_SHOWN = 4; // home Sponsored Posts box
  // Home Latest News regions: UAE (key "News"), GCC ("GCC": the other five GCC states, no UAE) and International
  // ("Global": no GCC country). regionOf() puts every story in exactly one region.
  var REGIONS = { uae: 'News', world: 'Global' };
  var GCC_GEOGRAPHIES = ['saudi-arabia', 'gcc'];
  var GCC_WORDS = /\b(saudi|ksa|riyadh|jeddah|dammam|qatar|qatari|doha|kuwait|kuwaiti|bahrain|bahraini|manama|oman|omani|muscat|gcc)\b/i;

  /**
   * Which home tab a story belongs to. By the editors' geography: UAE first, then Saudi Arabia / other GCC, else
   * International. A story without geography: a "uae" story stays UAE, a world story that names a GCC state is GCC.
   */
  function regionOf(story) {
    var geo = (Array.isArray(story.geography) ? story.geography : []).map(function (g) { return g && g.id; });
    if (geo.indexOf('uae') !== -1) return 'News';
    if (geo.some(function (id) { return GCC_GEOGRAPHIES.indexOf(id) !== -1; })) return 'GCC';
    if (geo.length) return 'Global';
    if (story.category === 'uae') return 'News';
    return GCC_WORDS.test(story.headline || '') ? 'GCC' : (REGIONS[story.category] || 'Global');
  }
  var EMPTY_TEXT = 'Nothing to show yet. Check back soon.';
  // mode: the whole site (demo or live). newsLive: real, approved news only (meta.json newsLive), which can be on while
  // the rest of the site stays in demo mode: news boxes then never fall back to, or pad with, the built-in demo stories.
  var state = { mode: null, newsLive: false };
  var loads = {};

  /* ---------------------------------- helpers --------------------------------- */

  function slots(name) {
    return Array.prototype.slice.call(document.querySelectorAll('[data-fundsae-slot="' + name + '"]'));
  }
  function hasSlot(name) { return !!document.querySelector('[data-fundsae-slot="' + name + '"]'); }
  function children(container, selector) {
    return Array.prototype.slice.call(container.querySelectorAll(selector));
  }
  function truncate(text, max) {
    return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '').trimEnd() + '…' : text;
  }
  function load(name, resource) {
    if (!loads[name]) loads[name] = api.get(name, resource);
    return loads[name];
  }
  function initials(text) {
    var words = String(text || '').replace(/\([^)]*\)/g, ' ').split(/\s+/).filter(Boolean);
    return ((words[0] || '?').charAt(0) + (words[1] || '').charAt(0)).toUpperCase();
  }
  function retire(container, rows) {
    var hideOnly = container.hasAttribute('data-fundsae-hide-placeholders');
    rows.forEach(function (row) {
      if (row.hasAttribute('data-fundsae-row')) { row.remove(); return; }
      if (!hideOnly) { row.remove(); return; }
      row.hidden = true;
      row.style.display = 'none';
      row.setAttribute('aria-hidden', 'true');
      row.setAttribute('data-fundsae-placeholder', '');
    });
  }

  function emptyNote(container) {
    var note = document.createElement(container.tagName === 'UL' || container.tagName === 'OL' ? 'li' : 'p');
    note.textContent = EMPTY_TEXT;
    note.setAttribute('data-fundsae-row', '');
    note.style.cssText = 'list-style: none; margin: 8px 0; font-size: 14px; color: #5A6878';
    return note;
  }

  /**
   * Replaces a slot's rows with API items.
   * @returns {boolean} false when the slot was left untouched (no items outside live mode, or no template).
   */
  function fillList(container, rowSelector, list, fill, opts) {
    opts = opts || {};
    var live = opts.live !== undefined ? opts.live : state.mode === 'live';
    if (!list.length && !live) return false;
    var rows = children(container, rowSelector).filter(function (r) { return !r.hasAttribute('data-fundsae-placeholder'); });
    var template = container.__fundsTemplate || opts.template || rows[0];
    if (!template) return false;
    container.__fundsTemplate = template.cloneNode(true);
    retire(container, rows);
    var anchor = opts.before || null;
    if (!list.length) {
      container.insertBefore(emptyNote(container), anchor);
      return true;
    }
    list.forEach(function (item, i) {
      var row = container.__fundsTemplate.cloneNode(true);
      row.hidden = false;
      if (row.style.display === 'none') row.style.display = '';
      row.removeAttribute('aria-hidden');
      row.removeAttribute('id');
      row.setAttribute('data-fundsae-row', '');
      fill(row, item, i);
      container.insertBefore(row, anchor);
    });
    return true;
  }

  /** A logo box: sponsor image if provided, otherwise its short text on the sponsor's colours. */
  function logoBox(box, item, useGradient) {
    if (!box) return;
    box.removeAttribute('role');
    box.setAttribute('aria-hidden', 'true');
    var image = api.imageUrl(item.image);
    if (image) {
      box.textContent = '';
      box.style.background = '#FFFFFF url("' + image + '") center / contain no-repeat';
      return;
    }
    box.textContent = item.logoText || initials(item.title);
    var from = api.hex(item.colorFrom);
    var to = api.hex(item.colorTo);
    if (from && to && useGradient) box.style.background = 'linear-gradient(145deg, ' + from + ', ' + to + ')';
    else if (from) box.style.background = from;
  }

  /** A small pillar label (Real Estate, Funds…) placed after an element; removed when the item has no pillar. */
  function pillarTag(container, after, pillar) {
    var label = PILLAR_SHORT[pillar] || '';
    var tag = container.querySelector('.fx-pillar-tag');
    if (!label) { if (tag) tag.remove(); return; }
    if (!tag) {
      tag = document.createElement('span');
      tag.className = 'fx-pillar-tag';
      if (after && after.parentNode) after.parentNode.insertBefore(tag, after.nextSibling);
      else container.appendChild(tag);
    }
    tag.textContent = api.tr(label);
  }

  function sponsorLink(a, item) {
    return api.setLink(a, item.url, { sponsored: item.sponsored, httpsOnly: true });
  }

  /* ------------------------------ masthead: date, badge ------------------------ */

  function renderDate() {
    document.querySelectorAll('[data-fundsae-date]').forEach(function (node) {
      var target = node.querySelector('[data-fundsae-date-text]');
      if (!target) {
        target = document.createElement('span');
        target.setAttribute('data-fundsae-date-text', '');
        node.textContent = '';
        node.appendChild(target);
      }
      var arabic = api.lang() === 'ar';
      target.textContent = new Intl.DateTimeFormat(arabic ? 'ar-AE-u-nu-latn' : 'en-GB', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai'
      }).format(new Date()).replace(/,/g, '');
    });
  }

  function renderBadge() {
    if (state.mode !== 'demo') return;
    document.querySelectorAll('[data-fundsae-badge]').forEach(function (node) {
      if (node.querySelector('[data-fundsae-demo]')) return;
      var badge = document.createElement('span');
      badge.setAttribute('data-fundsae-demo', '');
      badge.title = 'Sample content. Switch backend/config/settings.json to live mode for real data.';
      badge.textContent = 'Demo data';
      badge.style.cssText = 'display: inline-block; margin-inline-start: 10px; padding: 1px 8px; border: 1px solid #1FA37C; border-radius: 999px; font-size: 12px; font-weight: 500; line-height: 1.6; letter-spacing: 0.04em; color: #0B7A5E; vertical-align: middle; text-transform: none';
      node.appendChild(badge);
    });
  }

  /** Several story lists as one: each story once, newest first. */
  function mergeStoryDocs(docs) {
    var seen = {};
    var items = [];
    docs.forEach(function (doc) {
      (doc && Array.isArray(doc.items) ? doc.items : []).forEach(function (story) {
        if (!story || seen[story.id]) return;
        seen[story.id] = true;
        items.push(story);
      });
    });
    items.sort(function (a, b) { return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0); });
    return { items: items };
  }

  /** "2h", "3d", "2w" from an ISO date (news lists). */
  function newsAge(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var hours = Math.max(0, Math.floor((Date.now() - t) / 3600000));
    if (hours < 24) return hours < 1 ? 'now' : hours + 'h';
    var days = Math.floor(hours / 24);
    return days < 14 ? days + 'd' : Math.floor(days / 7) + 'w';
  }

  /* ----------------------------------- events ---------------------------------- */

  var monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  function eventDate(ev) {
    var start = new Date(ev.startDate + 'T00:00:00Z');
    var end = ev.endDate && ev.endDate !== ev.startDate ? new Date(ev.endDate + 'T00:00:00Z') : null;
    var startMonth = monthFmt.format(start);
    if (!end) return { day: String(start.getUTCDate()), month: startMonth };
    var endMonth = monthFmt.format(end);
    return {
      day: start.getUTCDate() + '-' + end.getUTCDate(),
      month: endMonth === startMonth ? startMonth : startMonth + '-' + endMonth
    };
  }

  function renderEvents(doc) {
    var today = api.dubaiToday();
    var upcoming = api.items(doc.items, api.valid.event, 'events').filter(function (ev) {
      return (ev.endDate || ev.startDate) >= today;
    });
    slots('events').forEach(function (list) {
      // The Events page asks for more rows with data-fundsae-limit.
      var limit = parseInt(list.getAttribute('data-fundsae-limit'), 10);
      limit = limit > 0 ? Math.min(limit, LIMITS.eventsMax) : LIMITS.eventsPerList;
      fillList(list, ':scope > li', upcoming.slice(0, limit), function (li, ev) {
        var when = eventDate(ev);
        // Events page rows use classes; the home page rows are styled inline.
        var day = li.querySelector('.day') || li.querySelector(':scope > div:first-child > span:first-child');
        var month = li.querySelector('.month') || li.querySelector(':scope > div:first-child > span:last-child');
        var name = li.querySelector('.event-title');
        var type = li.querySelector('.event-type') || li.querySelector(':scope > div:nth-child(2) a');
        var city = li.querySelector('.city') || li.querySelector(':scope > div:nth-child(2) span');
        if (day) day.textContent = when.day;
        if (month) month.textContent = when.month;
        if (name) {
          name.textContent = ev.title;
          if (name.tagName === 'A') api.setLink(name, ev.url, { httpsOnly: true });
        }
        if (type) {
          type.textContent = ev.eventType;
          type.title = ev.title + (ev.venue ? ', ' + ev.venue : '');
          if (type.tagName === 'A') api.setLink(type, ev.url, { httpsOnly: true });
        }
        if (city) city.textContent = ev.city;
        pillarTag(li, name || type, ev.pillar);
      });
    });
  }

  /* ---------------------------------- sponsors --------------------------------- */

  function renderSponsors(doc) {
    var pick = function (name) { return api.sponsors(doc, name); };

    // Sponsored Posts (home): the sponsor's name ("Zoho:", the item's label), the logo (or initials tile), the
    // headline and " — message". The first four show; the rest stay published for when earlier ones end.
    slots('sponsor-posts').forEach(function (list) {
      var aside = list.closest('.hm-sp');
      if (aside && state.mode === 'live') aside.hidden = !pick('sponsoredPosts').length;
      fillList(list, ':scope > li', pick('sponsoredPosts').slice(0, SPONSORED_POSTS_SHOWN), function (li, item) {
        var sponsor = li.querySelector('.fx-sp-sponsor');
        if (sponsor) {
          sponsor.textContent = item.label ? item.label + ':' : '';
          sponsor.hidden = !item.label;
        }
        logoBox(li.querySelector('.fx-sp-logo'), item, false);
        var a = li.querySelector('.fx-sp-title') || li.querySelector('a');
        a.textContent = item.title;
        a.removeAttribute('title');
        var blurb = li.querySelector('.fx-sp-blurb');
        if (blurb) {
          blurb.textContent = item.blurb ? ' \u2014 ' + item.blurb : '';
          blurb.hidden = !item.blurb;
        }
        sponsorLink(a, item);
        pillarTag(li, a, item.pillar);
      });
    });

    // Paid "Videos and Podcasts" placements (sponsoredMedia) are drawn by js/fundsae-media.js in the home page's
    // Videos & Podcasts strip, ahead of the library items.

    // Pillar partner (slot "pillar-partner", data-pillar): "In partnership with" and the partner's logo or name, linked
    // as a sponsored link. The lines are empty and hidden until a partner is set; only Funds keeps an invitation to
    // become one.
    slots('pillar-partner').forEach(function (line) {
      var partner = pick('pillarPartners').filter(function (item) { return item.pillar === line.getAttribute('data-pillar'); })[0];
      if (!partner) return;
      line.textContent = '';
      var lead = document.createElement('span');
      lead.textContent = api.tr('In partnership with');
      var a = document.createElement('a');
      a.className = 'fx-pillar-partner-name';
      var image = api.imageUrl(partner.image);
      if (image) {
        var img = document.createElement('img');
        img.src = image;
        img.alt = partner.title;
        img.loading = 'lazy';
        a.appendChild(img);
      } else {
        a.textContent = partner.title;
      }
      sponsorLink(a, partner);
      line.appendChild(lead);
      line.appendChild(a);
      line.setAttribute('data-fundsae-partner', partner.id);
      line.hidden = false;
    });

    renderFundingSponsors(pick);
    renderAdverts(pick);
  }

  /** The photo adverts of Watch & Learn and Events: a booked campaign takes the example's place; live mode has no example. */
  function renderAdverts(pick) {
    [['watch-banner', 'watchBanner', 1600], ['events-banner', 'eventsBanner', 800]].forEach(function (spot) {
      slots(spot[0]).forEach(function (a) {
        var item = pick(spot[1])[0];
        if (item || state.mode === 'live') (a.closest('[data-vp-ad]') || a).hidden = !item;
        if (!item) return;
        var part = function (name, text) {
          var el = a.querySelector('.ad-' + name);
          el.textContent = text || '';
          el.hidden = !text;
        };
        a.removeAttribute('aria-label');
        part('label', 'Sponsored');
        part('eb', item.label);
        part('title', item.title);
        part('sub', item.blurb);
        part('cta', sponsorLink(a, item) ? 'Visit website' : null);
        var img = a.querySelector('img');
        var photo = api.imageUrl(item.image);
        img.hidden = !photo;
        if (photo) img.src = /^https:\/\/cdn\.sanity\.io\//.test(photo) ? photo.split('?')[0] + '?w=' + spot[2] + '&fit=max&fm=webp&q=80' : photo;
      });
    });
  }

  /* ------------------------- editorial content (Sanity) ------------------------ */
  // content.json is written from the Sanity Studio. Advertise packages and page copy are
  // our own text, so with nothing published the page keeps its built-in version in every mode.

  function appendText(node, text, small) {
    if (!small) { node.textContent = text; return; }
    node.textContent = text + ' ';
    var note = document.createElement('small');
    note.textContent = small;
    node.appendChild(note);
  }

  /** Partner with us package benefits. "Heading: description" becomes a dark heading over the description (like the
   *  placement lines); other lines show as written. Returns the lead-in ("Everything in Gold Partner, plus:"): the first
   *  lines that end in ":", one per line, which the card shows above its benefits ('' when none). */
  function fillBenefits(ul, lines) {
    var leads = [];
    while (leads.length < lines.length && /:\s*$/.test(lines[leads.length])) leads.push(lines[leads.length]);
    var lead = leads.join('\n');
    if (!ul) return lead;
    ul.textContent = '';
    lines.slice(leads.length).forEach(function (line) {
      var li = document.createElement('li');
      var cut = line.indexOf(': ');
      if (cut > 0) {
        var text = document.createElement('span');
        var heading = document.createElement('strong');
        heading.textContent = line.slice(0, cut);
        var detail = document.createElement('span');
        detail.className = 'detail';
        var rest = line.slice(cut + 2);
        detail.textContent = rest.charAt(0).toUpperCase() + rest.slice(1);
        text.appendChild(heading);
        text.appendChild(detail);
        li.appendChild(text);
      } else {
        li.textContent = line;
      }
      ul.appendChild(li);
    });
    return lead;
  }

  /** Home "Top Tweets": avatar initials, account name, @handle, our one-line summary, link to the post. */
  function renderTiers(tiers) {
    if (!tiers.length) return;
    slots('advertise-tiers').forEach(function (box) {
      fillList(box, ':scope > .tier', tiers, function (card, tier) {
        var exclusive = tier.id === 'exclusive';
        card.classList.toggle('featured', tier.featured);
        card.classList.toggle('exclusive', exclusive);
        if (exclusive) card.id = 'elite-partner';
        var badge = card.querySelector('.badge');
        if (badge) {
          badge.textContent = tier.badge || '';
          badge.hidden = !tier.badge;
        }
        var title = card.querySelector('h2');
        if (title) title.textContent = tier.name;
        var price = card.querySelector('.price');
        if (price) {
          appendText(price, tier.price, tier.priceNote);
          price.hidden = !tier.showPrice;
        }
        var duration = card.querySelector('.duration');
        if (duration) {
          duration.textContent = tier.duration || '';
          duration.hidden = !tier.duration;
        }
        // Home page placements switched on for this package: label, then what the partner gets.
        var placements = card.querySelector('ul.placements');
        if (placements) {
          placements.textContent = '';
          tier.placements.forEach(function (p) {
            var li = document.createElement('li');
            li.setAttribute('data-placement', p.type);
            var text = document.createElement('span');
            var label = document.createElement('strong');
            label.textContent = api.tr(p.label);
            var detail = document.createElement('span');
            detail.className = 'detail';
            detail.textContent = p.detail;
            text.appendChild(label);
            text.appendChild(detail);
            li.appendChild(text);
            placements.appendChild(li);
          });
          placements.hidden = !tier.placements.length;
        }
        var features = card.querySelector('ul.features') || card.querySelector('ul');
        var lead = fillBenefits(features, tier.features);
        var leadLine = card.querySelector('.tier-lead');
        if (leadLine) {
          leadLine.textContent = lead;
          leadLine.hidden = !lead;
        }
        if (features) features.hidden = !tier.features.length;
        var cta = card.querySelector('[data-fundsae-tier]');
        if (cta) {
          var label = tier.ctaLabel || api.tr(exclusive ? 'Enquire' : 'Get started');
          cta.setAttribute('data-fundsae-tier', tier.id);
          cta.textContent = label;
          cta.setAttribute('aria-label', label + ': ' + tier.name);
          // A package link goes there; otherwise the button opens Contact us (js/fundsae-forms.js fills the subject).
          if (!tier.ctaUrl || !api.setLink(cta, tier.ctaUrl, { httpsOnly: true })) {
            cta.setAttribute('href', '#contact');
            cta.removeAttribute('target');
            cta.removeAttribute('rel');
          }
        }
      });
    });
  }

  var updatedFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  /** One rich-text block's spans: bold, italic and links, built with createElement and textContent only. */
  function spansInto(node, spans) {
    spans.forEach(function (span) {
      var out = document.createTextNode(span.text);
      if (span.italic) { var em = document.createElement('em'); em.appendChild(out); out = em; }
      if (span.bold) { var strong = document.createElement('strong'); strong.appendChild(out); out = strong; }
      if (span.href) {
        var a = document.createElement('a');
        if (api.setCopyLink(a, span.href)) { a.appendChild(out); out = a; }
      }
      node.appendChild(out);
    });
    return node;
  }

  /** Blocks -> <section>s, one per h2, with list items grouped into <ul>/<ol>. */
  function pageSections(blocks) {
    var sections = [];
    var section = null;
    var list = null;
    blocks.forEach(function (block) {
      if (block.type === 'h2' || !section) {
        section = document.createElement('section');
        sections.push(section);
        list = null;
      }
      if (block.type === 'li') {
        var tag = block.list === 'number' ? 'OL' : 'UL';
        if (!list || list.tagName !== tag) {
          list = document.createElement(tag);
          section.appendChild(list);
        }
        list.appendChild(spansInto(document.createElement('li'), block.spans));
        return;
      }
      list = null;
      section.appendChild(spansInto(document.createElement(block.type === 'p' ? 'p' : block.type), block.spans));
    });
    return sections;
  }

  /** About, Privacy, Terms: title, lead, "Last updated" and the body sections (sections marked data-fundsae-keep stay). */
  function renderPage(pages) {
    slots('page-body').forEach(function (main) {
      var page = pages[main.getAttribute('data-fundsae-page')];
      if (!page || !api.valid.page(page)) return;
      var title = main.querySelector('.intro h1');
      if (title) title.textContent = page.title;
      var lead = main.querySelector('.intro .lead');
      if (lead) {
        if (page.intro) lead.textContent = page.intro;
        else lead.remove();
      }
      var updated = main.querySelector('.intro .updated');
      if (updated) {
        if (page.updatedAt) updated.textContent = api.tr('Last updated') + ' ' + updatedFmt.format(new Date(page.updatedAt + 'T00:00:00Z'));
        else updated.remove();
      }
      var old = children(main, ':scope > section:not([data-fundsae-keep])');
      var anchor = old[0] || main.querySelector(':scope > .related');
      pageSections(page.blocks).forEach(function (section) {
        section.setAttribute('data-fundsae-row', '');
        main.insertBefore(section, anchor);
      });
      old.forEach(function (section) { section.remove(); });
    });
  }

  /** Home page hero banner (content.json "hero", the Studio's "Home page hero banner"). With none published the
   *  page keeps its built-in banner. The gold word is a span; everything goes in with textContent. */
  // The pages the hero's button may open (HERO_BUTTON_TARGETS in backend/src/contracts/models.js).
  var HERO_PAGES = ['News.dc.html', 'Videos.dc.html', 'Events.dc.html', 'Jobs.dc.html', 'PartnerWithUs.dc.html', 'GrantsFunding.dc.html'];
  // Built-in pictures, beside the page's own (img/ or ../img/). Photo keeps the page's 1440 × 320 and 750 × 500 pair.
  var HERO_ART = { photo: 'hero-1440x320.webp', minimal: 'hero-skyline-warm.svg', classic: 'hero-skyline.svg' };
  /** A Sanity picture cut to the banner sizes, or null for any other address. */
  function heroSizes(src) {
    if (!/^https:\/\/cdn\.sanity\.io\//.test(src)) return null;
    var base = src.split('?')[0];
    return { wide: base + '?w=1440&h=320&fit=crop&fm=webp&q=80', phone: base + '?w=750&h=500&fit=crop&fm=webp&q=80' };
  }
  var HERO_ART_ALT = {
    photo: 'The Burj Khalifa and Downtown Dubai towers above Sheikh Zayed Road',
    minimal: 'A financial district skyline at sunrise, with glass and sandstone towers',
    classic: 'A stylised UAE skyline with a rising line of capital'
  };

  /** A hero button: shown with its text and site page, or hidden (no text, an unknown page, or the Classic style). */
  function heroButton(btn, label, href, show) {
    if (!btn) return false;
    var text = btn.querySelector('span');
    var page = typeof href === 'string' && HERO_PAGES.indexOf(href) !== -1 ? href : null;
    if (show && page && text && typeof label === 'string' && label) {
      text.textContent = label;
      btn.setAttribute('href', page);
      btn.hidden = false;
      return true;
    }
    btn.hidden = true;
    return false;
  }

  /** The home page banner (data-hm-hero) has its own photo and layout: a banner style changes only the other pages, and
      its button stays unless Sanity names another. */
  function renderHomeHero(box, hero) {
    var btn = box.querySelector('.fx-hero-btn');
    if (!heroButton(btn, hero.buttonLabel, hero.buttonHref, true)) btn.hidden = false;
    var img = box.querySelector('.fx-hero-art img');
    var src = api.httpUrl(hero.image, true);
    if (!img || !src) return;
    var base = /^https:\/\/cdn\.sanity\.io\//.test(src) ? src.split('?')[0] : null;
    var phone = box.querySelector('.fx-hero-art source');
    if (phone && base) phone.setAttribute('srcset', base + '?w=1035&h=880&fit=crop&fm=webp&q=80');
    else if (phone) phone.remove();
    img.src = base ? base + '?w=1400&h=880&fit=crop&fm=webp&q=80' : src;
    img.alt = typeof hero.imageAlt === 'string' ? hero.imageAlt : '';
  }

  function renderHero(hero) {
    if (!hero || typeof hero !== 'object' || typeof hero.title !== 'string' || !hero.title) return;
    var style = hero.style === 'classic' || hero.style === 'minimal' ? hero.style : 'photo';
    slots('home-hero').forEach(function (box) {
      // Banner style (Sanity "Banner style"): Photo is the built-in look; Minimal is light; Classic is the teal banner.
      var home = box.hasAttribute('data-hm-hero');
      if (home) renderHomeHero(box, hero);
      box.classList.toggle('fx-hero--photo', style === 'photo');
      box.classList.toggle('fx-hero--minimal', style === 'minimal');
      var buttons = style !== 'classic';
      var one = !home && heroButton(box.querySelector('.fx-hero-btn'), hero.buttonLabel, hero.buttonHref, buttons);
      var two = heroButton(box.querySelector('.fx-hero-btn2'), hero.button2Label, hero.button2Href, buttons);
      var acts = box.querySelector('.fx-hero-acts');
      if (acts) acts.hidden = !one && !two;
      var eyebrow = box.querySelector('.fx-hero-eyebrow');
      if (eyebrow && typeof hero.eyebrow === 'string' && hero.eyebrow) eyebrow.textContent = hero.eyebrow;
      var title = box.querySelector('.fx-hero-title'); // h1 on the home page, h2 on the other pages
      if (title) {
        title.textContent = '';
        var at = typeof hero.highlight === 'string' && hero.highlight ? hero.title.indexOf(hero.highlight) : -1;
        if (at === -1) {
          title.textContent = hero.title;
        } else {
          var gold = document.createElement('span');
          gold.textContent = hero.highlight;
          title.appendChild(document.createTextNode(hero.title.slice(0, at)));
          title.appendChild(gold);
          title.appendChild(document.createTextNode(hero.title.slice(at + hero.highlight.length)));
        }
      }
      var sub = box.querySelector('.fx-hero-sub');
      if (sub) {
        if (typeof hero.subtitle === 'string' && hero.subtitle) sub.textContent = hero.subtitle;
        else sub.remove();
      }
      if (home) return;
      var img = box.querySelector('.fx-hero-art img');
      var src = api.httpUrl(hero.image, true);
      var phone = img && img.parentNode && img.parentNode.tagName === 'PICTURE' ? img.parentNode.querySelector('source') : null;
      if (img && !img.hasAttribute('data-built-in')) img.setAttribute('data-built-in', img.getAttribute('src') || '');
      if (img && src) {
        // A Sanity picture comes cut to 1440 × 320 and, on phones, 750 × 500; any other picture is used as it is.
        var sized = heroSizes(src);
        if (phone && sized) phone.setAttribute('srcset', sized.phone);
        else if (phone) phone.remove();
        img.src = sized ? sized.wide : src;
        img.alt = typeof hero.imageAlt === 'string' ? hero.imageAlt : '';
      } else if (img) {
        // No photo uploaded: the built-in picture that suits the style, from the page's own img folder.
        var builtIn = img.getAttribute('data-built-in');
        if (phone && style !== 'photo') phone.remove();
        img.setAttribute('src', builtIn.slice(0, builtIn.lastIndexOf('/') + 1) + HERO_ART[style]);
        img.alt = HERO_ART_ALT[style];
      }
    });
  }

  /* --------------------------- Partner with us copy --------------------------- */
  // PartnerWithUs.dc.html (content.json partnerPage, edited in Sanity): the headline (its highlight in the accent
  // colour), "Our readers", the "Be seen." benefits, the contact details and the contact form's Subject menu.
  // null keeps the built-in copy. textContent only.

  function fillLines(list, lines) {
    list.textContent = '';
    lines.forEach(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      list.appendChild(li);
    });
  }

  function renderPartnerPage(page) {
    if (!page) return;
    if (!api.valid.partnerPage(page)) { api.warn('The Partner with us copy did not match the API contract; keeping the built-in copy'); return; }
    slots('partner-pitch').forEach(function (h1) {
      h1.textContent = '';
      var at = page.highlight ? page.headline.indexOf(page.highlight) : -1;
      if (at === -1) { h1.textContent = page.headline; return; }
      var em = document.createElement('em');
      em.textContent = page.highlight;
      h1.appendChild(document.createTextNode(page.headline.slice(0, at)));
      h1.appendChild(em);
      h1.appendChild(document.createTextNode(page.headline.slice(at + page.highlight.length)));
    });
    slots('partner-readers').forEach(function (ul) { fillLines(ul, page.readers); });
    slots('partner-benefits').forEach(function (ul) { fillLines(ul, page.benefits); });
    slots('partner-contacts').forEach(function (dl) {
      dl.textContent = '';
      var row = function (term, main, extra) {
        var div = document.createElement('div');
        var dt = document.createElement('dt');
        dt.textContent = term;
        var dd = document.createElement('dd');
        dd.textContent = main;
        if (extra) {
          var span = document.createElement('span');
          span.textContent = extra;
          dd.appendChild(span);
        }
        div.appendChild(dt);
        div.appendChild(dd);
        dl.appendChild(div);
      };
      row('Enquiries', page.enquiriesEmail);
      row('Office', page.officeName, page.officeAddress);
    });
    slots('partner-subjects').forEach(function (select) {
      var chosen = select.value;
      children(select, 'option:not([disabled])').forEach(function (o) { o.remove(); });
      page.subjects.forEach(function (subject) {
        var option = document.createElement('option');
        option.value = subject;
        option.textContent = subject;
        select.appendChild(option);
      });
      if (chosen && page.subjects.indexOf(chosen) !== -1) select.value = chosen;
    });
  }

  function renderContent(doc) {
    renderHero(doc.hero);
    renderHomeLayout(doc.homePage);
    renderPageBanner(doc.banners);
    renderGrants(doc.grants);
    renderSettings(doc.settings);
    renderWhosHiring(doc.whosHiring);
    renderFundTracker(doc.fundTracker);
    renderPartnerPage(doc.partnerPage);
    var s = doc.slots || {};
    renderTiers(api.items(s.advertiseTiers, api.valid.advertiseTier, 'Advertise packages'));
    renderPage(doc.pages && typeof doc.pages === 'object' ? doc.pages : {});
  }

  /* -------------------------------- News columns -------------------------------- */
  // News.dc.html (All News): parallel columns (slot "news-column"). Each lists the stories of the page sections named
  // in data-fundsae-sections (one column may carry two), newest first: a lead story with picture, summary and source,
  // then headlines. Built with textContent only. TOPIC_STORIES show (three on phones); the column's own button
  // (data-fundsae-column-more) adds TOPIC_STORIES and hides once nothing is left. The built-in headlines
  // (data-ren-demo) are demo content: in demo mode they follow the real stories, in live mode they go.

  var TOPIC_STORIES = 5;
  var TOPIC_STORIES_PHONE = 3;
  var SECTION_ID = /^[a-z0-9-]{2,60}$/;
  var STORY_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var COLUMN_DATE = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }) : null;

  function columnSections(box) {
    return String(box.getAttribute('data-fundsae-sections') || '').split(',').map(function (s) { return s.trim(); })
      .filter(function (s) { return SECTION_ID.test(s); });
  }

  /** The column's built-in demo headlines as plain entries (headline, summary, source line, tag). */
  function columnDemoEntries(box) {
    return children(box, '[data-ren-demo]').map(function (art) {
      var text = function (sel) { var n = art.querySelector(sel); return n ? n.textContent.trim() : ''; };
      return { headline: text('h4'), summary: text('.ren-sum'), meta: text('.ren-meta'), tag: text('.ren-tag'), href: '#', external: false, image: null };
    });
  }

  function columnEntry(story) {
    var date = COLUMN_DATE && !isNaN(Date.parse(story.publishedAt)) ? COLUMN_DATE.format(new Date(story.publishedAt)) : '';
    var asset = Array.isArray(story.assetClasses) && story.assetClasses[0] && story.assetClasses[0].label;
    var page = STORY_SLUG.test(story.slug || '') ? 'news/' + story.slug + '.html' : null;
    return {
      headline: story.headline,
      summary: story.summary || '',
      meta: story.source + (date ? ' \u00b7 ' + date : ''),
      tag: asset || story.topicLabel || '',
      href: page || story.url,
      external: !page,
      image: api.imageUrl(story.imageUrl)
    };
  }

  function columnLink(a, entry) {
    a.textContent = entry.headline;
    if (entry.external) api.setLink(a, entry.href);
    else a.href = entry.href;
  }

  function columnArticle(entry, lead) {
    var art = document.createElement('article');
    art.className = lead ? 'ren-lead' : 'ren-item';
    if (lead) {
      var visual = document.createElement('a');
      visual.className = 'ren-visual';
      visual.tabIndex = -1;
      visual.setAttribute('aria-hidden', 'true');
      if (entry.external) api.setLink(visual, entry.href); else visual.href = entry.href;
      if (entry.image) {
        var img = document.createElement('img');
        img.src = entry.image;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () { img.remove(); }); // the column's own photo shows instead
        visual.appendChild(img);
      }
      if (entry.tag) {
        var tag = document.createElement('span');
        tag.className = 'ren-tag';
        tag.textContent = entry.tag;
        visual.appendChild(tag);
      }
      art.appendChild(visual);
    }
    var title = document.createElement('h4');
    var a = document.createElement('a');
    columnLink(a, entry);
    title.appendChild(a);
    art.appendChild(title);
    if (lead && entry.summary) {
      var sum = document.createElement('p');
      sum.className = 'ren-sum';
      sum.textContent = entry.summary;
      art.appendChild(sum);
    }
    var meta = document.createElement('p');
    meta.className = 'ren-meta';
    meta.textContent = entry.meta;
    art.appendChild(meta);
    return art;
  }

  /** Shows the first entries of one column (lead story first). */
  function drawNewsColumn(column) {
    var list = column.box.querySelector('.ren-stories');
    if (!list) return;
    list.textContent = '';
    if (!column.entries.length) {
      var empty = document.createElement('p');
      empty.className = 'ren-empty';
      empty.textContent = 'No stories yet. Check back soon.';
      list.appendChild(empty);
      return;
    }
    column.entries.slice(0, column.shown).forEach(function (entry, i) { list.appendChild(columnArticle(entry, i === 0)); });
    if (column.more) column.more.hidden = column.entries.length <= column.shown;
  }

  /** A column's own "More ... news" button: adds TOPIC_STORIES and moves the focus to the first story it added. */
  function bindColumnMore(column) {
    if (!column.more) return;
    column.more.addEventListener('click', function () {
      var first = column.shown;
      column.shown += TOPIC_STORIES;
      drawNewsColumn(column);
      var added = column.box.querySelectorAll('.ren-stories h4 a')[first];
      if (added) added.focus();
    });
  }

  /** A link to one topic (News.dc.html#family-offices) opens before the stories load: once every column is drawn, go
   *  to the topic again, unless the reader has started to scroll or type. */
  function keepNewsTarget(columns) {
    var target = /^#[a-z][a-z-]+$/.test(window.location.hash) && document.getElementById(window.location.hash.slice(1));
    if (!target || !document.querySelector('.an-jump')) return;
    var moved = false;
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (type) {
      window.addEventListener(type, function () { moved = true; }, { once: true, passive: true });
    });
    Promise.all(columns).then(function () { if (!moved) target.scrollIntoView(); });
  }

  function renderNewsColumn(box, docs) {
    var seen = {};
    var stories = [];
    docs.forEach(function (doc) {
      api.items(doc && doc.items, api.valid.story, 'stories').forEach(function (story) {
        if (seen[story.id]) return;
        seen[story.id] = true;
        stories.push(story);
      });
    });
    stories.sort(function (a, b) { return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0); });
    var entries = stories.map(columnEntry);
    if (!state.newsLive) {
      var demo = columnDemoEntries(box);
      entries = entries.concat(demo).slice(0, Math.max(entries.length, demo.length));
    }
    var phone = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    var column = { box: box, entries: entries, more: box.querySelector('[data-fundsae-column-more]'), shown: phone ? TOPIC_STORIES_PHONE : TOPIC_STORIES };
    bindColumnMore(column);
    drawNewsColumn(column);
  }

  /* ----------------------------- Grants & Funding ----------------------------- */
  // content.json grants (edited in Sanity): the type tiles on the Grants & Funding page and the home page, and the
  // programme cards. Built with textContent; links are https only. Without grants the built-in content stays.

  var GRANT_KINDS = { grant: 'Grant', loan: 'Loan', equity: 'Equity', trade: 'Trade finance', support: 'Support' };
  var GRANT_PLACES = { uae: 'UAE-wide', 'abu-dhabi': 'Abu Dhabi', dubai: 'Dubai', sharjah: 'Sharjah', ajman: 'Ajman', 'umm-al-quwain': 'Umm Al Quwain', 'ras-al-khaimah': 'Ras Al Khaimah', fujairah: 'Fujairah', northern: 'Northern Emirates' };
  var GRANT_CATEGORIES = { 'government-grant': 'Government grants', 'startup-support': 'Startup support', 'sme-finance': 'SME financing', innovation: 'Innovation programmes', investment: 'Investment' };
  var GRANT_CATEGORY_BY_KIND = { grant: 'government-grant', loan: 'sme-finance', trade: 'sme-finance', equity: 'investment', support: 'startup-support' };
  var GRANT_PROVIDERS = { government: 'Government', 'semi-government': 'Semi-government', 'free-zone': 'Free zone', 'development-bank': 'Development bank', bank: 'Bank', investor: 'Investor', university: 'University or research' };
  var GRANT_STAGES = { idea: 'Idea', startup: 'Startup', sme: 'SME', 'scale-up': 'Scale-up' };
  var has = function (map, key) { return Object.prototype.hasOwnProperty.call(map, key); };
  var GRANT_TYPE_ID = /^[a-z0-9][a-z0-9-]{0,30}$/;

  function programmeCount(n) { return n + (n === 1 ? ' programme' : ' programmes'); }

  function validFundingType(t) {
    return !!t && GRANT_TYPE_ID.test(t.id) && typeof t.title === 'string' && t.title && typeof t.description === 'string' && typeof t.count === 'number';
  }

  function validProgramme(p) {
    return !!p && typeof p.id === 'string' && typeof p.provider === 'string' && p.provider && Object.prototype.hasOwnProperty.call(GRANT_KINDS, p.kind) &&
      Object.prototype.hasOwnProperty.call(GRANT_PLACES, p.place) && Array.isArray(p.types) && p.types.every(function (t) { return GRANT_TYPE_ID.test(t); }) &&
      typeof p.description === 'string' && (p.url === null || typeof p.url === 'string') &&
      (p.category === undefined || has(GRANT_CATEGORIES, p.category)) && (p.providerType == null || has(GRANT_PROVIDERS, p.providerType)) &&
      (p.stages === undefined || (Array.isArray(p.stages) && p.stages.every(function (s) { return has(GRANT_STAGES, s); })));
  }

  /** The directory group: the editor's choice, else from what it offers. */
  function programmeCategory(p) { return has(GRANT_CATEGORIES, p.category) ? p.category : GRANT_CATEGORY_BY_KIND[p.kind]; }

  /** Updates a set of type tiles (by id): words, count, order; tiles without a published type are hidden. */
  function fillTypeTiles(grid, tiles, idOf, types, parts) {
    var byId = {};
    types.forEach(function (t) { byId[t.id] = t; });
    tiles.forEach(function (tile) {
      var t = byId[idOf(tile)];
      tile.hidden = !t;
      if (!t) return;
      var title = tile.querySelector(parts.title);
      var desc = tile.querySelector(parts.description);
      var count = tile.querySelector(parts.count);
      if (title) title.textContent = t.title;
      if (desc) desc.textContent = t.description;
      if (count) count.textContent = programmeCount(t.count);
    });
    types.forEach(function (t) {
      var tile = tiles.filter(function (x) { return idOf(x) === t.id; })[0];
      if (tile) grid.appendChild(tile);
    });
  }

  function programmeCard(p, titles) {
    var art = document.createElement('article');
    art.className = 'gf-card' + (p.featured ? ' gf-featured' : '');
    art.setAttribute('data-type', p.kind);
    art.setAttribute('data-emirate', p.place);
    art.setAttribute('data-cats', p.types.join(' '));
    var kicker = document.createElement('p');
    kicker.className = 'gf-kicker';
    kicker.textContent = GRANT_KINDS[p.kind] + ' \u00b7 ' + GRANT_PLACES[p.place];
    if (p.featured) {
      kicker.appendChild(document.createTextNode(' \u00b7 '));
      var pick = document.createElement('span');
      pick.className = 'gf-pick';
      pick.textContent = 'Featured';
      kicker.appendChild(pick);
    }
    var h3 = document.createElement('h3');
    h3.textContent = p.provider;
    var brief = document.createElement('p');
    brief.className = 'gf-brief';
    brief.textContent = p.description;
    var cats = document.createElement('p');
    cats.className = 'gf-cats';
    cats.textContent = p.types.map(function (t) { return titles[t]; }).filter(Boolean).join(' \u00b7 ');
    var link = document.createElement('a');
    link.className = 'gf-link';
    link.textContent = 'View details ';
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '\u2192';
    link.appendChild(arrow);
    if (api.setLink(link, p.url, { httpsOnly: true })) link.setAttribute('aria-label', 'View details: ' + p.provider + ' (opens the provider\'s site)');
    else { link.href = '#'; link.setAttribute('aria-label', 'View details: ' + p.provider + ' (coming soon)'); }
    [kicker, h3, brief, cats, link].forEach(function (el) { art.appendChild(el); });
    return art;
  }

  /* Sponsor spots of the Find Funding page (sponsors.json: grantsSponsor, fundingTopicSponsors, fundingListings,
     fundingAdvisers, fundsUpdateSponsor). A published sponsor replaces the examples of its own spot; live mode hides a
     spot without one. Nothing here touches the programmes, their order or their count. */
  var LISTING_AFTER = [5, 12]; // sponsored listings follow the 5th and the 12th programme (or the last one)

  function placeListings(list, listings) {
    listings.forEach(function (card) { card.remove(); });
    var programmes = children(list, '.gf-card');
    listings.forEach(function (card, i) { list.insertBefore(card, programmes[LISTING_AFTER[i]] || null); });
  }

  function newEl(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  /** Fills one sponsor link: logo, name, line, and its call to action (hidden without a link). */
  function fillSponsor(a, item, action) {
    a.removeAttribute('title');
    var logo = a.querySelector('.gf-sp-logo');
    logo.style.background = ''; // not the example's colour
    logoBox(logo, item, true);
    a.querySelector('strong').textContent = item.title;
    var brief = a.querySelector('.gf-sp-brief');
    if (brief) { brief.textContent = item.blurb || ''; brief.hidden = !item.blurb; }
    var linked = sponsorLink(a, item);
    var go = a.querySelector('.gf-sp-go');
    if (go) { go.textContent = action; go.hidden = !linked; }
  }

  function listingCard(item) {
    var art = newEl('article', 'gf-card gf-sponsored');
    art.setAttribute('data-gf-sponsored', '');
    art.setAttribute('data-cats', item.topic || '');
    var kicker = newEl('p', 'gf-kicker');
    kicker.appendChild(newEl('span', '', item.label));
    kicker.appendChild(newEl('span', 'gf-sp-tag', 'Sponsored'));
    var name = newEl('div', 'gf-sp-name');
    var logo = newEl('span', 'gf-sp-logo');
    logoBox(logo, item, true);
    name.appendChild(logo);
    name.appendChild(newEl('h3', '', item.title));
    [kicker, name, newEl('p', 'gf-brief', item.blurb)].forEach(function (el) { art.appendChild(el); });
    var link = newEl('a', 'gf-link');
    link.appendChild(newEl('span', '', 'Visit website'));
    var arrow = newEl('span', '', ' \u2197');
    arrow.setAttribute('aria-hidden', 'true');
    link.appendChild(arrow);
    if (sponsorLink(link, item)) art.appendChild(link);
    return art;
  }

  function renderFundingSponsors(pick) {
    var live = state.mode === 'live';
    [[slots('grants-sponsor'), 'grantsSponsor'], [slots('funds-update-sponsor'), 'fundsUpdateSponsor']].forEach(function (spot) {
      spot[0].forEach(function (a) {
        var item = pick(spot[1])[0];
        if (item) fillSponsor(a, item, 'Visit website \u2197');
        if (item || live) a.hidden = !item;
      });
    });
    slots('funding-advisers').forEach(function (section) {
      var firms = pick('fundingAdvisers');
      if (!firms.length) { if (live) section.hidden = true; return; }
      fillList(section.querySelector('.gf-help-list'), ':scope > a', firms, function (a, item) { fillSponsor(a, item, 'Contact'); });
      section.hidden = false;
    });
    // Home page: one sponsored listing among the programme cards, and "Sponsored by" on the type tiles.
    if (hasSlot('grants-directory')) { homeGrants.listing = pick('fundingListings')[0] || null; drawHomeGrants(); }
    slots('funding-types').forEach(function (list) {
      list.querySelectorAll('.hm-types-by').forEach(function (el) { el.remove(); });
      pick('fundingTopicSponsors').forEach(function (item) {
        var tile = children(list, '[data-hm-type]').filter(function (li) { return li.getAttribute('data-hm-type') === item.topic; })[0];
        if (!tile) return;
        var by = newEl('span', 'hm-types-by');
        by.appendChild(newEl('span', '', 'Sponsored by'));
        by.appendChild(document.createTextNode(' ' + item.title));
        tile.querySelector('a').appendChild(by);
      });
    });
    slots('funding-topic-sponsors').forEach(function (box) {
      var sponsors = pick('fundingTopicSponsors').filter(function (item) { return item.topic; });
      if (!sponsors.length && !live) return;
      box.textContent = '';
      document.querySelectorAll('[data-gf-tile-sponsor]').forEach(function (el) { el.remove(); });
      sponsors.forEach(function (item) {
        var line = newEl('p', 'gf-topic-sponsor');
        line.setAttribute('data-gf-topic', item.topic);
        line.hidden = true;
        line.appendChild(newEl('span', '', 'Sponsored by'));
        line.appendChild(document.createTextNode(' '));
        var a = newEl('a', '', item.title);
        sponsorLink(a, item);
        line.appendChild(a);
        box.appendChild(line);
        var words = document.querySelector('[data-gf-cat="' + item.topic + '"] .gf-type-text');
        if (!words) return;
        var tag = newEl('span', 'gf-tile-sponsor');
        tag.setAttribute('data-gf-tile-sponsor', '');
        tag.appendChild(newEl('span', '', 'Sponsored by'));
        tag.appendChild(document.createTextNode(' '));
        tag.appendChild(newEl('span', '', item.title));
        words.appendChild(tag);
      });
    });
    slots('grants-programmes').forEach(function (list) {
      var listings = pick('fundingListings');
      if (!listings.length && !live) return;
      children(list, '[data-gf-sponsored]').forEach(function (card) { card.remove(); });
      placeListings(list, listings.map(listingCard));
    });
    if (hasSlot('grants-programmes') && typeof window.__gfRefresh === 'function') window.__gfRefresh();
  }

  function renderGrants(grants) {
    if (!grants || typeof grants !== 'object') return;
    var types = api.items(grants.types, validFundingType, 'funding types');
    var programmes = api.items(grants.programmes, validProgramme, 'funding programmes');
    if (!types.length && !programmes.length && state.mode !== 'live') return;
    var titles = {};
    types.forEach(function (t) { titles[t.id] = t.title; });
    slots('grants-types').forEach(function (grid) {
      fillTypeTiles(grid, children(grid, '[data-gf-cat]'), function (tile) { return tile.getAttribute('data-gf-cat'); }, types,
        { title: 'strong', description: '.gf-type-text > span', count: 'small' });
    });
    renderHomeProgrammes(programmes);
    renderHomeTypes(types);
    renderFundingDirectory(programmes);
    slots('grants-programmes').forEach(function (list) {
      var listings = children(list, '[data-gf-sponsored]');
      list.textContent = '';
      programmes.forEach(function (p) { list.appendChild(programmeCard(p, titles)); });
      placeListings(list, listings);
    });
    if (typeof window.__gfRefresh === 'function') window.__gfRefresh();
  }

  /* UAE Grants & Business Funding Directory (FundingDirectory.dc.html, slot "funding-directory"): one card per
     programme, featured first, with the data-* attributes js/fundsae-directory.js filters and sorts on. Without
     programmes the built-in cards stay (demo); live mode shows the empty note instead. */
  var DIRECTORY_DATE = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : null;

  function directoryDate(iso) {
    var t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
    return isNaN(t) || !DIRECTORY_DATE ? '' : DIRECTORY_DATE.format(new Date(t));
  }

  function directoryCard(p) {
    var art = document.createElement('article');
    var cat = programmeCategory(p);
    art.className = 'fd-card' + (p.featured ? ' fd-card--feat' : '');
    art.id = 'p-' + p.id;
    var data = { category: cat, place: p.place, by: has(GRANT_PROVIDERS, p.providerType) ? p.providerType : '',
      stages: (p.stages || []).join(' '), nationals: String(p.nationalsOnly === true), rolling: String(p.rolling === true),
      deadline: /^\d{4}-\d{2}-\d{2}$/.test(p.deadline || '') ? p.deadline : '', checked: /^\d{4}-\d{2}-\d{2}$/.test(p.lastChecked || '') ? p.lastChecked : '',
      featured: String(p.featured === true) };
    Object.keys(data).forEach(function (k) { art.setAttribute('data-' + k, data[k]); });
    var add = function (tag, cls, text) {
      var el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      art.appendChild(el);
      return el;
    };
    var k = add('p', 'fd-k');
    var c = document.createElement('span');
    c.className = 'fd-cat';
    c.textContent = GRANT_CATEGORIES[cat];
    k.appendChild(c);
    k.appendChild(document.createTextNode(' \u00b7 ' + GRANT_PLACES[p.place]));
    if (p.featured) {
      k.appendChild(document.createTextNode(' \u00b7 '));
      var pick = document.createElement('span');
      pick.className = 'fd-pick';
      pick.textContent = 'Featured';
      k.appendChild(pick);
    }
    add('h3', '', p.provider);
    var org = [typeof p.organisation === 'string' ? p.organisation : '', GRANT_PROVIDERS[p.providerType] || ''].filter(Boolean).join(' \u00b7 ');
    if (org) add('p', 'fd-org', org);
    add('p', 'fd-brief', p.description);
    var facts = [['Amount', typeof p.amount === 'string' ? p.amount : ''], ['Who can apply', typeof p.eligibility === 'string' ? p.eligibility : ''],
      ['Deadline', p.rolling === true ? 'Open all year' : directoryDate(p.deadline)]].filter(function (f) { return f[1]; });
    if (facts.length) {
      var dl = add('dl', 'fd-facts');
      facts.forEach(function (f) {
        var div = document.createElement('div');
        var dt = document.createElement('dt');
        dt.textContent = f[0];
        var dd = document.createElement('dd');
        dd.textContent = f[1];
        div.appendChild(dt);
        div.appendChild(dd);
        dl.appendChild(div);
      });
    }
    var tagText = (p.nationalsOnly === true ? ['UAE nationals only'] : []).concat((p.stages || []).map(function (s) { return GRANT_STAGES[s]; }));
    if (tagText.length) {
      var tags = add('p', 'fd-tags');
      tagText.forEach(function (t, i) {
        var span = document.createElement('span');
        if (i === 0 && p.nationalsOnly === true) span.className = 'fd-badge';
        span.textContent = t;
        tags.appendChild(span);
      });
    }
    var foot = add('p', 'fd-foot');
    var checked = document.createElement('span');
    checked.className = 'fd-checked';
    var when = directoryDate(p.lastChecked);
    checked.textContent = when ? '\u2713 Checked ' + when : '';
    foot.appendChild(checked);
    var site = document.createElement('a');
    site.className = 'fd-site';
    if (api.setLink(site, p.url, { httpsOnly: true })) {
      site.textContent = 'Official site \u2197';
      site.setAttribute('aria-label', 'Official site: ' + p.provider + ' (opens the provider\'s site)');
      foot.appendChild(site);
    }
    return art;
  }

  function renderFundingDirectory(programmes) {
    slots('funding-directory').forEach(function (grid) {
      if (!programmes.length) {
        if (state.mode === 'live') grid.textContent = '';
      } else {
        var picked = programmes.filter(function (p) { return p.featured; }).concat(programmes.filter(function (p) { return !p.featured; }));
        var built = picked.map(directoryCard);
        grid.textContent = '';
        built.forEach(function (card) { grid.appendChild(card); });
      }
      if (typeof window.__fdRefresh === 'function') window.__fdRefresh();
    });
  }

  /* ------------------------------- Site settings ------------------------------- */
  // content.json settings (edited in Sanity): the story pinned as the home page's Editor's selection, and the footer tagline.

  var FOOTER_TAGLINE = 'Discover. Connect. Grow.';
  var siteSettings = { topUaeStoryId: null };

  function renderSettings(settings) {
    if (!settings || typeof settings !== 'object') return;
    if (typeof settings.topUaeStoryId === 'string' && /^[A-Za-z0-9_-]{4,80}$/.test(settings.topUaeStoryId)) {
      siteSettings.topUaeStoryId = settings.topUaeStoryId;
      if (homeNews.stories) renderHomeNews(homeNews.stories);
    }
    var tagline = typeof settings.footerTagline === 'string' ? settings.footerTagline.trim() : '';
    if (tagline) {
      // The footer line beside the logo on every page (the home page's footer comes from its design, so match the text).
      Array.prototype.slice.call(document.querySelectorAll('footer span, footer p, footer div')).forEach(function (el) {
        if (!el.children.length && el.textContent.trim() === FOOTER_TAGLINE) el.textContent = tagline;
      });
    }
  }

  /* ----------------------------- Home page layout ----------------------------- */
  // content.json homePage (Sanity: Home page > Sections: order, headings, hide): the heading of every section, the line under it, the text
  // of the link beside it, their order and which ones show. Texts go in with textContent; links keep their addresses. A
  // hidden section carries data-hm-off (home.css), because the other scripts set and clear "hidden" as they fill sections.
  // Without it, or if anything is missing, the page keeps its built-in layout.

  var HOME_INTRO = ':scope > .hm-in > .hm-lead';
  var HOME_COUNTS = [3, 6, 9, 12];
  var COUNTED = { grants: 'grants-directory', funds: 'fund-list', jobs: 'whos-hiring', events: 'home-events' };
  var HOME_LINK = ':scope > .hm-in > .hm-head > .hm-more';
  var homeLayout = null;

  /** How many items a list shows: its data-fundsae-limit, or the usual number. */
  function shownIn(box, usual) { return parseInt(box.getAttribute('data-fundsae-limit'), 10) || usual; }

  /** The editor's own Arabic in Arabic; otherwise the English, which i18n.js translates when it knows the wording. */
  function homeWords(en, ar) { return ar && api.lang() === 'ar' ? ar : en; }
  function homeLine(el, en, ar, arrow) {
    if (!el) return;
    el.hidden = !en;
    if (!en) return;
    var own = ar && api.lang() === 'ar';
    var words = homeWords(en, ar) + (arrow ? (own ? ' \u2190' : ' \u2192') : '');
    if (el.textContent !== words) el.textContent = api.tr(words);
  }

  function writeHomeLayout() {
    if (!homeLayout) return;
    homeLayout.forEach(function (s) {
      var box = document.getElementById(s.id);
      homeLine(box.querySelector('h2'), s.title, s.titleAr);
      homeLine(box.querySelector(HOME_INTRO), s.intro, s.introAr);
      homeLine(box.querySelector(HOME_LINK), s.linkText, s.linkTextAr, true);
    });
  }

  function renderHomeLayout(layout) {
    var main = document.querySelector('main.hm');
    if (!main || !document.getElementById('top-news') || !layout || typeof layout !== 'object' || !Array.isArray(layout.sections)) return;
    var built = children(main, ':scope > .hm-sec');
    var words = function (v) { return typeof v === 'string' && v.trim() ? v.trim() : null; };
    var sections = layout.sections.filter(function (s) { return s && words(s.title) && built.some(function (el) { return el.id === s.id; }); });
    var ids = sections.map(function (s) { return s.id; });
    // Every built-in section exactly once, or the layout is not for this page.
    if (ids.length !== built.length || ids.some(function (id, i) { return ids.indexOf(id) !== i; })) {
      api.warn('The home page layout does not match this page; keeping the built-in layout');
      return;
    }
    homeLayout = sections.map(function (s) {
      return { id: s.id, title: words(s.title), titleAr: words(s.titleAr), intro: words(s.intro), introAr: words(s.introAr), linkText: words(s.linkText), linkTextAr: words(s.linkTextAr) };
    });
    // Move only when the order differs, so an unchanged page never jumps.
    var moved = built.some(function (el, i) { return el.id !== ids[i]; });
    sections.forEach(function (s) {
      var el = document.getElementById(s.id);
      if (moved) main.appendChild(el);
      if (s.show === false) el.setAttribute('data-hm-off', ''); else el.removeAttribute('data-hm-off');
      // "How many to show": the list reads it when it is drawn (shownIn).
      var list = COUNTED[s.id] && el.querySelector('[data-fundsae-slot="' + COUNTED[s.id] + '"]');
      if (list && HOME_COUNTS.indexOf(s.count) >= 0) list.setAttribute('data-fundsae-limit', s.count);
    });
    writeHomeLayout();
    writeHomeEvents();
    // A link such as this.html#jobs still lands on its section, unless the reader has already scrolled away.
    var target = /^#[a-z][a-z-]+$/.test(window.location.hash) && document.getElementById(window.location.hash.slice(1));
    if (moved && target && Math.abs(target.getBoundingClientRect().top) > 4 && !homeReaderMoved) target.scrollIntoView();
  }

  /* Page banners of All News, Jobs and Watch & Learn (content.json banners.news, .jobs, .watch; Sanity: Website settings).
     The words and the photo can change; the button keeps what it does. Outside its dates, the built-in banner stays. */
  var pageBanner = null;

  function writePageBanner() {
    if (!pageBanner) return;
    var b = pageBanner.words;
    homeLine(pageBanner.box.querySelector('h1'), b.title, b.titleAr);
    homeLine(pageBanner.box.querySelector('.fx-hero-sub'), b.text, b.textAr);
    if (b.buttonLabel) {
      var button = pageBanner.box.querySelector('.fx-hero-btn');
      var words = homeWords(b.buttonLabel, b.buttonLabelAr);
      if (button.textContent !== words) button.textContent = api.tr(words);
    }
  }

  function renderPageBanner(banners) {
    slots('page-banner').forEach(function (box) {
      var b = banners && typeof banners === 'object' ? banners[box.getAttribute('data-fundsae-banner')] : null;
      var today = api.dubaiToday();
      if (!b || typeof b.title !== 'string' || !b.title || (b.startDate && b.startDate > today) || (b.endDate && b.endDate < today)) return;
      pageBanner = { box: box, words: b };
      writePageBanner();
      var img = box.querySelector('.fx-hero-art img');
      var src = api.imageUrl(b.image);
      if (!img || !src) return;
      var base = /^https:\/\/cdn\.sanity\.io\//.test(src) ? src.split('?')[0] : null;
      var phone = box.querySelector('.fx-hero-art source');
      if (phone && base) phone.setAttribute('srcset', base + '?w=900&h=556&fit=crop&fm=webp&q=80');
      else if (phone) phone.remove();
      img.src = base ? base + '?w=1200&h=531&fit=crop&fm=webp&q=80' : src;
      img.alt = typeof b.imageAlt === 'string' ? b.imageAlt : '';
    });
  }

  var homeReaderMoved = false;
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (type) {
    window.addEventListener(type, function () { homeReaderMoved = true; }, { once: true, passive: true });
  });

  /* ------------------------------- Gulf Economy ------------------------------- */
  // Home page, the "Gulf economy" strip: the IMF's projected real GDP growth and consumer prices for each country
  // (api/v1/economy.json). The figures and the IMF credit are built with textContent; the
  // source link is fixed to imf.org.

  var IMF_URL = 'https://www.imf.org/external/datamapper/datasets/WEO';

  /** A percent change: one decimal, a minus sign when negative, no plus sign. */
  function pct(n) {
    return (n < 0 ? '\u2212' : '') + Math.abs(n).toFixed(1) + '%';
  }

  function economyUnavailable() {
    slots('economy').forEach(function (box) {
      var rows = box.querySelector('[data-econ-rows]');
      if (!rows || rows.querySelector('[data-econ-country]')) return;
      rows.textContent = '';
      var li = document.createElement('li');
      li.className = 'fx-econ-note';
      li.textContent = 'Figures unavailable right now.';
      rows.appendChild(li);
    });
  }

  function economyFigure(label, value, negative) {
    var div = document.createElement('div');
    var dt = document.createElement('dt');
    dt.textContent = label;
    var dd = document.createElement('dd');
    dd.textContent = pct(value);
    if (negative) dd.className = 'fx-econ-neg';
    div.appendChild(dt);
    div.appendChild(dd);
    return div;
  }

  function renderEconomy(doc) {
    var list = api.items(doc && doc.items, api.valid.economyItem, 'economy figures');
    if (!list.length) { economyUnavailable(); return; }
    var source = (doc && doc.source) || {};
    var dataset = typeof source.dataset === 'string' && /^World Economic Outlook( \((January|April|July|October) \d{4}\))?$/.test(source.dataset)
      ? source.dataset : 'World Economic Outlook';
    slots('economy').forEach(function (box) {
      var rows = box.querySelector('[data-econ-rows]');
      if (!rows) return;
      rows.textContent = '';
      list.forEach(function (item) {
        var li = document.createElement('li');
        li.setAttribute('data-econ-country', item.id);
        var name = document.createElement('p');
        name.appendChild(document.createTextNode(item.country));
        // A country whose newest figures are for another year says so.
        if (item.year !== doc.year) name.appendChild(document.createTextNode(' (' + item.year + ')'));
        var dl = document.createElement('dl');
        dl.appendChild(economyFigure('Growth', item.gdpGrowth, item.gdpGrowth < 0));
        dl.appendChild(economyFigure('Inflation', item.inflation, false));
        li.appendChild(name);
        li.appendChild(dl);
        rows.appendChild(li);
      });
      var year = box.querySelector('[data-econ-year]');
      if (year) year.textContent = typeof doc.year === 'number' ? String(doc.year) : '';
      var link = box.querySelector('[data-econ-source]');
      if (link) { link.textContent = 'International Monetary Fund, ' + dataset; link.href = IMF_URL; }
    });
  }

  /* --------------------------- Home page: its sections --------------------------- */
  // frontend_demo/this.html. Every filler builds with textContent only. Demo mode with no data keeps the page's
  // built-in content; live mode (or live news) replaces it, and hides a part that has nothing real to show.

  // Our own pictures for a story without one we may show, by asset class, topic and then pillar (img/CREDITS.md). Each has a large
  // .jpg for the Editor's selection and a small .webp for the list.
  var HOME_PHOTOS = {
    'data-centres': ['re/alt-01-data-centres'], 'industrial-logistics': ['re/com-08-warehousing', 're/com-06-industrial'], 'student-accommodation': ['re/alt-02-student-housing'],
    'infrastructure-energy': ['re/alt-07-renewables', 're/alt-05-infra-funds'],
    'private-credit': ['pillars/pc-private-credit'], 'venture-capital': ['pillars/pc-venture'], 'private-equity': ['pillars/pc-private-equity'],
    'family-offices': ['pillars/wealth-family-offices'], 'institutional-investors': ['pillars/markets-banking'], 'grants-funding': ['pillars/grants-programmes', 're/com-09-flexible-offices'],
    'residential-real-estate': ['re/res-05-waterfront', 're/res-02-abu-dhabi-homes', 're/res-06-villas'], reits: ['re-commercial', 're/com-04-reits'],
    'commercial-real-estate': ['re-commercial', 're/com-07-business-parks'], infrastructure: ['re/alt-07-renewables', 're/alt-05-infra-funds', 're/alt-11-rail'],
    'real-estate': ['re/res-05-waterfront', 're/com-04-reits', 're/com-07-business-parks'], funds: ['re-commercial', 're/com-12-cre-debt', 'pillars/markets-banking'],
    'private-capital': ['pillars/pc-private-equity', 'pillars/pc-private-credit', 'pillars/pc-venture'], 'business-funding': ['pillars/grants-programmes', 're/com-09-flexible-offices', 're/com-06-industrial'],
    wealth: ['pillars/wealth-management', 'pillars/wealth-family-offices'], markets: ['pillars/markets-banking', 're/com-12-cre-debt']
  };
  var HOME_ANY_PHOTO = ['re-commercial', 're/com-12-cre-debt', 're/com-04-reits', 're/com-07-business-parks', 're/com-01-offices'];
  var HOME_TOP_STORIES = 4;
  var HOME_LATEST_STEP = 6;
  var HOME_LATEST_MAX = 60;
  var homeNews = { stories: null, country: '', shown: HOME_LATEST_STEP, wired: false };
  // The country buttons. UAE and Saudi Arabia come from the story's geography; every country also from the place
  // names in its headline and summary (the taxonomy has no separate Qatar, Kuwait, Bahrain or Oman).
  var HOME_COUNTRY_WORDS = {
    AE: /\b(uae|emirates?|emirati|dubai|abu dhabi|sharjah|ajman|ras al khaimah|fujairah|umm al quwain|difc|adgm)\b/i,
    SA: /\b(saudi|ksa|riyadh|jeddah|dammam|neom)\b/i,
    QA: /\b(qatar|qatari|doha)\b/i,
    KW: /\b(kuwait|kuwaiti)\b/i,
    BH: /\b(bahrain|bahraini|manama)\b/i,
    OM: /\b(oman|omani|muscat)\b/i
  };

  /** A story's own page on the site when it has one, else the original article. */
  function storyLink(a, story) {
    if (STORY_SLUG.test(story.slug || '')) {
      a.href = 'news/' + story.slug + '.html';
      a.removeAttribute('target');
      a.removeAttribute('rel');
    } else {
      api.setLink(a, story.url);
    }
  }

  function storyTag(story) {
    var asset = Array.isArray(story.assetClasses) && story.assetClasses[0] && story.assetClasses[0].label;
    return asset || story.topicLabel || '';
  }

  function newestFirst(list) {
    return list.slice().sort(function (a, b) { return (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0); });
  }

  /** "<category> · <publisher> · 2h": the publisher is always shown (legal rule: every item names its source). */
  function storyMeta(meta, story, category) {
    meta.textContent = '';
    if (category) {
      var cat = document.createElement('span');
      cat.className = 'hm-cat';
      cat.textContent = category;
      meta.appendChild(cat);
      meta.appendChild(document.createTextNode(' \u00b7 '));
    }
    var age = newsAge(story.publishedAt);
    meta.appendChild(document.createTextNode(story.source + (age ? ' \u00b7 ' + age : '')));
  }

  /** A headline row: link (its page or the original) and the meta line. */
  function headlineRow(story, category) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.textContent = truncate(story.headline, LIMITS.tileHeadline);
    a.title = story.headline;
    storyLink(a, story);
    var meta = document.createElement('span');
    meta.className = 'hm-meta';
    storyMeta(meta, story, category);
    li.appendChild(a);
    li.appendChild(meta);
    return li;
  }

  function emptyRow(text) {
    var li = document.createElement('li');
    li.className = 'hm-empty';
    li.textContent = text;
    return li;
  }

  /** Editor's selection: the story pinned in Sanity, else the first featured story, else the newest. */
  function homePick(stories) {
    // The pin (Sanity: Home page > UAE Top Story) only takes a live UAE story.
    var pinned = siteSettings.topUaeStoryId && stories.filter(function (s) { return s.id === siteSettings.topUaeStoryId && regionOf(s) === 'News'; })[0];
    return pinned || stories.filter(function (s) { return s.featured; })[0] || stories[0] || null;
  }

  /** The next library picture for a story that is not on the page yet ("used" collects them). */
  function libraryPhoto(story, used) {
    var asset = Array.isArray(story.assetClasses) && story.assetClasses[0];
    var all = [asset && asset.id, story.topic].concat(story.topics || [], story.pillar).reduce(function (list, key) {
      return list.concat(has(HOME_PHOTOS, key) ? HOME_PHOTOS[key] : []);
    }, []).concat(HOME_ANY_PHOTO);
    var name = all.filter(function (p) { return used.indexOf(p) === -1; })[0] || all[0];
    used.push(name);
    return name;
  }

  /** The publisher's picture (only from sources that allow it: the API sends no other), else ours. */
  function storyPicture(img, story, used, large) {
    var name = libraryPhoto(story, used);
    var ours = 'img/' + name + (large ? '.jpg' : name === 're-commercial' ? '-card.webp' : '.webp');
    var theirs = api.imageUrl(story.imageUrl);
    img.onerror = theirs ? function () { img.onerror = null; img.src = ours; } : null;
    if (theirs) img.referrerPolicy = 'no-referrer';
    img.src = theirs || ours;
  }

  function renderHomePick(box, story, used) {
    if (!story) { if (state.newsLive) box.hidden = true; return; }
    box.hidden = false;
    var title = box.querySelector('.hm-pick-title a');
    if (title) { title.textContent = story.headline; storyLink(title, story); }
    var media = box.querySelector('.hm-pick-media');
    if (media) {
      storyLink(media, story);
      storyPicture(media.querySelector('img'), story, used, true);
    }
    var sum = box.querySelector('.hm-pick-sum');
    if (sum) { sum.textContent = story.summary ? truncate(story.summary, 220) : ''; sum.hidden = !story.summary; }
    var src = box.querySelector('.hm-pick-src');
    var when = COLUMN_DATE && !isNaN(Date.parse(story.publishedAt)) ? COLUMN_DATE.format(new Date(story.publishedAt)) : '';
    if (src) src.textContent = story.source + (when ? ' \u00b7 ' + when : '');
    var more = box.querySelector('.hm-more');
    if (more) { storyLink(more, story); more.setAttribute('aria-label', 'Read story: ' + story.headline); }
  }

  /** Top stories: a small picture, the category, the headline and its publisher. */
  function renderHomeTopStories(list, stories, used) {
    list.textContent = '';
    if (!stories.length) { if (state.newsLive) list.closest('.hm-ts').hidden = true; return; }
    list.closest('.hm-ts').hidden = false;
    stories.forEach(function (story) {
      var row = headlineRow(story, '');
      var pic = document.createElement('a');
      pic.className = 'hm-ts-pic';
      pic.tabIndex = -1;
      pic.setAttribute('aria-hidden', 'true');
      storyLink(pic, story);
      var img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      storyPicture(img, story, used, false);
      pic.appendChild(img);
      var div = document.createElement('div');
      if (storyTag(story)) {
        var tag = document.createElement('span');
        tag.className = 'hm-cat';
        tag.textContent = storyTag(story);
        div.appendChild(tag);
      }
      while (row.firstChild) div.appendChild(row.firstChild);
      row.appendChild(pic);
      row.appendChild(div);
      list.appendChild(row);
    });
  }

  /** The GCC countries a story is about, as codes ("AE SA"). */
  function countriesOf(story) {
    var geo = (Array.isArray(story.geography) ? story.geography : []).map(function (g) { return g && g.id; });
    var text = (story.headline || '') + ' ' + (story.summary || '');
    return Object.keys(HOME_COUNTRY_WORDS).filter(function (code) {
      return (code === 'AE' && (geo.indexOf('uae') !== -1 || story.category === 'uae')) || (code === 'SA' && geo.indexOf('saudi-arabia') !== -1) ||
        HOME_COUNTRY_WORDS[code].test(text);
    });
  }

  /** Latest by country: the buttons filter the rows; "More news" shows six more. */
  function applyHomeLatest(box) {
    var rows = children(box.querySelector('.hm-feed'), ':scope > li[data-country]');
    var matches = rows.filter(function (li) {
      return !homeNews.country || li.getAttribute('data-country').split(' ').indexOf(homeNews.country) !== -1;
    });
    rows.forEach(function (li) { li.hidden = true; });
    matches.slice(0, homeNews.shown).forEach(function (li) { li.hidden = false; });
    children(box, 'button[data-hm-country]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-hm-country') === homeNews.country)); });
    var more = box.querySelector('[data-hm-more]');
    if (more) more.hidden = matches.length <= homeNews.shown;
    var status = box.querySelector('[data-hm-status]');
    if (status) status.textContent = homeNews.country && !matches.length ? 'No stories from this country yet. Check back soon.' : '';
  }

  function bindHomeLatest(box) {
    if (homeNews.wired) return;
    homeNews.wired = true;
    box.addEventListener('click', function (event) {
      var tab = event.target.closest ? event.target.closest('button[data-hm-country]') : null;
      if (tab) {
        homeNews.country = tab.getAttribute('data-hm-country');
        homeNews.shown = HOME_LATEST_STEP;
        applyHomeLatest(box);
        return;
      }
      if (event.target.closest && event.target.closest('[data-hm-more]')) {
        homeNews.shown += HOME_LATEST_STEP;
        applyHomeLatest(box);
      }
    });
  }

  function renderHomeLatest(box, stories) {
    var feed = box.querySelector('.hm-feed');
    if (!feed) return;
    feed.textContent = '';
    if (!stories.length) feed.appendChild(emptyRow(EMPTY_TEXT));
    stories.slice(0, HOME_LATEST_MAX).forEach(function (story) {
      var li = headlineRow(story, storyTag(story));
      li.setAttribute('data-country', countriesOf(story).join(' '));
      feed.appendChild(li);
    });
    applyHomeLatest(box);
  }

  /** Fund News: the Editor's selection, Top stories (featured first, then newest) and the rest, newest first. */
  function renderHomeNews(doc) {
    var stories = newestFirst(api.items(doc.items, api.valid.story, 'stories'));
    if (!stories.length && !state.newsLive) return;
    homeNews.stories = doc;
    var pick = homePick(stories);
    var rest = stories.filter(function (s) { return s !== pick; });
    var top = rest.filter(function (s) { return s.featured; }).concat(rest.filter(function (s) { return !s.featured; })).slice(0, HOME_TOP_STORIES);
    var used = [];
    slots('home-editors-pick').forEach(function (box) { renderHomePick(box, pick, used); });
    slots('home-top-stories').forEach(function (list) { renderHomeTopStories(list, top, used); });
    var latest = rest.filter(function (s) { return top.indexOf(s) === -1; });
    slots('home-latest').forEach(function (box) { renderHomeLatest(box, latest); });
  }

  /* Funds Update: on Find Funding the figures and the fund table with its country tabs; on the home page the six funds
     updated last (slot "fund-list").
     Amounts are in millions. Everything is worked out here from the published funds; nothing is stored. */
  // Withdrawn funds never reach the API; one that did would fail this check and stay off the page.
  var FUND_STATUS_IDS = ['launched', 'raising', 'first-close', 'interim-close', 'final-close'];
  var FUND_STATUS_LABELS = { launched: 'Launched', raising: 'Raising', 'first-close': 'First close', 'interim-close': 'Interim close', 'final-close': 'Final close' };
  var FUND_RAISING = ['raising', 'first-close', 'interim-close'];
  var FUND_COUNTRIES = { AE: 'UAE', SA: 'Saudi Arabia', QA: 'Qatar', KW: 'Kuwait', BH: 'Bahrain', OM: 'Oman' };
  // Fixed US dollar pegs. Other currencies (KWD, EUR, GBP) stay out of the dollar totals.
  var USD_PEGS = { USD: 1, AED: 3.6725, SAR: 3.75, QAR: 3.64, BHD: 0.376, OMR: 0.3845 };
  var FUND_SHOWN = 10;
  var FUND_FIGURES_FROM = 15;
  var FUND_ACTIVITY = 6;
  var FUND_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var fundList = null;

  function validTrackedFund(f) {
    return !!f && typeof f.id === 'string' && typeof f.name === 'string' && f.name && typeof f.manager === 'string' &&
      typeof f.currency === 'string' && /^[A-Z]{3}$/.test(f.currency) && typeof f.target === 'number' && f.target > 0 &&
      (f.raised === null || typeof f.raised === 'number') && FUND_STATUS_IDS.indexOf(f.status) !== -1 && typeof f.sourceUrl === 'string' &&
      typeof f.announcedAt === 'string' && (f.history === undefined || Array.isArray(f.history));
  }

  /** 750 USD -> "$750m"; 1200 AED -> "AED 1.2bn". */
  function fundAmount(millions, currency) {
    var text = millions >= 1000 ? (Math.round(millions / 100) / 10) + 'bn' : Math.round(millions) + 'm';
    return currency === 'USD' ? '$' + text : currency + ' ' + text;
  }

  /** A fund's announcements, oldest first: its history, or the row alone for a fund with none. */
  function fundSteps(f) {
    var steps = (f.history || []).filter(function (m) { return m && typeof m.date === 'string' && FUND_STATUS_IDS.indexOf(m.status) !== -1; });
    if (!steps.length) steps = [{ date: f.announcedAt, status: f.status, raised: f.raised }];
    return steps.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function fundLaunched(f) { return fundSteps(f)[0].date; }

  function fundUpdated(f) {
    var steps = fundSteps(f);
    var last = steps[steps.length - 1].date;
    return f.announcedAt > last ? f.announcedAt : last;
  }

  /** "2026-12-18" -> "18 Dec" (day) or "Dec 2026" (month); Arabic month names in Arabic. */
  function fundDate(iso, form) {
    var t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
    if (isNaN(t)) return '';
    var d = new Date(t);
    if (api.lang() === 'ar' && typeof Intl !== 'undefined') {
      var opts = form === 'month' ? { month: 'short', year: 'numeric' } : form === 'full' ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' };
      opts.timeZone = 'UTC';
      return new Intl.DateTimeFormat('ar-AE', opts).format(d);
    }
    var mon = FUND_MONTHS[d.getUTCMonth()];
    return form === 'month' ? mon + ' ' + d.getUTCFullYear() : form === 'full' ? d.getUTCDate() + ' ' + mon + ' ' + d.getUTCFullYear() : d.getUTCDate() + ' ' + mon;
  }

  function fundRow(f) {
    var tr = document.createElement('tr');
    tr.setAttribute('data-country', f.country || '');
    var name = document.createElement('th');
    name.scope = 'row';
    var a = document.createElement('a');
    a.textContent = f.name;
    if (api.setLink(a, f.sourceUrl, { httpsOnly: true })) {
      a.title = 'Announcement' + (f.sourceName ? ' (' + f.sourceName + ')' : '');
      name.appendChild(a);
    } else {
      name.textContent = f.name;
    }
    var manager = document.createElement('span');
    manager.className = 'hm-mgr';
    manager.textContent = f.manager;
    name.appendChild(manager);
    tr.appendChild(name);
    var cell = function (text, cls) {
      var td = document.createElement('td');
      if (cls) td.className = cls;
      td.textContent = text;
      tr.appendChild(td);
      return td;
    };
    cell(FUND_COUNTRIES[f.country] || '—');
    cell(f.strategyLabel || '');
    cell(fundAmount(f.target, f.currency), 'hm-num');
    var raised = cell('');
    var bar = document.createElement('span');
    bar.className = 'hm-bar';
    bar.setAttribute('aria-hidden', 'true');
    var fill = document.createElement('i');
    fill.style.width = (f.raised === null ? 0 : Math.min(100, Math.round(f.raised / f.target * 100))) + '%';
    bar.appendChild(fill);
    raised.appendChild(bar);
    if (f.raised === null) {
      var none = document.createElement('em');
      none.textContent = 'Not disclosed';
      raised.appendChild(none);
    } else {
      raised.appendChild(document.createTextNode(fundAmount(f.raised, f.currency)));
    }
    var status = cell('');
    status.appendChild(fundPill(f.status));
    cell(fundDate(fundLaunched(f), 'month'));
    cell(fundDate(fundUpdated(f)));
    return tr;
  }

  function fundPill(status) {
    var pill = document.createElement('span');
    pill.className = 'hm-st hm-st--' + status;
    pill.textContent = FUND_STATUS_LABELS[status] || status;
    return pill;
  }

  /** The figures strip. Live mode shows it from FUND_FIGURES_FROM funds; below that the table shows alone. */
  function fundFigures(box, funds) {
    var show = state.mode === 'demo' || funds.length >= FUND_FIGURES_FROM;
    ['[data-hm-fi-kpis]', '[data-hm-fi-note]'].forEach(function (sel) { var n = box.querySelector(sel); if (n) n.hidden = !show; });
    var sample = box.querySelector('[data-hm-fi-sample]');
    if (sample) sample.hidden = state.mode !== 'demo';
    if (!show) return;
    var since = Date.now() - 90 * 86400000;
    var usd = function (key) {
      return funds.reduce(function (sum, f) { return USD_PEGS[f.currency] && typeof f[key] === 'number' ? sum + f[key] / USD_PEGS[f.currency] : sum; }, 0);
    };
    var set = function (key, text) { var b = box.querySelector('[data-hm-kpi="' + key + '"]'); if (b) b.textContent = text; };
    set('tracked', String(funds.length));
    set('raising', String(funds.filter(function (f) { return FUND_RAISING.indexOf(f.status) !== -1; }).length));
    set('launched', String(funds.filter(function (f) { return (Date.parse(fundLaunched(f)) || 0) >= since; }).length));
    var from = fundDate(new Date(since).toISOString().slice(0, 10), 'full');
    set('since', api.lang() === 'ar' ? 'منذ ' + from : 'Since ' + from);
    set('target', fundAmount(usd('target'), 'USD'));
    set('raised', fundAmount(usd('raised'), 'USD'));
    set('left', String(funds.filter(function (f) { return !USD_PEGS[f.currency]; }).length));
  }

  /** Country tabs and the row limit; works on the built-in rows too. */
  function applyFundFilter(box) {
    var rows = box.querySelector('[data-hm-tracker-rows]');
    if (!rows) return;
    var country = box.__fiCountry || '';
    var all = children(rows, ':scope > tr');
    var inCountry = function (c) { return all.filter(function (tr) { return !c || tr.getAttribute('data-country') === c; }); };
    var match = inCountry(country);
    all.forEach(function (tr) { tr.hidden = match.indexOf(tr) === -1 || (!box.__fiAll && match.indexOf(tr) >= FUND_SHOWN); });
    children(box, 'button[data-hm-country]').forEach(function (b) {
      var c = b.getAttribute('data-hm-country');
      var n = inCountry(c).length;
      b.setAttribute('aria-pressed', String(c === country));
      b.hidden = !!c && !n && c !== country;
      var num = b.querySelector('.hm-fi-n');
      if (num) num.textContent = String(n);
    });
    var ar = api.lang() === 'ar';
    var total = match.length;
    var shown = box.__fiAll ? total : Math.min(total, FUND_SHOWN);
    var count = box.querySelector('[data-hm-tracker-count]');
    if (count) {
      count.textContent = (shown < total ? (ar ? 'عرض ' + shown + ' من ' + total + ' صندوقًا' : 'Showing ' + shown + ' of ' + total + ' funds')
        : (ar ? total + ' صندوقًا' : total + (total === 1 ? ' fund' : ' funds'))) + (state.mode === 'demo' ? (ar ? ' (بيانات تجريبية)' : ' (demo data)') : '');
    }
    var more = box.querySelector('[data-hm-tracker-more]');
    if (more) {
      more.hidden = !!box.__fiAll || total <= FUND_SHOWN;
      more.textContent = ar ? 'كل الصناديق (' + total + ') ←' : 'All ' + total + ' funds →';
    }
  }

  function bindFundTracker(box) {
    if (box.__fiBound) return;
    box.__fiBound = true;
    box.addEventListener('click', function (event) {
      var target = event.target && event.target.closest ? event.target : null;
      if (!target) return;
      var tab = target.closest('button[data-hm-country]');
      if (tab) {
        box.__fiCountry = tab.getAttribute('data-hm-country');
        box.__fiAll = false;
      } else if (target.closest('[data-hm-tracker-more]')) {
        box.__fiAll = true;
      } else {
        return;
      }
      applyFundFilter(box);
    });
  }

  /** Home page: fund and manager, type, target, raised and stage, each fund linking to its announcement. */
  function renderFundList(box, funds) {
    var section = box.closest('.hm-sec') || box;
    if (funds === null) { if (state.mode === 'live') section.hidden = true; return; }
    section.hidden = !funds.length;
    var rows = box.querySelector('[data-hm-fund-rows]');
    rows.textContent = '';
    funds.slice(0, shownIn(box, FUND_SHOWN)).forEach(function (f) {
      var tr = document.createElement('tr');
      var name = document.createElement('th');
      name.scope = 'row';
      var a = document.createElement('a');
      a.textContent = f.name;
      api.setLink(a, f.sourceUrl, { httpsOnly: true });
      name.appendChild(a);
      name.appendChild(newEl('span', 'hm-mgr', f.manager));
      tr.appendChild(name);
      tr.appendChild(newEl('td', '', f.strategyLabel));
      tr.appendChild(newEl('td', '', fundAmount(f.target, f.currency)));
      var raised = newEl('td');
      raised.appendChild(f.raised === null ? newEl('em', '', 'Not disclosed') : document.createTextNode(fundAmount(f.raised, f.currency)));
      tr.appendChild(raised);
      tr.appendChild(newEl('td', '', FUND_STATUS_LABELS[f.status]));
      rows.appendChild(tr);
    });
    var sample = box.querySelector('[data-hm-sample]');
    if (sample) sample.hidden = true;
  }

  function renderFundTracker(list) {
    var funds = list === null || list === undefined ? null : api.items(list, validTrackedFund, 'GCC Fund Tracker');
    if (funds) {
      funds = funds.slice().sort(function (a, b) { var x = fundUpdated(a); var y = fundUpdated(b); return x < y ? 1 : x > y ? -1 : 0; });
      fundList = list;
    }
    slots('fund-list').forEach(function (box) { renderFundList(box, funds); });
    slots('fund-tracker').forEach(function (box) {
      bindFundTracker(box);
      // Live mode with no funds published hides the whole section.
      var section = box.closest('.hm-sec, .gf-funds') || box;
      if (funds === null) {
        if (state.mode === 'live') section.hidden = true; else applyFundFilter(box);
        return;
      }
      section.hidden = !funds.length;
      fundFigures(box, funds);
      var rows = box.querySelector('[data-hm-tracker-rows]');
      if (!rows) return;
      rows.textContent = '';
      funds.forEach(function (f) { rows.appendChild(fundRow(f)); });
      applyFundFilter(box);
    });
  }

  /* Funding programmes: six cards, featured first. A published sponsored listing takes the third place, so five
     programmes show beside it. Without programmes the built-in samples stay (demo); live mode hides the section. */
  var HOME_PROGRAMMES = 6;
  var HOME_LISTING_AT = 2;
  var homeGrants = { list: null, listing: null };

  function homeProgrammeCard(p) {
    var art = newEl('article', 'hm-fp');
    var top = newEl('p', 'hm-fp-k');
    top.appendChild(newEl('span', '', GRANT_KINDS[p.kind]));
    top.appendChild(document.createTextNode(' \u00b7 '));
    top.appendChild(newEl('span', '', GRANT_PLACES[p.place]));
    art.appendChild(top);
    var link = newEl('a');
    var official = api.setLink(link, p.url, { httpsOnly: true });
    // Demo mode: a programme with no official link is not a checked one, and says so.
    if (!official && state.mode === 'demo') art.appendChild(newEl('span', 'hm-tag', 'Sample'));
    art.appendChild(newEl('h3', '', p.provider));
    if (typeof p.organisation === 'string' && p.organisation) art.appendChild(newEl('p', 'hm-fp-org', p.organisation));
    var facts = [['Amount', p.amount], ['Who can apply', p.eligibility]].filter(function (f) { return typeof f[1] === 'string' && f[1]; });
    if (facts.length) {
      var dl = newEl('dl');
      facts.forEach(function (f) {
        var div = newEl('div');
        div.appendChild(newEl('dt', '', f[0]));
        div.appendChild(newEl('dd', '', f[1]));
        dl.appendChild(div);
      });
      art.appendChild(dl);
    } else {
      art.appendChild(newEl('p', 'hm-fp-msg', truncate(p.description, 140)));
    }
    var foot = newEl('p', 'hm-fp-foot');
    var when = directoryDate(p.lastChecked);
    if (when) foot.appendChild(newEl('span', '', 'Last checked: ' + when));
    link.appendChild(newEl('span', '', official ? 'Official page' : 'View details'));
    link.appendChild(document.createTextNode(' '));
    var arrow = newEl('span', '', official ? '\u2197' : '\u2192');
    arrow.setAttribute('aria-hidden', 'true');
    link.appendChild(arrow);
    if (!official) link.href = 'FundingDirectory.dc.html#p-' + p.id;
    link.setAttribute('aria-label', (official ? 'Official page: ' : 'View details: ') + p.provider);
    foot.appendChild(link);
    art.appendChild(foot);
    return art;
  }

  function homeListingCard(item) {
    var art = newEl('article', 'hm-fp hm-fp--paid');
    art.appendChild(newEl('p', 'hm-fp-k', item.label || 'Advertisement'));
    art.appendChild(newEl('span', 'hm-tag hm-tag--gold', 'Sponsored'));
    art.appendChild(newEl('h3', '', item.title));
    if (item.blurb) art.appendChild(newEl('p', 'hm-fp-msg', item.blurb));
    var foot = newEl('p', 'hm-fp-foot');
    var link = newEl('a', '', 'Visit website \u2197');
    if (sponsorLink(link, item)) foot.appendChild(link);
    art.appendChild(foot);
    return art;
  }

  function drawHomeGrants() {
    var list = homeGrants.list;
    if (!list) return;
    var featuredFirst = list.filter(function (p) { return p.featured; }).concat(list.filter(function (p) { return !p.featured; }));
    slots('grants-directory').forEach(function (grid) {
      var cards = featuredFirst.slice(0, shownIn(grid, HOME_PROGRAMMES) - (homeGrants.listing ? 1 : 0)).map(homeProgrammeCard);
      if (homeGrants.listing) cards.splice(HOME_LISTING_AT, 0, homeListingCard(homeGrants.listing));
      grid.textContent = '';
      cards.forEach(function (card) { grid.appendChild(card); });
    });
  }

  function renderHomeProgrammes(programmes) {
    slots('grants-directory').forEach(function (grid) {
      if (!programmes.length && state.mode === 'live') grid.closest('.hm-sec').hidden = true;
    });
    if (!programmes.length) return;
    homeGrants.list = programmes;
    drawHomeGrants();
    // The banner's promises show only while they are true of every published programme.
    var ticks = { links: function (p) { return !!api.httpUrl(p.url, true); }, checked: function (p) { return !!directoryDate(p.lastChecked); } };
    document.querySelectorAll('[data-hm-tick]').forEach(function (li) { li.hidden = !programmes.every(ticks[li.getAttribute('data-hm-tick')]); });
  }

  /** Browse by type: the words of each type from Sanity; a tile whose type is not published goes. */
  function renderHomeTypes(types) {
    if (!types.length) return;
    slots('funding-types').forEach(function (list) {
      children(list, '[data-hm-type]').forEach(function (li) {
        var type = types.filter(function (t) { return t.id === li.getAttribute('data-hm-type'); })[0];
        li.hidden = !type;
        if (!type) return;
        li.querySelector('strong').textContent = type.title;
        li.querySelector('a > span').textContent = type.description;
      });
    });
  }

  /* Events: the next major event (the first coming one marked Featured in Sanity, else the next one), one list of the five
     after it, and a small month calendar over every coming event, hidden below 900px (home.css). Text is written with
     textContent only. */
  var HOME_EVENTS_LISTED = 5;
  var homeEvents = null; // the coming events, kept for a language switch

  /** Text for a YYYY-MM-DD date in the reader's language. */
  function eventText(iso, opts) {
    opts.timeZone = 'UTC';
    return new Intl.DateTimeFormat(api.lang() === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', opts).format(new Date(iso + 'T00:00:00Z'));
  }

  /** "11–15 Jan" and "Mon–Fri", or "28 Dec – 1 Jan" across two months. The large event reads "11–15 January 2027". */
  function eventWhen(ev, long) {
    var end = ev.endDate && ev.endDate > ev.startDate ? ev.endDate : null;
    var last = end || ev.startDate;
    var date = function (iso, year) {
      return eventText(iso, year ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: long ? 'long' : 'short' });
    };
    var day = date(last, long);
    if (end && end.slice(0, 7) === ev.startDate.slice(0, 7)) day = Number(ev.startDate.slice(8)) + '–' + day;
    else if (end) day = date(ev.startDate, long && end.slice(0, 4) !== ev.startDate.slice(0, 4)) + ' – ' + day;
    var week = eventText(ev.startDate, { weekday: 'short' });
    if (end) week += homeWords('–', ' – ') + eventText(end, { weekday: 'short' });
    return { day: day, week: week };
  }

  /** The large event, and the next ones for the list. */
  function planHomeEvents(events, shown) {
    var lead = events.filter(function (ev) { return ev.featured === true; })[0] || events[0] || null;
    return { lead: lead, next: events.filter(function (ev) { return ev !== lead; }).slice(0, shown ? shown - 1 : HOME_EVENTS_LISTED) };
  }

  /** The days a month's calendar shows, Monday first, each with the events on it. */
  function calendarDays(ym, events) {
    var first = Date.parse(ym + '-01T00:00:00Z');
    var before = (new Date(first).getUTCDay() + 6) % 7;
    var length = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate();
    var days = [];
    for (var i = 0; i < Math.ceil((before + length) / 7) * 7; i++) {
      var date = new Date(first + (i - before) * 86400000).toISOString().slice(0, 10);
      days.push({ date: date, out: date.slice(0, 7) !== ym, events: events.filter(function (ev) { return ev.startDate <= date && date <= (ev.endDate || ev.startDate); }) });
    }
    return days;
  }

  /** An all-day calendar file (iCalendar, RFC 5545) for one event. Its end date is the day after the last day. */
  function eventCalendarFile(ev, now) {
    var safe = function (s) { return String(s).replace(/[\\;,]/g, '\\$&').replace(/\s*[\r\n]+\s*/g, ' '); };
    var plain = function (iso) { return iso.replace(/-/g, ''); };
    var after = new Date(Date.parse((ev.endDate || ev.startDate) + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Funds.ae//Events//EN', 'BEGIN:VEVENT', 'UID:' + ev.id + '@funds.ae',
      'DTSTAMP:' + now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''),
      'DTSTART;VALUE=DATE:' + plain(ev.startDate), 'DTEND;VALUE=DATE:' + plain(after), 'SUMMARY:' + safe(ev.title),
      'LOCATION:' + safe([ev.venue, ev.city].filter(Boolean).join(', '))];
    if (ev.organiser) lines.push('DESCRIPTION:' + safe('Organised by ' + ev.organiser));
    if (/^https:\/\/\S+$/.test(ev.url || '')) lines.push('URL:' + ev.url);
    lines.push('END:VEVENT', 'END:VCALENDAR');
    // A line holds at most 75 bytes; longer ones continue on the next line after a space.
    return lines.map(function (line) {
      var out = '';
      var used = 0;
      Array.from(line).forEach(function (ch) {
        var size = new TextEncoder().encode(ch).length;
        if (used + size > 75) { out += '\r\n '; used = 1; }
        out += ch;
        used += size;
      });
      return out;
    }).join('\r\n') + '\r\n';
  }

  function saveEvent(ev) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([eventCalendarFile(ev, new Date())], { type: 'text/calendar;charset=utf-8' }));
    a.download = ev.id + '.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
  }

  function eventNode(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function eventLink(a, ev) {
    var own = api.setLink(a, ev.url, { httpsOnly: true });
    if (!own) a.href = 'Events.dc.html';
    return own;
  }

  function homeEventRow(ev) {
    var li = document.createElement('li');
    var a = eventNode('a', 'hm-ev');
    eventLink(a, ev);
    a.setAttribute('data-ev', ev.id);
    var when = eventWhen(ev, false);
    var date = eventNode('span', 'hm-ev-when');
    date.appendChild(eventNode('b', '', when.day));
    date.appendChild(document.createTextNode(when.week));
    var body = eventNode('span', 'hm-ev-what');
    body.appendChild(eventNode('strong', '', ev.title));
    body.appendChild(eventNode('span', '', api.tr(ev.eventType)));
    var arrow = eventNode('span', '', '\u2192');
    arrow.setAttribute('aria-hidden', 'true');
    [date, body, eventNode('span', 'hm-ev-city', api.tr(ev.city)), arrow].forEach(function (el) { a.appendChild(el); });
    li.appendChild(a);
    return li;
  }

  function writeHomeLeadEvent(box, ev, today) {
    var part = function (name) { return box.querySelector('[data-hm-ev-' + name + ']'); };
    part('lead').setAttribute('data-ev', ev.id);
    part('state').textContent = ev.startDate <= today ? homeWords('On now', 'تقام الآن') : ev.featured ? homeWords('Next major event', 'الفعالية الكبرى القادمة') : homeWords('Next event', 'الفعالية القادمة');
    part('title').textContent = ev.title;
    part('date').textContent = eventWhen(ev, true).day;
    part('place').textContent = (ev.venue ? ev.venue + homeWords(', ', '، ') : '') + api.tr(ev.city);
    part('about').textContent = api.tr(ev.eventType) + '.' + (ev.organiser ? homeWords(' Organised by ', ' تنظيم ') + ev.organiser.replace(/\.$/, '') + '.' : '');
    // Without the organiser's page, a real event's button opens our list and says so.
    part('visit').textContent = api.tr(eventLink(part('visit'), ev) || state.mode !== 'live' ? 'Visit event page' : 'See all events');
    part('save').hidden = false;
    part('save').onclick = function () { saveEvent(ev); };
  }

  /** The month calendar, and the link between it and the events beside it: pointing at one marks the other. */
  function bindEventCalendar(box) {
    var cal = box.querySelector('[data-hm-ev-cal]');
    var part = function (name) { return cal.querySelector('[data-hm-cal-' + name + ']'); };
    var month = null;
    var days = [];
    var step = function (by) { return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).toISOString().slice(0, 7); };
    var light = function (ids) {
      days.forEach(function (d) { d.node.classList.toggle('is-on', d.events.some(function (ev) { return ids.indexOf(ev.id) >= 0; })); });
      box.querySelectorAll('[data-ev]').forEach(function (a) { a.classList.toggle('is-on', ids.indexOf(a.getAttribute('data-ev')) >= 0); });
      var named = homeEvents.filter(function (ev) { return ids.indexOf(ev.id) >= 0; }).map(function (ev) { return ev.title; });
      part('note').textContent = named.join('; ') || homeWords('Dots mark event days. Choose one to find it in the list.', 'النقاط تشير إلى أيام الفعاليات. اختر يومًا لتجد فعاليته في القائمة.');
    };
    var draw = function () {
      var today = api.dubaiToday();
      var last = homeEvents.reduce(function (max, ev) { return (ev.endDate || ev.startDate) > max ? ev.endDate || ev.startDate : max; }, today).slice(0, 7);
      if (month < today.slice(0, 7)) month = today.slice(0, 7);
      if (month > last) month = last;
      part('title').textContent = eventText(month + '-01', { month: 'long', year: 'numeric' });
      part('back').disabled = month <= today.slice(0, 7);
      part('next').disabled = month >= last;
      days = calendarDays(month, homeEvents);
      var week = part('week');
      var grid = part('days');
      week.textContent = '';
      grid.textContent = '';
      days.slice(0, 7).forEach(function (d) { week.appendChild(eventNode('span', '', eventText(d.date, { weekday: 'narrow' }))); });
      days.forEach(function (d, i) {
        var ev = d.events[0];
        var node = eventNode(ev ? 'button' : 'span', 'hm-cal-day', String(Number(d.date.slice(8))));
        if (d.out) { node.classList.add('is-out'); node.tabIndex = -1; }
        if (d.date === today) node.classList.add('is-today');
        if (ev) {
          node.type = 'button';
          node.setAttribute('aria-label', eventText(d.date, { day: 'numeric', month: 'long' }) + ': ' + d.events.map(function (x) { return x.title; }).join('; '));
          if (i > 0 && !days[i - 1].out && days[i - 1].events[0] === ev) node.tabIndex = -1; // one Tab stop per event
        }
        d.node = node;
        grid.appendChild(node);
      });
      light([]);
    };
    var point = function (event) {
      var day = days.filter(function (d) { return d.node === event.target; })[0];
      var item = event.target.closest ? event.target.closest('[data-ev]') : null;
      if (day && day.events.length) light(day.events.map(function (ev) { return ev.id; }));
      else if (item) light([item.getAttribute('data-ev')]);
    };
    ['mouseover', 'focusin', 'click'].forEach(function (type) { box.addEventListener(type, point); });
    box.addEventListener('mouseleave', function () { if (month) light([]); });
    part('back').addEventListener('click', function () { month = step(-1); draw(); });
    part('next').addEventListener('click', function () { month = step(1); draw(); });
    return function (start) { month = month || start; cal.hidden = false; draw(); };
  }

  var drawEventCalendar = null;
  function writeHomeEvents() {
    if (!homeEvents) return;
    var today = api.dubaiToday();
    slots('home-events').forEach(function (box) {
      var plan = planHomeEvents(homeEvents, shownIn(box, 0));
      var lead = box.querySelector('[data-hm-ev-lead]');
      var body = box.querySelector('[data-hm-ev-body]');
      if (!lead || !body) return;
      box.querySelector('[data-hm-ev-none]').hidden = !!plan.lead;
      lead.hidden = !plan.lead;
      body.hidden = !plan.next.length;
      if (plan.lead) writeHomeLeadEvent(box, plan.lead, today);
      if (!plan.next.length) return;
      var list = box.querySelector('[data-hm-ev-list]');
      list.textContent = '';
      plan.next.forEach(function (ev) { list.appendChild(homeEventRow(ev)); });
      drawEventCalendar = drawEventCalendar || bindEventCalendar(box);
      drawEventCalendar(plan.lead.startDate.slice(0, 7));
    });
  }

  function renderHomeEvents(doc) {
    var today = api.dubaiToday();
    var upcoming = api.items(doc.items, api.valid.event, 'events').filter(function (ev) { return (ev.endDate || ev.startDate) >= today; });
    if (!upcoming.length && state.mode !== 'live') return;
    homeEvents = upcoming.sort(function (a, b) { return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0; });
    writeHomeEvents();
  }

  /* Jobs & Internships, in the Studio's order, each role opening the employer's own page in a new tab. The Jobs page lists
     every role; the home page shows the first few (data-fundsae-limit on each list). A role leaves the site the day after
     its endDate. The "Sample roles" label goes once real roles are published. */
  var HIRING_SHOWN_MAX = 60; // HIRING_LIMITS.maxItems
  var EARLY_LABEL = { graduate: 'Graduate', internship: 'Internship' };

  /** "Closes 15 Jan", each word on its own so i18n.js can put it in Arabic. */
  function writeCloses(el, iso) {
    var month = document.createElement('span');
    month.textContent = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+iso.slice(5, 7) - 1];
    var word = document.createElement('span');
    word.textContent = 'Closes';
    el.textContent = '';
    el.append(word, ' ' + +iso.slice(8, 10) + ' ', month);
    el.hidden = false;
  }

  /** Sample roles only: closing dates a few days or weeks from today, so they never look out of date. */
  function sampleCloses() {
    document.querySelectorAll('[data-hm-closes-in]').forEach(function (el) {
      var day = new Date(api.dubaiToday() + 'T00:00:00Z');
      day.setUTCDate(day.getUTCDate() + Number(el.getAttribute('data-hm-closes-in')));
      writeCloses(el, day.toISOString());
    });
  }

  /** One role. As a card (home page), the city and the closing date have a line of their own. */
  function hiringRow(r, card) {
    var a = document.createElement('a');
    if (!api.setLink(a, r.url, { httpsOnly: true })) return null;
    var li = document.createElement('li');
    var logo = document.createElement('span');
    logo.className = 'hm-wh-logo';
    logo.setAttribute('aria-hidden', 'true');
    logo.textContent = r.initials || initials(r.employer);
    var color = api.hex(r.color);
    if (color) logo.style.background = color;
    var role = document.createElement('span');
    role.className = 'hm-wh-role';
    role.textContent = r.role;
    var out = document.createElement('span');
    out.className = 'hm-wh-out';
    out.setAttribute('aria-hidden', 'true');
    out.textContent = '↗';
    var firm = document.createElement('span');
    firm.className = 'hm-wh-firm';
    firm.textContent = r.employer + (card ? '' : ' ');
    var city = document.createElement('span');
    city.className = 'hm-wh-city';
    city.textContent = (card ? '' : '\u00b7 ') + r.city;
    a.appendChild(role);
    a.appendChild(out);
    a.appendChild(firm);
    if (card) {
      var line = document.createElement('span');
      line.className = 'hm-wh-meta';
      line.appendChild(city);
      if (r.endDate) {
        var closes = document.createElement('span');
        closes.className = 'hm-wh-closes';
        writeCloses(closes, r.endDate);
        line.appendChild(closes);
      }
      a.appendChild(line);
    } else firm.appendChild(city);
    li.appendChild(logo);
    li.appendChild(a);
    if (EARLY_LABEL[r.level]) {
      var kind = document.createElement('span');
      kind.className = 'hm-wh-kind' + (r.level === 'graduate' ? ' hm-wh-kind--grad' : '');
      kind.textContent = EARLY_LABEL[r.level];
      li.appendChild(kind);
    }
    return li;
  }

  /** Phones show part of each list; "Show all" opens the rest. */
  function bindShowAll(box) {
    var button = box.querySelector('[data-hm-showall]');
    if (button) button.addEventListener('click', function () { box.classList.add('is-all'); });
  }

  function renderWhosHiring(list) {
    var today = new Date().toISOString().slice(0, 10);
    var fill = function (slot, wanted) {
      slots(slot).forEach(function (box) {
        var shown = shownIn(box, HIRING_SHOWN_MAX);
        if (list === null || list === undefined) { if (state.mode === 'live') box.hidden = true; return; }
        var rows = api.items(list, api.valid.hiringRole, "Who's Hiring")
          .filter(function (r) { return wanted(r) && (!r.endDate || r.endDate >= today); })
          .map(function (r) { return hiringRow(r, box.classList.contains('hm-wh--cards')); }).filter(Boolean).slice(0, shown);
        box.hidden = !rows.length;
        var ul = box.querySelector('.hm-wh-list');
        if (!ul) return;
        ul.textContent = '';
        rows.forEach(function (li) { ul.appendChild(li); });
        var sample = box.querySelector('[data-hm-sample]');
        if (sample) sample.hidden = true;
      });
    };
    fill('whos-hiring', function (r) { return !EARLY_LABEL[r.level]; });
    fill('graduate-roles', function (r) { return !!EARLY_LABEL[r.level]; });
    // Nothing in either list: no section on the home page, and a line that says so on the Jobs page.
    var section = document.getElementById('jobs');
    if (!section || !hasSlot('whos-hiring')) return;
    var none = slots('whos-hiring').concat(slots('graduate-roles')).every(function (box) { return box.hidden; });
    var empty = section.querySelector('[data-hm-no-roles]');
    if (empty) empty.hidden = !none; else section.hidden = none;
    var see = document.querySelector('[data-hm-see-roles]'); // the Jobs page banner's button
    if (see) see.hidden = none;
  }

  /* ------------------------------------ main ----------------------------------- */

  function guard(label, promise) {
    return promise.catch(function (err) {
      api.warn(label + ' could not be loaded; keeping the built-in content', err);
    });
  }

  function run() {
    // Home page controls that work on the built-in content too (before, or without, the API).
    slots('home-latest').forEach(function (box) { bindHomeLatest(box); applyHomeLatest(box); });
    slots('fund-tracker').forEach(function (box) { bindFundTracker(box); applyFundFilter(box); });
    slots('whos-hiring').concat(slots('graduate-roles')).forEach(bindShowAll);
    sampleCloses();
    api.meta().then(function (meta) {
      state.mode = meta.mode === 'live' ? 'live' : 'demo';
      state.newsLive = state.mode === 'live' || meta.newsLive === true;
      document.documentElement.setAttribute('data-fundsae-connected', state.mode);
      renderDate();
      renderBadge();

      if (hasSlot('events')) guard('Events', load('events.json', 'events').then(renderEvents));
      // Home page (this.html): Fund News and Events.
      if (hasSlot('home-latest') || hasSlot('home-editors-pick') || hasSlot('home-top-stories')) guard('Home news', load('news.json', 'news').then(renderHomeNews));
      if (hasSlot('home-events')) guard('Home events', load('events.json', 'events').then(renderHomeEvents));
      keepNewsTarget(slots('news-column').map(function (box) {
        var drawn = Promise.all(columnSections(box).map(function (id) { return load('news/sections/' + id + '.json', 'news'); }))
          .then(function (docs) { if (docs.length) renderNewsColumn(box, docs); });
        guard('News column', drawn);
        return drawn.catch(function () {});
      }));
      if (hasSlot('economy')) {
        guard('Gulf economy figures', load('economy.json', 'economy').then(renderEconomy, function (err) { economyUnavailable(); throw err; }));
      }
      var sponsorSlots = ['sponsor-posts', 'pillar-partner', 'grants-sponsor', 'grants-directory', 'funding-types', 'watch-banner', 'events-banner'];
      // Live mode never shows the example sponsors, even if the sponsors cannot be loaded.
      if (state.mode === 'live') { renderFundingSponsors(function () { return []; }); renderAdverts(function () { return []; }); }
      if (sponsorSlots.some(hasSlot)) guard('Sponsors', load('sponsors.json', 'sponsors').then(function (doc) { renderSponsors(doc); }));
      if (hasSlot('advertise-tiers') || hasSlot('page-body') || hasSlot('home-hero') || hasSlot('grants-programmes') || hasSlot('funding-directory') || hasSlot('whos-hiring') || hasSlot('fund-tracker') || hasSlot('fund-list') || hasSlot('grants-directory') || hasSlot('partner-pitch') || document.querySelector('footer')) {
        guard('Editorial content', load('content.json', 'content').then(renderContent));
      }
    }).catch(function (err) {
      economyUnavailable();
      api.warn('The API could not be reached; the page keeps its built-in content', err);
    });
  }

  // Dynamic text that i18n.js cannot translate by exact match: redo it after a language switch.
  api.onLanguageChange(function () {
    renderDate();
    writeHomeLayout();
    writePageBanner();
    writeHomeEvents();
    if (fundList) renderFundTracker(fundList);
    else slots('fund-tracker').forEach(applyFundFilter);
  });

  api.ready(run);
})();
