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

  var LIMITS = { tileHeadline: 110, eventsPerList: 10, eventsMax: 100, topJobs: 20, topHiring: 10 };
  var ROLES_DEMO_TOTAL = 120; // Careers page, demo mode: live roles are topped up with dummy roles to this many (6 pages of PER_PAGE = 20 in Careers.dc.html)
  // The six news pillars (backend/config/taxonomy.json "pillars"): short labels for source lines, events and tags.
  var PILLAR_SHORT = { 'real-estate': 'Real Estate', funds: 'Funds', 'private-capital': 'Private Capital', 'business-funding': 'SME Funding', wealth: 'Wealth', markets: 'Markets' };
  var SPONSORED_POSTS_SHOWN = 8; // home Sponsored Posts box (the page CSS hides any ninth row as well)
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

  function jobCount(n) {
    return n === 1 ? api.tr('1 job') : api.tr('{n} jobs').replace('{n}', String(n));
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

  /* ------------------------------------ jobs ----------------------------------- */

  /** "2h", "3d", "2w" from an ISO date (news lists). */
  function newsAge(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var hours = Math.max(0, Math.floor((Date.now() - t) / 3600000));
    if (hours < 24) return hours < 1 ? 'now' : hours + 'h';
    var days = Math.floor(hours / 24);
    return days < 14 ? days + 'd' : Math.floor(days / 7) + 'w';
  }

  /** "Today", "3 days ago", "2 weeks ago", "1 month ago" from an ISO date. */
  function postedAgo(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var days = Math.max(0, Math.floor((Date.now() - t) / 86400000));
    if (days < 1) return api.tr('Posted today');
    if (days < 14) return api.tr('Posted {n} days ago').replace('{n}', String(days));
    if (days < 60) return api.tr('Posted {n} weeks ago').replace('{n}', String(Math.floor(days / 7)));
    return api.tr('Posted {n} months ago').replace('{n}', String(Math.floor(days / 30)));
  }

  // Main Gulf cities for the Careers Location filter: [pattern in the free-form location text, city, country code].
  var GULF_CITIES = [
    [/abu dhabi|adgm/, 'Abu Dhabi', 'AE'], [/dubai|difc/, 'Dubai', 'AE'], [/sharjah/, 'Sharjah', 'AE'], [/ajman/, 'Ajman', 'AE'],
    [/ras al[ -]khaimah|\brak\b/, 'Ras Al Khaimah', 'AE'], [/fujairah/, 'Fujairah', 'AE'], [/umm al[ -]quwain/, 'Umm Al Quwain', 'AE'],
    [/riyadh/, 'Riyadh', 'SA'], [/jeddah|jiddah/, 'Jeddah', 'SA'], [/dammam|khobar|dhahran/, 'Dammam', 'SA'],
    [/doha|qatar/, 'Doha', 'QA'], [/kuwait/, 'Kuwait City', 'KW'], [/manama|bahrain/, 'Manama', 'BH'], [/muscat|oman/, 'Muscat', 'OM']
  ];
  var GULF_COUNTRIES = [[/\buae\b|emirates/, 'AE'], [/saudi|\bksa\b/, 'SA']];

  // Finance job functions for the Careers Function filter: [pattern in "department | title", label], first match wins
  // (so "Credit Risk Analyst" is Risk Management). Labels equal FUNCTIONS in Careers.dc.html.
  // Finance job functions for the Careers Function filter (first match wins). They cover the usual finance job families:
  // banking, trading, sales trading, brokerage and execution, portfolio, investment, fund and asset management, asset
  // allocation, quantitative investment, wealth, actuarial, assurance, capital management, structured and trade finance.
  var JOB_FUNCTIONS = [
    [/\besg\b|sustainab|impact invest|climate/, 'ESG & Sustainable Finance'],
    [/complian|regulat|\baml\b|\bkyc\b|financial crime/, 'Compliance & Regulatory'],
    [/legal|counsel|lawyer|paralegal/, 'Legal'],
    [/actuar|insurance|underwrit|reinsur/, 'Actuarial & Insurance'],
    [/\brisk\b/, 'Risk Management'],
    [/treasur|capital management|capital manager|\balm\b|liquidity/, 'Treasury & Capital Management'],
    [/\btax/, 'Tax'],
    [/audit|assurance/, 'Audit & Assurance'],
    [/investor relations|fundrais|capital raising/, 'Investor Relations & Fundraising'],
    [/fund admin|fund account|operations|onboarding|settlement|middle office|back office|custody/, 'Fund Administration & Operations'],
    [/private equity|buyout/, 'Private Equity'],
    [/venture|\bvc\b/, 'Venture Capital'],
    [/structured finance|trade finance|trading finance|project finance|development finance|export finance|supply chain finance/, 'Structured & Trade Finance'],
    [/credit|debt|lending|\bloans?\b/, 'Private Credit & Debt'],
    [/real estate|property|infrastructure|\breits?\b/, 'Real Estate & Infrastructure'],
    [/quantitative|\bquant\b|systematic/, 'Quantitative Research & Investing'],
    [/sales trad|broker|execution trad|execution desk|\bexecution\b/, 'Sales Trading & Brokerage'],
    [/trading|trader|hedge fund|multi-strategy|derivative|\boptions\b|\bfx\b|currenc|crypto|commodit/, 'Hedge Funds & Trading'],
    [/corporate development|corporate finance|m&a|mergers|investment bank|capital markets/, 'Investment Banking & Corporate Finance'],
    [/wealth|private bank|client advisory|family office/, 'Wealth & Private Banking'],
    [/commercial bank|corporate bank|retail bank|transaction bank|relationship manager|\bbanker\b|banking/, 'Corporate & Commercial Banking'],
    [/research|economist|strategist/, 'Research & Analysis'],
    [/fintech|platform|product|engineer|developer|\bdata\b|technology|digital|\bit\b/, 'Fintech & Technology'],
    [/business development|\bsales\b|distribution/, 'Sales & Business Development'],
    [/\bfinance\b|account|controller|\bcfo\b|financial report|fp&a/, 'Finance & Accounting'],
    [/invest|portfolio|asset management|asset allocation|fund manag|\bcio\b|analyst|associate/, 'Investments & Portfolio Management']
  ];

  /** Finance function for the Careers Function filter, from the job's department and title ('' when none fits). */
  function functionOf(department, title) {
    var text = (String(department || '') + ' | ' + String(title || '')).toLowerCase();
    for (var i = 0; i < JOB_FUNCTIONS.length; i++) if (JOB_FUNCTIONS[i][0].test(text)) return JOB_FUNCTIONS[i][1];
    return '';
  }

  /** City for the Location filter: the API's location text is free-form ("DIFC, Dubai", "Riyadh, KSA", "Remote - UAE"). */
  function cityOf(location) {
    var l = String(location || '').toLowerCase();
    if (/remote/.test(l)) return 'Remote';
    for (var i = 0; i < GULF_CITIES.length; i++) if (GULF_CITIES[i][0].test(l)) return GULF_CITIES[i][1];
    return '';
  }

  /** Gulf country code (AE, SA, QA, KW, BH, OM) for the Location filter's "All <country>" choices, or ''. */
  function countryOf(location) {
    var l = String(location || '').toLowerCase();
    for (var i = 0; i < GULF_CITIES.length; i++) if (GULF_CITIES[i][0].test(l)) return GULF_CITIES[i][2];
    for (var j = 0; j < GULF_COUNTRIES.length; j++) if (GULF_COUNTRIES[j][0].test(l)) return GULF_COUNTRIES[j][1];
    return '';
  }

  var JOB_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var salaryFmt = new Intl.NumberFormat('en-US');
  /** The job's own page, for jobs posted through Sanity (frontend_demo/jobs/<slug>.html). */
  function jobPageHref(job) {
    return job.slug && JOB_SLUG.test(job.slug) ? 'jobs/' + job.slug + '.html' : null;
  }
  /** "AED 25,000–35,000 / month" */
  function salaryText(s) {
    if (!s || typeof s.from !== 'number') return '';
    var range = typeof s.to === 'number' && s.to !== s.from ? salaryFmt.format(s.from) + '–' + salaryFmt.format(s.to) : salaryFmt.format(s.from);
    return [s.currency, range].filter(Boolean).join(' ') + (s.period ? ' / ' + s.period : '');
  }
  /** Puts the employer's logo (https only, never sending the page address) into a logo tile. False when there is none. */
  function setLogoImage(tile, url, name) {
    var src = api.httpUrl(url, true);
    if (!src) return false;
    tile.textContent = '';
    var img = document.createElement('img');
    img.src = src;
    img.alt = name + ' logo';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#fff;border-radius:inherit';
    tile.style.background = '#fff';
    tile.appendChild(img);
    return true;
  }
  /** The editors' order (careers.json) when they picked one, otherwise the automatic order. */
  function pickedOrder(list, ids) {
    if (!Array.isArray(ids) || !ids.length) return list;
    var byId = {};
    list.forEach(function (item) { byId[item.id] = item; });
    return ids.map(function (id) { return byId[id]; }).filter(Boolean);
  }

  function renderRoles(jobsDoc, employersDoc) {
    var list = slots('roles')[0];
    if (!list) return;
    var jobs = api.items(jobsDoc.items, api.valid.job, 'jobs');
    // Demo mode only: the live demo roles are topped up with the page's own dummy roles to ROLES_DEMO_TOTAL.
    var dummies = children(list, ':scope > .role').filter(function (r) { return !r.hasAttribute('data-fundsae-row'); }).map(function (r) { return r.cloneNode(true); });
    var filled = fillList(list, ':scope > .role', jobs, function (row, job) {
      row.id = job.id;
      row.setAttribute('data-employer', job.employerId);
      row.setAttribute('data-city', cityOf(job.location));
      row.setAttribute('data-country', countryOf(job.location));
      row.setAttribute('data-department', job.department || '');
      row.setAttribute('data-function', functionOf(job.department, job.title));
      row.setAttribute('data-posted', job.postedAt || '');
      row.setAttribute('data-featured', job.featured ? '1' : '0');
      // Jobs posted through Sanity have their own page (jobs/<slug>.html); the title links to it.
      var heading = row.querySelector('h2');
      heading.textContent = '';
      var page = jobPageHref(job);
      if (page) {
        var titleLink = document.createElement('a');
        titleLink.href = page;
        titleLink.textContent = job.title;
        heading.appendChild(titleLink);
      } else {
        heading.textContent = job.title;
      }
      row.querySelector('.company').textContent = job.company;
      // The employer's logo from Sanity, or a dummy logo: initials on a colour from the company name
      // (window.__fundsRoleLogo, Careers.dc.html).
      var logo = row.querySelector('.role-logo');
      if (logo) {
        var look = typeof window.__fundsRoleLogo === 'function' ? window.__fundsRoleLogo(job.company) : { text: initials(job.company) };
        if (!setLogoImage(logo, job.logoUrl, job.company)) {
          logo.textContent = look.text;
          if (look.colours) logo.style.background = 'linear-gradient(145deg, ' + look.colours + ')';
        }
      }
      // Careers cards have fact rows (Careers.dc.html): location, salary and job type each on their own line.
      var salaryEl = row.querySelector('.role-salary');
      var typeEl = row.querySelector('.role-type');
      row.querySelector('.location').textContent = salaryEl ? job.location : [job.location, job.employmentType].filter(Boolean).join(' · ');
      if (salaryEl) salaryEl.textContent = salaryText(job.salary) || 'Competitive';
      if (typeEl) typeEl.textContent = job.employmentType || 'Full-time';
      var meta = row.querySelector('.role-meta');
      if (meta) {
        meta.textContent = '';
        var pay = salaryEl ? (job.visa || '') : [salaryText(job.salary), job.visa].filter(Boolean).join(' · ');
        if (pay) {
          var payLine = document.createElement('span');
          payLine.className = 'role-pay';
          payLine.textContent = pay;
          meta.appendChild(payLine);
        }
        var bits = [job.department, postedAgo(job.postedAt)].filter(Boolean).join(' · ');
        if (bits) {
          var text = document.createElement('span');
          text.textContent = bits;
          meta.appendChild(text);
        }
      }
      var apply = row.querySelector('.apply-btn');
      apply.textContent = 'Apply';
      api.setLink(apply, job.url);
      apply.setAttribute('aria-label', 'Apply for ' + job.title + ' at ' + job.company + " (opens the employer's site)");
    });
    if (!filled) return;
    if (state.mode === 'demo' && jobs.length) {
      dummies.slice(jobs.length, ROLES_DEMO_TOTAL).forEach(function (row) {
        // Demo roles carry their place in the location line ("Family office, Abu Dhabi"): tag them for the Location filter.
        var where = row.querySelector('.location');
        if (where && !row.hasAttribute('data-city')) {
          row.setAttribute('data-city', cityOf(where.textContent));
          row.setAttribute('data-country', countryOf(where.textContent));
        }
        var titleEl = row.querySelector('h2');
        if (titleEl && !row.hasAttribute('data-function')) row.setAttribute('data-function', functionOf('', titleEl.textContent));
        list.appendChild(row);
      });
    }
    applyEmployerFilter(list, employersDoc ? api.items(employersDoc.items, api.valid.employer, 'employers') : []);
    if (typeof window.__fundsInitFilters === 'function') window.__fundsInitFilters();
    if (typeof window.__fundsPaginateRoles === 'function') {
      var hash = decodeURIComponent(location.hash.slice(1));
      window.__fundsPaginateRoles(/^j_[a-f0-9]{8,32}$/.test(hash) ? hash : null);
    }
  }

  /** Careers page, column 2: the twenty best roles, featured first then newest. Rows link to the employer's own posting. */
  /** Careers page, column 2: Top hiring companies, 10 employers (name, open jobs) in the order picked in the Studio
   *  (careers.json topEmployers), else employers.json's order (featured first, then most open roles). Each opens the page
   *  filtered to that employer's roles (see applyEmployerFilter). */
  function renderTopHiring(doc, careersDoc) {
    var employers = pickedOrder(api.items(doc.items, api.valid.employer, 'employers'), careersDoc && careersDoc.topEmployers).slice(0, LIMITS.topHiring);
    slots('top-hiring').forEach(function (list) {
      fillList(list, ':scope > li', employers, function (li, employer) {
        var a = li.querySelector('a');
        a.setAttribute('href', '?employer=' + encodeURIComponent(employer.id) + '#opportunities-title');
        a.title = 'Open roles at ' + employer.name;
        li.querySelector('.th-name').textContent = employer.name;
        li.querySelector('.th-count').textContent = jobCount(employer.openJobs);
      });
    });
  }

  function renderTopJobs(jobsDoc, careersDoc) {
    var all = api.items(jobsDoc.items, api.valid.job, 'jobs');
    var automatic = all.slice().sort(function (a, b) {
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || String(b.postedAt || '').localeCompare(String(a.postedAt || ''));
    });
    // Hand-picked in the Studio (careers.json), in the editors' order; otherwise featured first, then newest.
    var jobs = pickedOrder(automatic, careersDoc && careersDoc.topJobs).slice(0, LIMITS.topJobs);
    slots('top-jobs').forEach(function (ul) {
      // data-fundsae-limit: fewer rows (the home page shows three).
      var limit = parseInt(ul.getAttribute('data-fundsae-limit'), 10);
      fillList(ul, ':scope > li', limit > 0 ? jobs.slice(0, limit) : jobs, function (li, job) {
        var a = li.querySelector('a');
        a.querySelector('.tj-title').textContent = job.title;
        a.querySelector('.tj-co').textContent = [job.company, job.location].filter(Boolean).join(' · ');
        a.title = job.title + ' at ' + job.company;
        var page = jobPageHref(job);
        if (page) {
          a.href = page;
          a.removeAttribute('target');
          a.removeAttribute('rel');
        } else {
          api.setLink(a, job.url);
        }
      });
      Array.prototype.forEach.call(ul.querySelectorAll(':scope > li'), function (li, i) {
        var rank = li.querySelector('.tj-rank');
        if (rank) rank.textContent = String(i + 1);
      });
    });
  }

  /** ?employer=emp_... (from a Top Employers row) shows only that employer's roles. */
  function applyEmployerFilter(list, employers) {
    var id = new URLSearchParams(location.search).get('employer');
    if (!id || !/^emp_[a-f0-9]{16}$/.test(id)) return;
    var matches = 0;
    children(list, ':scope > [data-fundsae-row]').forEach(function (row) {
      if (row.getAttribute('data-employer') === id) {
        matches++;
        row.removeAttribute('data-fundsae-filtered');
      } else {
        row.setAttribute('data-fundsae-filtered', '');
        row.hidden = true;
      }
    });
    var employer = employers.filter(function (e) { return e.id === id; })[0];
    var name = employer ? employer.name : 'this employer';
    var note = document.createElement('p');
    note.setAttribute('role', 'status');
    note.style.cssText = 'margin: 12px 0 0; font-size: 14px; color: #34495E';
    note.textContent = matches
      ? 'Showing ' + matches + (matches === 1 ? ' role' : ' roles') + ' at ' + name + '. '
      : 'No open roles at ' + name + ' right now. ';
    var all = document.createElement('a');
    all.href = location.pathname + '#opportunities-title';
    all.textContent = 'Show all roles';
    note.appendChild(all);
    list.parentNode.insertBefore(note, list);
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
    var s = doc.slots || {};
    var pick = function (name) { return api.items(s[name], api.valid.sponsorItem, name + ' items'); };

    // Spotlight (home page): sponsored cards. The sponsor's name (the item's label, hidden when empty), the headline (title)
    // and "Sponsored" (kept from the page). A sponsor's own image wins; then the page's dummy picture for that sponsor id
    // (data-partner); then the dummy pictures in turn; then the sponsor's colours.
    slots('sponsor-platinum').forEach(function (box) {
      var dummies = children(box, ':scope > a > .fx-platinum-img');
      var pictures = dummies.map(function (n) { return n.style.backgroundImage; }).filter(Boolean);
      var byId = {};
      dummies.forEach(function (n) { if (n.dataset.partner && n.style.backgroundImage) byId[n.dataset.partner] = n.style.backgroundImage; });
      fillList(box, ':scope > a', pick('platinum'), function (a, item, i) {
        var sponsor = a.querySelector('.fx-platinum-sponsor');
        if (sponsor) {
          sponsor.textContent = item.label || '';
          sponsor.hidden = !item.label;
        }
        var name = a.querySelector('.fx-platinum-name') || a;
        name.textContent = item.title;
        a.setAttribute('aria-label', 'Sponsored: ' + (item.label ? item.label + ', ' : '') + item.title);
        var picture = a.querySelector('.fx-platinum-img') || a;
        var image = api.imageUrl(item.image);
        var from = api.hex(item.colorFrom);
        var to = api.hex(item.colorTo);
        if (image) picture.style.backgroundImage = 'url("' + image + '")';
        else if (Object.prototype.hasOwnProperty.call(byId, item.id)) picture.style.backgroundImage = byId[item.id];
        else if (pictures.length) picture.style.backgroundImage = pictures[i % pictures.length];
        else if (from && to) picture.style.background = 'linear-gradient(145deg, ' + from + ', ' + to + ')';
        sponsorLink(a, item);
      });
    });

    // Sponsored Posts (home): the sponsor's name ("Zoho:", the item's label), the logo (or initials tile), the
    // headline and " — message". The first eight show; the rest stay published for when earlier ones end.
    slots('sponsor-posts').forEach(function (list) {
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
    // as a sponsored link. Without a partner for that pillar, the page's invitation to become one stays.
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
    });

    slots('sponsor-companies').forEach(function (list) {
      fillList(list, ':scope > a', pick('professionalServices'), function (a, item) {
        logoBox(a.querySelector(':scope > div'), item, true);
        var lines = a.querySelectorAll(':scope > span > span');
        if (lines[0]) lines[0].textContent = item.title;
        if (lines[1]) lines[1].textContent = item.website || '';
        sponsorLink(a, item);
      });
    });

    slots('career-resources').forEach(function (list) {
      fillList(list, ':scope > a', pick('careerResources'), function (a, item) {
        logoBox(a.querySelector(':scope > div, .logo'), item, true);
        var label = a.querySelector('.label') || a.querySelector(':scope > span');
        if (label) label.textContent = item.title;
        // The kind of resource (Article, Guide, Career tip, External link), as a small label under the title.
        var kind = a.querySelector('.kind');
        if (item.resourceType) {
          if (!kind) {
            kind = document.createElement('small');
            kind.className = 'kind';
            kind.style.cssText = 'display:block;margin-top:2px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#5A6878';
            (label || a).appendChild(kind);
          }
          kind.textContent = item.resourceType;
        } else if (kind) {
          kind.remove();
        }
        sponsorLink(a, item);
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
  var HERO_PAGES = ['RealEstateNews.dc.html', 'Videos.dc.html', 'Events.dc.html', 'Careers.dc.html', 'PartnerWithUs.dc.html'];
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

  function renderHero(hero) {
    if (!hero || typeof hero !== 'object' || typeof hero.title !== 'string' || !hero.title) return;
    var style = hero.style === 'classic' || hero.style === 'minimal' ? hero.style : 'photo';
    slots('home-hero').forEach(function (box) {
      // Banner style (Sanity "Banner style"): Photo is the built-in look; Minimal is light; Classic is the teal banner.
      // The home page banner has no buttons in its markup, so heroButton finds none and shows nothing.
      box.classList.toggle('fx-hero--photo', style === 'photo');
      box.classList.toggle('fx-hero--minimal', style === 'minimal');
      var buttons = style !== 'classic';
      var one = heroButton(box.querySelector('.fx-hero-btn'), hero.buttonLabel, hero.buttonHref, buttons);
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
    renderGrants(doc.grants);
    renderBanners(doc.banners);
    renderSettings(doc.settings);
    renderWhosHiring(doc.whosHiring);
    renderFundTracker(doc.fundTracker);
    renderPartnerPage(doc.partnerPage);
    var s = doc.slots || {};
    renderTiers(api.items(s.advertiseTiers, api.valid.advertiseTier, 'Advertise packages'));
    renderPage(doc.pages && typeof doc.pages === 'object' ? doc.pages : {});
  }

  /* ---------------------------- Real Estate News page --------------------------- */
  // RealEstateNews.dc.html: three parallel columns (slot "news-column"). Each column lists the stories of the page
  // sections named in data-fundsae-sections (the Alternative column also carries Infrastructure), newest first: a lead
  // story with picture, summary and source, then headlines. Built with textContent only. COLUMN_STORIES show per
  // column; "Load more news" (data-fundsae-news-more) adds COLUMN_STORIES more to every column on the same page and
  // hides itself once nothing is left. The column's built-in headlines (data-ren-demo) are demo content: in demo mode
  // they follow the real stories, in live mode they go.

  var COLUMN_STORIES = 8;
  var newsColumns = { list: [], shown: COLUMN_STORIES, wired: false };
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
      return { headline: text('h3'), summary: text('.ren-sum'), meta: text('.ren-meta'), tag: text('.ren-tag'), href: '#', external: false, image: null };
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
    var h3 = document.createElement('h3');
    var a = document.createElement('a');
    columnLink(a, entry);
    h3.appendChild(a);
    art.appendChild(h3);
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

  /** Shows the first newsColumns.shown entries of one column (lead story first). */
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
    column.entries.slice(0, newsColumns.shown).forEach(function (entry, i) { list.appendChild(columnArticle(entry, i === 0)); });
  }

  /** Load more news: visible while any column has stories still hidden. */
  function updateNewsMore() {
    var more = document.querySelector('[data-fundsae-news-more]');
    if (!more) return;
    var left = newsColumns.list.some(function (c) { return c.entries.length > newsColumns.shown; });
    more.hidden = !left;
    if (!newsColumns.wired) {
      newsColumns.wired = true;
      more.addEventListener('click', function () {
        newsColumns.shown += COLUMN_STORIES;
        newsColumns.list.forEach(drawNewsColumn);
        updateNewsMore();
        var status = document.querySelector('[data-fundsae-news-more-status]');
        if (status) status.textContent = more.hidden ? 'All stories are shown.' : 'More stories loaded.';
      });
    }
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
    var column = { box: box, entries: entries };
    newsColumns.list.push(column);
    drawNewsColumn(column);
    updateNewsMore();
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
    renderHomeProgrammes(programmes, titles);
    renderFundingDirectory(programmes);
    slots('grants-programmes').forEach(function (list) {
      list.textContent = '';
      programmes.forEach(function (p) { list.appendChild(programmeCard(p, titles)); });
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

  /* ------------------------------ Reusable banners ----------------------------- */
  // content.json banners (edited in Sanity): the Finance Careers banner and the Grants & Funding card. Each fills the
  // banners already on the page (textContent; the photo only from an https address). Missing, hidden or outside its
  // dates (checked here, on the visitor's day in the UAE), the built-in banner stays.

  var BANNER_HREF = /^[A-Za-z]+\.dc\.html$/;

  function validBanner(b) {
    return !!b && typeof b.title === 'string' && b.title && typeof b.eyebrow === 'string' && (b.text === null || typeof b.text === 'string') &&
      (b.buttonHref === null || BANNER_HREF.test(b.buttonHref)) && (b.buttonLabel === null || typeof b.buttonLabel === 'string');
  }

  function bannerShowing(b) {
    var today = api.dubaiToday();
    return (!b.startDate || b.startDate <= today) && (!b.endDate || b.endDate >= today);
  }

  function fillBanner(slotName, b, parts) {
    if (!validBanner(b) || !bannerShowing(b)) return;
    slots(slotName).forEach(function (box) {
      var set = function (selector, value) {
        var el = selector && box.querySelector(selector);
        if (!el) return;
        if (value) { el.textContent = value; el.hidden = false; } else el.hidden = true;
      };
      set(parts.eyebrow, b.eyebrow);
      set(parts.title, b.title);
      if (parts.text) set(parts.text, b.text);
      var photo = api.imageUrl(b.image);
      var img = photo && box.querySelector(parts.image);
      if (img) { img.src = photo; img.alt = ''; }
      if (parts.button) {
        var button = box.querySelector(parts.button);
        if (button && b.buttonLabel && b.buttonHref) {
          button.textContent = b.buttonLabel;
          // A button that jumps within its own page (Careers: "#opportunities") keeps its place.
          if ((button.getAttribute('href') || '').charAt(0) !== '#') button.setAttribute('href', b.buttonHref);
        }
      }
      if (parts.cta && b.buttonLabel && b.buttonHref) {
        var cta = box.querySelector(parts.cta);
        if (cta) {
          cta.textContent = b.buttonLabel + ' ';
          var arrow = document.createElement('span');
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '\u2192';
          cta.appendChild(arrow);
        }
        box.setAttribute('href', b.buttonHref);
      }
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

  function renderBanners(banners) {
    if (!banners || typeof banners !== 'object') return;
    fillBanner('banner-careers', banners.careers, { eyebrow: '.fx-cb-eyebrow', title: '.fx-cb-title', text: '.fx-cb-sub', image: '.fx-cb-photo', button: '.fx-cb-btn:not(.fx-cb-btn--ghost)' });
    fillBanner('banner-grants', banners.grants, { eyebrow: '.gf-promo-eb', title: '.gf-promo-title', image: '.gf-promo-img', cta: '.gf-promo-cta' });
  }

  /* ------------------------------- Gulf Economy ------------------------------- */
  // Home page, "GCC Economy" at the end of Real Estate & Infrastructure: a box per country with the IMF's projected real
  // GDP growth and consumer prices (api/v1/economy.json). The boxes and the IMF credit are built with textContent; the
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
        var badge = document.createElement('span');
        badge.className = 'fx-econ-code';
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = item.code;
        name.appendChild(badge);
        name.appendChild(document.createTextNode(item.country));
        // A country whose newest figures are for another year says so.
        if (item.year !== doc.year) name.appendChild(document.createTextNode(' (' + item.year + ')'));
        var dl = document.createElement('dl');
        dl.appendChild(economyFigure('Real GDP', item.gdpGrowth, item.gdpGrowth < 0));
        dl.appendChild(economyFigure('Consumer prices', item.inflation, false));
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

  /* --------------------------- Home page: seven sections --------------------------- */
  // frontend_demo/this.html. Every filler builds with textContent only. Demo mode with no data keeps the page's
  // built-in content; live mode (or live news) replaces it, and hides a part that has nothing real to show.

  var HOME_PICK_TOPIC_PHOTOS = {
    'private-credit': 'img/pillars/pc-private-credit.jpg', 'venture-capital': 'img/pillars/pc-venture.jpg',
    'private-equity': 'img/pillars/pc-private-equity.jpg', 'family-offices': 'img/pillars/wealth-family-offices.jpg',
    'institutional-investors': 'img/pillars/funds-institutional.jpg', 'grants-funding': 'img/pillars/grants-programmes.jpg',
    'commercial-real-estate': 'img/re/com-01-offices.webp', infrastructure: 'img/re/alt-05-infra-funds.webp',
    'residential-real-estate': 'img/re/res-05-waterfront.webp'
  };
  var HOME_PICK_PILLAR_PHOTOS = {
    'real-estate': 'img/re/res-01-dubai-skyline.webp', funds: 'img/pillars/funds-asset-managers.jpg',
    'private-capital': 'img/pillars/pc-private-equity.jpg', 'business-funding': 'img/pillars/business-finance.jpg',
    wealth: 'img/pillars/wealth-management.jpg', markets: 'img/pillars/markets-economy.jpg'
  };
  var HOME_TOP_STORIES = 5;
  var HOME_LATEST_STEP = 6;
  var HOME_LATEST_MAX = 60;
  var homeNews = { stories: null, country: '', shown: HOME_LATEST_STEP, wired: false };
  // Latest news country tabs. UAE and Saudi Arabia come from the story's geography; every country also from the place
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

  function renderHomePick(box, story) {
    if (!story) { if (state.newsLive) box.hidden = true; return; }
    box.hidden = false;
    var title = box.querySelector('.hm-pick-title a');
    if (title) { title.textContent = story.headline; storyLink(title, story); }
    var media = box.querySelector('.hm-pick-media');
    if (media) {
      storyLink(media, story);
      var img = media.querySelector('img');
      var picture = api.imageUrl(story.imageUrl);
      var stock = HOME_PICK_TOPIC_PHOTOS[story.topic] || (story.topics || []).map(function (t) { return HOME_PICK_TOPIC_PHOTOS[t]; }).filter(Boolean)[0] || HOME_PICK_PILLAR_PHOTOS[story.pillar];
      if (img && picture) { img.src = picture; img.referrerPolicy = 'no-referrer'; }
      else if (img && stock) img.setAttribute('src', stock);
      var pill = media.querySelector('.hm-pill');
      if (pill) pill.textContent = storyTag(story);
    }
    var sum = box.querySelector('.hm-pick-sum');
    if (sum) { sum.textContent = story.summary ? truncate(story.summary, 220) : ''; sum.hidden = !story.summary; }
    var src = box.querySelector('.hm-pick-src');
    var when = COLUMN_DATE && !isNaN(Date.parse(story.publishedAt)) ? COLUMN_DATE.format(new Date(story.publishedAt)) : '';
    if (src) src.textContent = story.source + (when ? ' \u00b7 ' + when : '');
    var more = box.querySelector('.hm-more');
    if (more) { storyLink(more, story); more.setAttribute('aria-label', 'Read story: ' + story.headline); }
  }

  function renderHomeTopStories(list, stories) {
    list.textContent = '';
    if (!stories.length) { if (state.newsLive) list.closest('.hm-ts').hidden = true; return; }
    list.closest('.hm-ts').hidden = false;
    stories.forEach(function (story, i) {
      var li = document.createElement('li');
      var rank = document.createElement('span');
      rank.className = 'hm-rank';
      rank.setAttribute('aria-hidden', 'true');
      rank.textContent = String(i + 1);
      var div = document.createElement('div');
      var row = headlineRow(story, '');
      while (row.firstChild) div.appendChild(row.firstChild);
      li.appendChild(rank);
      li.appendChild(div);
      list.appendChild(li);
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

  /** Latest news: the country tabs filter the rows; "More news" shows six more. */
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

  /** 01: the Editor's selection, Top Stories (featured first, then newest) and Latest News (the rest, newest first). */
  function renderHomeNews(doc) {
    var stories = newestFirst(api.items(doc.items, api.valid.story, 'stories'));
    if (!stories.length && !state.newsLive) return;
    homeNews.stories = doc;
    var pick = homePick(stories);
    var rest = stories.filter(function (s) { return s !== pick; });
    var top = rest.filter(function (s) { return s.featured; }).concat(rest.filter(function (s) { return !s.featured; })).slice(0, HOME_TOP_STORIES);
    slots('home-editors-pick').forEach(function (box) { renderHomePick(box, pick); });
    slots('home-top-stories').forEach(function (list) { renderHomeTopStories(list, top); });
    var latest = rest.filter(function (s) { return top.indexOf(s) === -1; });
    slots('home-latest').forEach(function (box) { renderHomeLatest(box, latest); });
  }

  function loadSections(box) {
    return Promise.all(columnSections(box).map(function (id) {
      return load('news/sections/' + id + '.json', 'news').catch(function () { return null; });
    })).then(function (docs) { return newestFirst(api.items(mergeStoryDocs(docs).items, api.valid.story, 'stories')); });
  }

  /** "Also" tags: the story's other asset classes and capital types (two at most). */
  function alsoTags(p, story, own) {
    var labels = [].concat(story.assetClasses || [], story.capitalTypes || [])
      .map(function (c) { return c && typeof c.label === 'string' ? c.label : ''; })
      .filter(function (label, i, all) { return label && label.toLowerCase() !== own && all.indexOf(label) === i; })
      .slice(0, 2);
    p.textContent = labels.length ? 'Also ' : '';
    labels.forEach(function (label) {
      var span = document.createElement('span');
      span.textContent = label;
      p.appendChild(span);
      p.appendChild(document.createTextNode(' '));
    });
    p.hidden = !labels.length;
  }

  /** 02: one column per real estate section, UAE stories only: a lead story with a photo, then two headlines. */
  function renderHomeRealEstate(box) {
    return loadSections(box).then(function (all) {
      var stories = all.filter(function (s) { return regionOf(s) === 'News'; }).slice(0, 3);
      if (!stories.length) { if (state.newsLive) box.hidden = true; return; }
      var heading = box.querySelector('h3');
      var own = heading ? heading.textContent.trim().toLowerCase() : '';
      var lead = box.querySelector('.hm-re-lead');
      if (lead) {
        var story = stories[0];
        var a = lead.querySelector('h4 a');
        if (a) { a.textContent = truncate(story.headline, LIMITS.tileHeadline); a.title = story.headline; storyLink(a, story); }
        var media = lead.querySelector('.hm-re-media');
        if (media) {
          storyLink(media, story);
          var picture = api.imageUrl(story.imageUrl);
          var img = media.querySelector('img');
          if (picture && img) { img.src = picture; img.referrerPolicy = 'no-referrer'; }
        }
        var meta = lead.querySelector('.hm-meta');
        if (meta) storyMeta(meta, story, '');
        var also = lead.querySelector('.hm-also');
        if (also) alsoTags(also, story, own);
      }
      var list = box.querySelector('.hm-re-list');
      if (!list) return;
      var built = children(list, ':scope > li');
      list.textContent = '';
      stories.slice(1).forEach(function (s) { list.appendChild(headlineRow(s, '')); });
      // Demo mode keeps the built-in headlines under a short real list.
      if (!state.newsLive) built.slice(stories.length - 1).forEach(function (li) { list.appendChild(li); });
    });
  }

  /* 04 Find Funding: the figures and the fund table with its country tabs.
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

  function renderFundTracker(list) {
    var funds = list === null || list === undefined ? null : api.items(list, validTrackedFund, 'GCC Fund Tracker');
    if (funds) {
      funds = funds.slice().sort(function (a, b) { var x = fundUpdated(a); var y = fundUpdated(b); return x < y ? 1 : x > y ? -1 : 0; });
      fundList = list;
    }
    slots('fund-tracker').forEach(function (box) {
      bindFundTracker(box);
      // Live mode with no funds published hides the figures, the table and the intro line; Spotlight stays.
      var section = box.closest ? box.closest('.hm-sec') : null;
      var lead = section ? section.querySelector('.hm-fi-lead') : null;
      if (funds === null) {
        if (state.mode === 'live') box.hidden = true; else applyFundFilter(box);
        if (lead) lead.hidden = box.hidden;
        return;
      }
      box.hidden = !funds.length;
      if (lead) lead.hidden = box.hidden;
      fundFigures(box, funds);
      var rows = box.querySelector('[data-hm-tracker-rows]');
      if (!rows) return;
      rows.textContent = '';
      funds.forEach(function (f) { rows.appendChild(fundRow(f)); });
      applyFundFilter(box);
    });
  }

  /* 03 Business Grants & Funding: tabs by kind of funding (with counts) and six programme cards, featured first; the
     featured card is the large one. A tab shows the first six of that kind. Without programmes the built-in cards stay
     (demo) and the tabs filter them; live mode hides the cards. */
  var HOME_PROGRAMMES = 6;
  var homeGrants = { list: null, titles: {}, kind: '', wired: false };

  function homeProgrammeCard(p, titles, big) {
    var art = document.createElement('article');
    art.className = 'hm-gx-card' + (big ? ' hm-gx-card--feat' : '');
    art.setAttribute('data-kind', p.kind);
    var k = document.createElement('p');
    k.className = 'hm-gx-k hm-gx-k--' + p.kind;
    k.textContent = GRANT_KINDS[p.kind] + ' \u00b7 ' + GRANT_PLACES[p.place];
    if (p.featured) {
      k.appendChild(document.createTextNode(' \u00b7 '));
      var pick = document.createElement('span');
      pick.className = 'hm-gx-pick';
      pick.textContent = 'Featured';
      k.appendChild(pick);
    }
    var h3 = document.createElement('h3');
    h3.textContent = p.provider;
    var brief = document.createElement('p');
    brief.className = 'hm-gx-brief';
    brief.textContent = truncate(p.description, big ? 240 : 140);
    [k, h3, brief].forEach(function (el) { art.appendChild(el); });
    if (big) {
      // The large card: what the editor filled in (amount, who can apply), where, and the kind.
      var facts = document.createElement('div');
      facts.className = 'hm-gx-facts';
      var fact = function (term, value) {
        if (!value) return;
        var box = document.createElement('div');
        var t = document.createElement('span');
        t.textContent = term;
        var v = document.createElement('b');
        v.textContent = value;
        box.appendChild(t);
        box.appendChild(v);
        facts.appendChild(box);
      };
      fact('Amount', typeof p.amount === 'string' ? p.amount : '');
      fact('Who can apply', typeof p.eligibility === 'string' ? p.eligibility : '');
      fact('Available in', GRANT_PLACES[p.place]);
      fact('Type', GRANT_KINDS[p.kind]);
      art.appendChild(facts);
    }
    var tags = document.createElement('p');
    tags.className = 'hm-gx-tags';
    tags.textContent = p.types.map(function (t) { return titles[t]; }).filter(Boolean).join(' \u00b7 ');
    art.appendChild(tags);
    var foot = document.createElement('p');
    foot.className = 'hm-gx-foot';
    var more = document.createElement('a');
    more.className = 'hm-gx-more';
    more.href = 'FundingDirectory.dc.html#p-' + p.id;
    more.textContent = 'View details ';
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '\u2192';
    more.appendChild(arrow);
    foot.appendChild(more);
    if (big) {
      var apply = document.createElement('a');
      apply.className = 'hm-gx-apply';
      if (api.setLink(apply, p.url, { httpsOnly: true })) {
        apply.textContent = 'Apply \u2197';
        apply.setAttribute('aria-label', 'Apply: ' + p.provider + ' (opens the provider\'s site)');
        foot.appendChild(apply);
      }
    }
    art.appendChild(foot);
    return art;
  }

  /** Shows the cards for the chosen tab: from the programmes when published, else by hiding built-in cards. */
  function applyHomeGrants(box) {
    var grid = box.querySelector('[data-hm-gx-cards]');
    if (!grid) return;
    var kind = homeGrants.kind;
    children(box, 'button[data-hm-kind]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-hm-kind') === kind)); });
    if (!homeGrants.list) {
      children(grid, ':scope > [data-kind]').forEach(function (card) { card.hidden = !!kind && card.getAttribute('data-kind') !== kind; });
      return;
    }
    var list = homeGrants.list.filter(function (p) { return !kind || p.kind === kind; });
    var picked = list.filter(function (p) { return p.featured; }).concat(list.filter(function (p) { return !p.featured; })).slice(0, HOME_PROGRAMMES);
    grid.textContent = '';
    picked.forEach(function (p, i) { grid.appendChild(homeProgrammeCard(p, homeGrants.titles, i === 0 && p.featured)); });
  }

  function bindHomeGrants(box) {
    if (homeGrants.wired) return;
    homeGrants.wired = true;
    box.addEventListener('click', function (event) {
      var tab = event.target.closest ? event.target.closest('button[data-hm-kind]') : null;
      if (!tab) return;
      homeGrants.kind = tab.getAttribute('data-hm-kind');
      applyHomeGrants(box);
    });
  }

  function renderHomeProgrammes(programmes, titles) {
    slots('grants-directory').forEach(function (box) {
      bindHomeGrants(box);
      if (!programmes.length) { if (state.mode === 'live') box.hidden = true; return; }
      homeGrants.list = programmes;
      homeGrants.titles = titles;
      // Tab counts, and a tab with nothing in it is hidden.
      children(box, 'button[data-hm-kind]').forEach(function (b) {
        var k = b.getAttribute('data-hm-kind');
        var n = programmes.filter(function (p) { return !k || p.kind === k; }).length;
        var count = b.querySelector('.hm-tab-n');
        if (count) count.textContent = String(n);
        b.hidden = !n;
      });
      var all = box.querySelector('[data-hm-gx-all]');
      if (all) all.textContent = String(programmes.length);
      applyHomeGrants(box);
    });
  }

  /** The career band's number for one link; a link with nothing behind it is hidden. */
  function setHomeCount(key, n) {
    document.querySelectorAll('[data-hm-count="' + key + '"]').forEach(function (el) {
      el.textContent = String(n);
      var link = el.closest('a');
      if (link) link.hidden = !n;
    });
  }

  /* 07 Events: city tabs with counts (most events first), Date (month) and Industry filters; the next eight that match. */
  var HOME_EVENTS = 8;
  var monthNameFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  function homeEventRow(ev) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.className = 'hm-ev';
    if (!api.setLink(a, ev.url, { httpsOnly: true })) a.href = 'Events.dc.html';
    var when = eventDate(ev);
    var date = document.createElement('span');
    date.className = 'hm-ev-date';
    var day = document.createElement('b');
    day.textContent = when.day;
    date.appendChild(day);
    date.appendChild(document.createTextNode(when.month));
    var body = document.createElement('span');
    body.className = 'hm-ev-body';
    var title = document.createElement('strong');
    title.textContent = ev.title;
    var meta = document.createElement('span');
    meta.className = 'hm-meta';
    meta.textContent = [ev.city, ev.venue].filter(Boolean).join(' \u00b7 ');
    var tag = document.createElement('span');
    tag.className = 'hm-ev-tag';
    tag.textContent = PILLAR_SHORT[ev.pillar] || ev.eventType;
    var go = document.createElement('span');
    go.className = 'hm-ev-go';
    go.setAttribute('aria-hidden', 'true');
    go.textContent = '\u2192';
    body.appendChild(title);
    body.appendChild(meta);
    body.appendChild(tag);
    a.appendChild(date);
    a.appendChild(body);
    a.appendChild(go);
    li.appendChild(a);
    return li;
  }

  /** One city tab: its name (translated by i18n.js) and how many upcoming events it has. */
  function eventCityTab(city, n) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'hm-tab';
    b.setAttribute('data-hm-city', city);
    var name = document.createElement('span');
    name.textContent = city || 'All';
    var count = document.createElement('span');
    count.className = 'hm-ev-n';
    count.textContent = String(n);
    b.appendChild(name);
    b.appendChild(document.createTextNode(' '));
    b.appendChild(count);
    return b;
  }

  function renderHomeEvents(doc) {
    var today = api.dubaiToday();
    var upcoming = api.items(doc.items, api.valid.event, 'events').filter(function (ev) { return (ev.endDate || ev.startDate) >= today; });
    if (!upcoming.length && state.mode !== 'live') return;
    setHomeCount('events', upcoming.length);
    slots('home-events').forEach(function (box) {
      var list = box.querySelector('[data-hm-ev-list]');
      var tabs = box.querySelector('[data-hm-ev-cities]');
      if (!list || !tabs) return;
      var chosen = '';
      var perCity = {};
      upcoming.forEach(function (ev) { if (ev.city) perCity[ev.city] = (perCity[ev.city] || 0) + 1; });
      tabs.textContent = '';
      tabs.appendChild(eventCityTab('', upcoming.length));
      Object.keys(perCity).sort(function (a, b) { return perCity[b] - perCity[a] || a.localeCompare(b); })
        .forEach(function (city) { tabs.appendChild(eventCityTab(city, perCity[city])); });
      var selects = {};
      children(box, 'select[data-hm-ev]').forEach(function (s) { selects[s.getAttribute('data-hm-ev')] = s; });
      var keyOf = {
        month: function (ev) { return String(ev.startDate).slice(0, 7); },
        pillar: function (ev) { return PILLAR_SHORT[ev.pillar] ? ev.pillar : ''; }
      };
      var labelOf = {
        month: function (v) { return monthNameFmt.format(new Date(v + '-01T00:00:00Z')); },
        pillar: function (v) { return PILLAR_SHORT[v]; }
      };
      Object.keys(selects).forEach(function (key) {
        var select = selects[key];
        if (!keyOf[key]) return;
        children(select, 'option').slice(1).forEach(function (o) { o.remove(); });
        var seen = {};
        upcoming.map(keyOf[key]).forEach(function (v) {
          if (!v || seen[v]) return;
          seen[v] = true;
          var option = document.createElement('option');
          option.value = v;
          option.textContent = labelOf[key](v);
          select.appendChild(option);
        });
        select.disabled = Object.keys(seen).length < 2;
      });
      var draw = function () {
        children(tabs, 'button[data-hm-city]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-hm-city') === chosen)); });
        var rows = upcoming.filter(function (ev) {
          return (!chosen || ev.city === chosen) &&
            Object.keys(selects).every(function (key) { return !selects[key].value || keyOf[key](ev) === selects[key].value; });
        }).slice(0, HOME_EVENTS);
        list.textContent = '';
        if (!rows.length) list.appendChild(emptyRow(upcoming.length ? 'No events match. Try another filter.' : 'No upcoming events yet. Check back soon.'));
        rows.forEach(function (ev) { list.appendChild(homeEventRow(ev)); });
      };
      if (!box.__hmEvents) {
        box.__hmEvents = true;
        tabs.addEventListener('click', function (e) {
          var b = e.target.closest('button[data-hm-city]');
          if (!b) return;
          chosen = b.getAttribute('data-hm-city');
          draw();
        });
        Object.keys(selects).forEach(function (key) { selects[key].addEventListener('change', function () { draw(); }); });
      }
      draw();
    });
  }

  /* 05 Jobs & Internships, in the Studio's order, each role opening the employer's own page in a new tab: the first twenty
     jobs (two lists of ten) and the first ten graduate roles and internships. A role leaves the site the day after its
     endDate. */
  var WHOS_HIRING_SHOWN = 20;
  var EARLY_ROLES_SHOWN = 10;
  var EARLY_LABEL = { graduate: 'Graduate', internship: 'Internship' };

  function hiringRow(r) {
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
    firm.textContent = r.employer + ' ';
    var city = document.createElement('span');
    city.className = 'hm-wh-city';
    city.textContent = '\u00b7 ' + r.city;
    firm.appendChild(city);
    a.appendChild(role);
    a.appendChild(out);
    a.appendChild(firm);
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
    var fill = function (slot, count, shown, wanted) {
      slots(slot).forEach(function (box) {
        if (list === null || list === undefined) { if (state.mode === 'live') { box.hidden = true; setHomeCount(count, 0); } return; }
        var rows = api.items(list, api.valid.hiringRole, "Who's Hiring")
          .filter(function (r) { return wanted(r) && (!r.endDate || r.endDate >= today); })
          .map(hiringRow).filter(Boolean).slice(0, shown);
        box.hidden = !rows.length;
        setHomeCount(count, rows.length);
        var ul = box.querySelector('.hm-wh-list');
        if (!ul) return;
        ul.textContent = '';
        rows.forEach(function (li) { ul.appendChild(li); });
      });
    };
    fill('whos-hiring', 'roles', WHOS_HIRING_SHOWN, function (r) { return !EARLY_LABEL[r.level]; });
    fill('graduate-roles', 'graduates', EARLY_ROLES_SHOWN, function (r) { return !!EARLY_LABEL[r.level]; });
    // Nothing in either list: no section.
    var section = document.getElementById('jobs');
    if (section && hasSlot('whos-hiring')) section.hidden = slots('whos-hiring').concat(slots('graduate-roles')).every(function (box) { return box.hidden; });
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
    api.meta().then(function (meta) {
      state.mode = meta.mode === 'live' ? 'live' : 'demo';
      state.newsLive = state.mode === 'live' || meta.newsLive === true;
      document.documentElement.setAttribute('data-fundsae-connected', state.mode);
      renderDate();
      renderBadge();

      // careers.json: the Top Jobs picked in the Studio (missing on older data: automatic order).
      var careersDoc = (hasSlot('top-jobs') || hasSlot('top-hiring')) ? load('careers.json', 'careers').catch(function () { return null; }) : null;
      if (hasSlot('top-hiring')) {
        guard('Top hiring companies', Promise.all([load('employers.json', 'employers'), careersDoc]).then(function (docs) { renderTopHiring(docs[0], docs[1]); }));
      }
      if (hasSlot('roles') || hasSlot('top-jobs')) {
        guard('Roles', Promise.all([
          load('jobs.json', 'jobs'),
          load('employers.json', 'employers').catch(function () { return null; }),
          careersDoc
        ]).then(function (docs) { renderRoles(docs[0], docs[1]); renderTopJobs(docs[0], docs[2]); }));
      }
      if (hasSlot('events')) guard('Events', load('events.json', 'events').then(renderEvents));
      // Home page (this.html): 01 Top News, 02 Real Estate & Infrastructure and 07 Events.
      if (hasSlot('home-latest') || hasSlot('home-editors-pick') || hasSlot('home-top-stories')) guard('Home news', load('news.json', 'news').then(renderHomeNews));
      slots('home-re').forEach(function (box) { guard('Real estate column', renderHomeRealEstate(box)); });
      if (hasSlot('home-events')) guard('Home events', load('events.json', 'events').then(renderHomeEvents));
      slots('news-column').forEach(function (box) {
        var sections = columnSections(box);
        if (!sections.length) return;
        guard('Real estate news column', Promise.all(sections.map(function (id) { return load('news/sections/' + id + '.json', 'news'); }))
          .then(function (docs) { renderNewsColumn(box, docs); }));
      });
      if (hasSlot('economy')) {
        guard('Gulf economy figures', load('economy.json', 'economy').then(renderEconomy, function (err) { economyUnavailable(); throw err; }));
      }
      var sponsorSlots = ['sponsor-platinum', 'sponsor-posts', 'sponsor-companies', 'career-resources', 'pillar-partner'];
      if (sponsorSlots.some(hasSlot)) guard('Sponsors', load('sponsors.json', 'sponsors').then(function (doc) { renderSponsors(doc); }));
      if (hasSlot('advertise-tiers') || hasSlot('page-body') || hasSlot('home-hero') || hasSlot('grants-programmes') || hasSlot('funding-directory') || hasSlot('banner-careers') || hasSlot('banner-grants') || hasSlot('whos-hiring') || hasSlot('fund-tracker') || hasSlot('grants-directory') || hasSlot('partner-pitch') || document.querySelector('footer')) {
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
    if (fundList) renderFundTracker(fundList);
    else slots('fund-tracker').forEach(applyFundFilter);
    document.querySelectorAll('[data-fundsae-count]').forEach(function (node) {
      node.textContent = jobCount(Number(node.getAttribute('data-fundsae-count')));
    });
  });

  api.ready(run);
})();
