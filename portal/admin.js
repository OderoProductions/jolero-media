/* ============================================================
   JOLERO MEDIA PORTAL — admin.js

   Shared across every admin page. Each section renders only if its
   container exists on the current page, so pages compose whichever
   sections they need (dashboard, projects, clients, invoices,
   contracts, reviews, tasks) from one script.

   All reads/writes go through PortalStore — Phase 2 swaps that out.
   ============================================================ */

(function () {
  "use strict";

  var esc = PortalUtil.esc;
  var safeUrl = PortalUtil.safeUrl;
  var fmtDate = PortalUtil.fmtDate;
  var fmtMoney = PortalUtil.fmtMoney;
  var STATUSES = PortalStore.STATUSES;
  var TYPES = PortalStore.PROJECT_TYPES;

  var sortBy = "deadline";
  var sortAsc = true;

  function el(id) { return document.getElementById(id); }
  function on(id, evt, fn) { var e = el(id); if (e) e.addEventListener(evt, fn); }
  function todayISO() { return new Date().toISOString().slice(0, 10); }

  function statusBadge(status) {
    var idx = STATUSES.indexOf(status);
    var cls = status === "Delivered" ? "pbadge" : idx >= 4 ? "pbadge pbadge-solid" : idx >= 1 ? "pbadge pbadge-accent" : "pbadge";
    return '<span class="' + cls + '">' + esc(status) + "</span>";
  }

  /* ================= DASHBOARD ================= */

  /* ================= DASHBOARD PANELS =================
     This month at a glance, what's open, what's running. Same records as
     the Schedule, Tasks and Projects pages, read-only apart from ticking
     a task off, which is the one thing worth doing from here. */

  var MONTHS = ["January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December"];
  var DAYS = ["M", "T", "W", "T", "F", "S", "S"];

  function isoOf(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
      "-" + String(d.getDate()).padStart(2, "0");
  }
  function parseISO(iso) {
    var p = String(iso).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function daysFromToday(iso) {
    return Math.round((parseISO(iso) - parseISO(todayISO())) / 86400000);
  }
  function whenWord(iso) {
    var n = daysFromToday(iso);
    if (n === 0) return "Today";
    if (n === 1) return "Tomorrow";
    if (n === -1) return "Yesterday";
    if (n < 0) return Math.abs(n) + " days ago";
    if (n < 7) return "In " + n + " days";
    return fmtDate(iso);
  }
  function lastDayOf(e) {
    return e.endDate && e.endDate > e.date ? e.endDate : e.date;
  }

  /* A month of 42 cells, Monday first, each carrying the kinds of thing
     happening that day (an entry over several days marks every one). */
  function renderMiniCal(events) {
    var host = el("mini-cal");
    if (!host) return;
    var today = new Date();
    var view = { y: today.getFullYear(), m: today.getMonth() };
    var label = el("mc-month");
    if (label) label.textContent = MONTHS[view.m] + " " + view.y;

    var kinds = {};
    events.forEach(function (e) {
      for (var d = parseISO(e.date), end = parseISO(lastDayOf(e)); d <= end; d.setDate(d.getDate() + 1)) {
        var k = isoOf(d);
        if (!kinds[k]) kinds[k] = [];
        if (kinds[k].indexOf(e.kind) === -1) kinds[k].push(e.kind);
      }
    });

    var html = DAYS.map(function (d, i) {
      return '<span class="mc-head" aria-hidden="true" data-i="' + i + '">' + d + "</span>";
    }).join("");
    var first = new Date(view.y, view.m, 1);
    var cursor = new Date(view.y, view.m, 1 - ((first.getDay() + 6) % 7));
    for (var i = 0; i < 42; i++) {
      var iso = isoOf(cursor);
      var outside = cursor.getMonth() !== view.m;
      var mine = kinds[iso] || [];
      html += '<a class="mc-day' + (outside ? " is-outside" : "") +
        (iso === todayISO() ? " is-today" : "") + (mine.length ? " has-on" : "") +
        '" href="schedule.html?date=' + iso + '" aria-label="' + esc(fmtDate(iso)) +
        (mine.length ? ", " + mine.length + " on" : ", nothing on") + '">' +
        '<span class="mc-n">' + cursor.getDate() + "</span>" +
        '<span class="mc-dots">' + mine.slice(0, 3).map(function (k) {
          return '<i class="mc-dot k-' + k + '"></i>';
        }).join("") + "</span></a>";
      cursor.setDate(cursor.getDate() + 1);
    }
    host.innerHTML = html;
  }

  function renderNextUp(events) {
    var host = el("next-up");
    if (!host) return;
    var soon = events.filter(function (e) {
      return lastDayOf(e) >= todayISO() && !e.done;
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.time || "99:99") < (b.time || "99:99") ? -1 : 1;
    }).slice(0, 4);

    host.innerHTML = soon.length ? soon.map(function (e) {
      var multi = lastDayOf(e) !== e.date;
      // when and what kind on top, the title on its own line: the calendar
      // column is narrow, and a title is the thing worth reading
      return '<li class="nx k-' + e.kind + '">' +
        '<span class="nx-when">' + esc(e.date <= todayISO() && multi ? "On now" : whenWord(e.date)) +
        (e.time ? ' <b>' + esc(e.time) + "</b>" : "") + "</span>" +
        '<span class="nx-tag">' + esc(e.label || "") +
        (e.who ? " · " + esc(PortalUtil.whoInitials(e.who)) : "") + "</span>" +
        '<span class="nx-title">' + esc(e.title) + "</span></li>";
    }).join("") : '<li class="nx-empty">Nothing booked in. Enjoy it.</li>';
  }

  function renderMiniTasks(data) {
    var host = el("mini-tasks");
    if (!host) return;
    var all = data.tasks || [];
    var open = all.filter(function (t) { return !t.done; });
    var done = all.length - open.length;
    var bar = el("mt-bar");
    if (bar) {
      bar.firstElementChild.style.width = all.length ? (done / all.length * 100).toFixed(1) + "%" : "0%";
      bar.title = done + " of " + all.length + " done";
    }
    var overdue = open.filter(function (t) { return t.due && t.due < todayISO(); }).length;
    var meta = el("mt-meta");
    if (meta) {
      meta.textContent = open.length ? open.length + " open" + (overdue ? " · " + overdue + " overdue" : "") : "All done";
      meta.classList.toggle("is-accent", overdue > 0);
    }

    var projectTitle = {};
    data.projects.forEach(function (p) { projectTitle[p.id] = p.title; });
    var soonest = open.slice().sort(function (a, b) {
      return (a.due || "9999") < (b.due || "9999") ? -1 : 1;
    }).slice(0, 5);

    host.innerHTML = soonest.length ? soonest.map(function (t) {
      var late = t.due && t.due < todayISO();
      return '<li class="mtask' + (late ? " is-late" : "") + '">' +
        '<input type="checkbox" data-toggle-task="' + esc(t.id) + '" aria-label="Mark ' + esc(t.title) + ' done">' +
        '<span class="mtask-body"><span class="mtask-title">' + esc(t.title) + "</span>" +
        '<span class="mtask-meta">' + esc(t.type || "") +
        (t.who ? " · " + esc(t.who) : "") +
        (t.projectId && projectTitle[t.projectId] ? " · " + esc(projectTitle[t.projectId]) : "") +
        "</span></span>" +
        '<span class="mtask-due">' + esc(t.due ? whenWord(t.due) : "") + "</span></li>";
    }).join("") : '<li class="nx-empty">Nothing on the list.</li>';
  }

  function renderMiniProjects(data) {
    var host = el("mini-projects");
    if (!host) return;
    var clientName = {};
    data.clients.forEach(function (c) { clientName[c.id] = c.name; });
    var live = data.projects.filter(function (p) { return p.status !== "Delivered"; })
      .sort(function (a, b) {
        var av = a.deadline || a.shootDate || "9999", bv = b.deadline || b.shootDate || "9999";
        return av < bv ? -1 : av > bv ? 1 : 0;
      });
    var delivered = data.projects.length - live.length;
    var waiting = (data.briefs || []).filter(function (b) { return b.status === "requested"; }).length;
    var meta = el("mp-meta");
    if (meta) {
      meta.textContent = (live.length ? live.length + " running" : "Nothing running") +
        (delivered ? " · " + delivered + " delivered" : "") +
        (waiting ? " · " + waiting + " brief" + (waiting === 1 ? "" : "s") + " awaiting client" : "");
    }

    host.innerHTML = live.length ? live.slice(0, 6).map(function (p) {
      var at = STATUSES.indexOf(p.status);
      var late = p.deadline && p.deadline < todayISO();
      return '<a class="mproj" href="projects.html">' +
        '<span class="mproj-top"><span class="mproj-title">' + esc(p.title) + "</span>" +
        '<span class="mproj-status">' + esc(p.status) + "</span></span>" +
        '<span class="mproj-client">' + esc(clientName[p.clientId] || "") + "</span>" +
        '<span class="mproj-pips" title="' + esc(p.status) + '">' + STATUSES.map(function (s, i) {
          return '<i class="' + (i < at ? "is-done" : i === at ? "is-now" : "") + '"></i>';
        }).join("") + "</span>" +
        '<span class="mproj-dates">' +
        (p.shootDate ? "Shoot " + esc(whenWord(p.shootDate)) : "No shoot date") +
        (p.deadline ? ' <b class="' + (late ? "is-late" : "") + '">Due ' + esc(whenWord(p.deadline)) + "</b>" : "") +
        "</span></a>";
    }).join("") : '<p class="nx-empty">No projects on the go.</p>';
  }

  /* ---------- who to contact (CRM) ----------
     Follow ups that are due come first, then the next ones booked in,
     then people on the list nobody has messaged yet. */

  var CONTACT_STATUSES = (window.JOLERO_SEED || {}).contactStatuses || [];
  function contactDue(c) {
    return c.followUp && c.followUp <= todayISO() && c.status !== "Client" && c.status !== "Not now";
  }
  function igHandle(v) {
    v = String(v || "").trim();
    var m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})/i.exec(v) || /^@?([A-Za-z0-9._]{1,30})$/.exec(v);
    return m ? m[1].toLowerCase() : "";
  }

  // a website enquiry's priority, from the first line of its notes
  function contactPriName(c) {
    var m = /^Priority: (High|Medium|Low)\b/.exec(String(c.notes || ""));
    return m ? m[1] : "";
  }
  function contactPri(c) { return { High: 3, Medium: 2, Low: 1 }[contactPriName(c)] || 0; }

  function renderMiniCrm(contacts) {
    var host = el("mini-crm");
    if (!host) return;
    var active = contacts.filter(function (c) { return c.status !== "Client" && c.status !== "Not now"; });
    var due = active.filter(contactDue);
    var toContact = active.filter(function (c) { return c.status === "To contact"; });
    var talking = contacts.filter(function (c) { return c.status === "Replied" || c.status === "In talks"; });

    var meta = el("mcrm-meta");
    if (meta) {
      meta.textContent = due.length ? due.length + " follow up" + (due.length === 1 ? "" : "s") + " due"
        : contacts.length ? "Nothing due" : "No contacts yet";
      meta.classList.toggle("is-accent", due.length > 0);
    }
    if (el("dc-crm-v")) {
      el("dc-crm-v").textContent = due.length;
      el("dc-crm-v").parentNode.classList.toggle("accent", due.length > 0);
      el("dc-crm-s").textContent = "follow ups due · " + toContact.length + " to contact · " + talking.length + " talking";
    }

    // the pipeline as one bar, a segment per status
    var bar = el("mcrm-bar");
    if (bar) {
      bar.innerHTML = contacts.length ? CONTACT_STATUSES.map(function (s, i) {
        var n = contacts.filter(function (c) { return c.status === s; }).length;
        return n ? '<span class="s' + i + '" style="flex:' + n + '" title="' + esc(s) + ": " + n + '"></span>' : "";
      }).join("") : "";
      el("mcrm-key").innerHTML = CONTACT_STATUSES.map(function (s, i) {
        var n = contacts.filter(function (c) { return c.status === s; }).length;
        return n ? '<span><i class="s' + i + '"></i>' + esc(s) + " <b>" + n + "</b></span>" : "";
      }).join("");
    }

    var booked = active.filter(function (c) { return c.followUp && !contactDue(c); })
      .sort(function (a, b) { return a.followUp < b.followUp ? -1 : 1; });
    var fresh = toContact.filter(function (c) { return !c.followUp; });
    var list = due.sort(function (a, b) {
        return a.followUp < b.followUp ? -1 : a.followUp > b.followUp ? 1 : contactPri(b) - contactPri(a);
      })
      .concat(booked, fresh).slice(0, 6);

    host.innerHTML = list.length ? list.map(function (c) {
      var late = contactDue(c);
      var h = igHandle(c.instagram);
      var sub = [c.kind, c.sport, c.who].filter(Boolean).join(" · ");
      var pri = contactPriName(c);
      return '<li class="mcrm' + (late ? " is-late" : "") + '">' +
        '<a class="mcrm-body" href="crm.html"><span class="mcrm-name">' + esc(c.name) +
        (pri ? ' <span class="crm-pri crm-pri-' + pri.toLowerCase() + '">' + pri + "</span>" : "") + "</span>" +
        '<span class="mcrm-meta">' + esc(c.status) + (sub ? " · " + esc(sub) : "") + "</span></a>" +
        '<span class="mcrm-side">' +
        (h ? '<a class="mcrm-ig" href="https://www.instagram.com/' + esc(h) + '/" target="_blank" rel="noopener" aria-label="Open @' + esc(h) + ' on Instagram">@' + esc(h) + "</a>" : "") +
        '<span class="mcrm-when">' + esc(c.followUp ? (late ? "Due " : "") + whenWord(c.followUp) : "Not contacted") + "</span></span></li>";
    }).join("") : '<li class="nx-empty">Nobody waiting on a message.</li>';
  }

  /* ---------- galleries ----------
     Straight from the gallery worker, with this admin's sign-in. Kept for
     a minute so ticking a task off doesn't refetch them. */

  var GAL_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var GAL_API = GAL_LOCAL ? "http://localhost:8787" : "https://jolero-gallery.jolero-gallery-worker.workers.dev";
  var GAL_SITE = GAL_LOCAL ? location.origin + "/gallery/" : "https://joleromedia.com/gallery/";
  var galCache = null, galAt = 0;

  function galSlug(s) {
    var out = String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
    return out && out !== "file" ? out + "/" : "";
  }
  function galSize(n) {
    var u = ["B", "KB", "MB", "GB", "TB"], i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (i < 2 ? Math.round(n) : n.toFixed(1)) + " " + u[i];
  }

  async function loadGalleries() {
    if (galCache && Date.now() - galAt < 60000) return galCache;
    if (!window.PortalAuth || !PortalAuth.configured || !PortalAuth.configured()) return null;
    var t = await PortalAuth.getToken();
    if (!t) return null;
    var res = await fetch(GAL_API + "/admin/galleries", { headers: { authorization: "Bearer " + t }, referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    galCache = await res.json();
    galAt = Date.now();
    return galCache;
  }

  async function renderMiniGalleries() {
    var host = el("mini-galleries");
    if (!host) return;
    var all;
    try { all = await loadGalleries(); } catch (e) { all = null; }
    if (!all) {
      host.innerHTML = '<li class="nx-empty">Couldn\'t reach the galleries just now.</li>';
      if (el("dc-gal-s")) el("dc-gal-s").textContent = "Couldn't load";
      return;
    }
    var now = Date.now();
    var live = all.filter(function (g) {
      return !g.incomplete && !(g.expires && Date.parse(g.expires) <= now);
    }).sort(function (a, b) { return (b.created || "").localeCompare(a.created || ""); });
    var downloads = all.reduce(function (n, g) { return n + (g.downloads || 0); }, 0);
    var bytes = live.reduce(function (n, g) { return n + (g.bytes || 0); }, 0);

    if (el("mg-meta")) el("mg-meta").textContent = live.length + " live · " + downloads + " download" + (downloads === 1 ? "" : "s");
    if (el("dc-gal-v")) {
      el("dc-gal-v").textContent = live.length;
      el("dc-gal-s").textContent = "live · " + downloads + " downloads · " + galSize(bytes);
    }

    host.innerHTML = live.length ? live.slice(0, 5).map(function (g) {
      var href = GAL_SITE + "#" + galSlug(g.title) + g.id;
      var bits = [];
      if (g.photos) bits.push(g.photos + " photo" + (g.photos === 1 ? "" : "s"));
      if (g.videos) bits.push(g.videos + " video" + (g.videos === 1 ? "" : "s"));
      if (g.downloads) bits.push(g.downloads + " download" + (g.downloads === 1 ? "" : "s"));
      var until = g.expires ? "Until " + fmtDate(String(g.expires).slice(0, 10)) : "No expiry";
      return '<li class="mgal">' +
        '<a class="mgal-body" href="' + esc(href) + '" target="_blank" rel="noopener">' +
        '<span class="mgal-title">' + esc(g.title || "Untitled") + (g.locked ? ' <i class="mgal-lock">Locked</i>' : "") + "</span>" +
        '<span class="mgal-meta">' + esc(bits.join(" · ")) + "</span>" +
        '<span class="mgal-meta">' + esc(until) + "</span></a>" +
        '<button class="mgal-copy" type="button" data-copy-link="' + esc(href) + '">Copy link</button></li>';
    }).join("") : '<li class="nx-empty">No live galleries.</li>';
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy-link]");
    if (!b) return;
    var done = function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy link"; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copyLink).then(done, function () {});
  });

  async function renderDashPanels(data) {
    if (!el("mini-cal")) return;              // not the dashboard page
    var events = await PortalStore.getScheduleEvents();
    renderMiniCal(events);
    renderNextUp(events);
    renderMiniTasks(data);
    renderMiniProjects(data);
    var contacts = [];
    try { contacts = await PortalStore.getContacts(); } catch (e) {}
    renderMiniCrm(contacts || []);
    // then pull in anything new from the website's contact form
    try {
      var synced = await syncEnquiries(contacts || []);
      if (synced !== contacts) renderMiniCrm(synced);
    } catch (e) { /* the CRM still shows what it has */ }
    renderMiniGalleries();
  }

  function renderDashboard(data) {
    var host = el("dash-grid");
    if (!host) return;

    var openTasks = (data.tasks || []).filter(function (t) { return !t.done; });
    var overdueTasks = openTasks.filter(function (t) { return t.due && t.due < todayISO(); });
    var unpaid = data.invoices.filter(function (i) { return i.status === "unpaid"; });
    var unpaidTotal = unpaid.reduce(function (t, i) { return t + i.amount; }, 0);
    var paidTotal = data.invoices.filter(function (i) { return i.status === "paid"; })
      .reduce(function (t, i) { return t + i.amount; }, 0);
    var awaiting = (data.contracts || []).filter(function (c) { return c.status !== "signed"; });
    var live = data.projects.filter(function (p) { return p.status !== "Delivered"; });
    var briefsWaiting = (data.briefs || []).filter(function (b) { return b.status === "requested"; });

    var upcoming = []
      .concat((data.events || []).map(function (e) {
        var until = e.endDate && e.endDate > e.date ? e.endDate : "";
        // an entry over several days stays listed until its last day
        return { date: until && e.date < todayISO() ? todayISO() : e.date, until: until,
                 time: e.time || "", text: e.title + (e.who ? " (" + e.who + ")" : ""), tag: e.type };
      }))
      .concat(data.projects.filter(function (p) { return p.shootDate; }).map(function (p) {
        return { date: p.shootDate, time: "", text: p.title, tag: "Shoot" };
      }))
      .concat((data.posts || []).filter(function (po) { return po.status !== "Posted"; }).map(function (po) {
        return { date: po.date, time: po.time || "", text: po.title, tag: po.platform };
      }))
      .filter(function (x) { return x.date >= todayISO(); })
      .sort(function (a, b) { return a.date === b.date ? (a.time > b.time ? 1 : -1) : (a.date < b.date ? -1 : 1); })
      .slice(0, 4);

    var reviews = (data.testimonials || []);
    var avg = reviews.length
      ? (reviews.reduce(function (t, r) { return t + r.rating; }, 0) / reviews.length).toFixed(1)
      : null;

    function card(href, label, value, sub, accent) {
      return '<a class="dash-card" href="' + href + '">' +
        '<span class="dash-label">' + label + "</span>" +
        '<span class="dash-value' + (accent ? " accent" : "") + '">' + value + "</span>" +
        '<span class="dash-sub">' + sub + "</span></a>";
    }

    // Schedule, Tasks and Projects have their own panels below, in more
    // detail than a number could give; these are the rest of the business.
    host.innerHTML =
      card("invoices.html", "Accounting", fmtMoney(unpaidTotal),
        unpaid.length + " unpaid · " + fmtMoney(paidTotal) + " received" +
        (function () {
          // profit this tax year: paid invoices + income tx − expense tx
          var ty = taxYearOf(todayISO());
          var inc = 0, exp = 0;
          data.invoices.forEach(function (i) {
            if (i.status === "paid" && taxYearOf(i.paidDate || i.due) === ty) inc += i.amount;
          });
          (data.transactions || []).forEach(function (t) {
            if (taxYearOf(t.date) !== ty) return;
            if (t.kind === "income") inc += t.amount; else exp += t.amount;
          });
          return "<br>" + money2(inc - exp) + " profit · tax year " + ty;
        })(),
        unpaid.length > 0) +

      card("contracts.html", "Contracts", (data.contracts || []).length,
        awaiting.length ? awaiting.length + " awaiting signature" : "All signed",
        awaiting.length > 0) +

      card("clients.html", "Clients", data.clients.length, '<span id="dc-rev">Loading reviews</span>') +

      // filled in by renderDashPanels once contacts and galleries load
      card("crm.html", "CRM", '<span id="dc-crm-v">·</span>', '<span id="dc-crm-s">Loading</span>') +
      card("galleries.html", "Galleries", '<span id="dc-gal-v">·</span>', '<span id="dc-gal-s">Loading</span>');
  }

  /* ================= PROJECTS ================= */

  function renderOverview(data) {
    var host = el("overview");
    if (!host) return;
    host.innerHTML = STATUSES.map(function (s) {
      var n = data.projects.filter(function (p) { return p.status === s; }).length;
      return '<div class="stat"><span class="stat-label">' + esc(s) + '</span><span class="stat-value">' + n + "</span></div>";
    }).join("");
  }

  function renderBoard(data) {
    var host = document.querySelector("#board tbody");
    if (!host) return;

    var clientName = {};
    data.clients.forEach(function (c) { clientName[c.id] = c.name; });

    var rows = data.projects.slice().sort(function (a, b) {
      var av, bv;
      if (sortBy === "status") { av = STATUSES.indexOf(a.status); bv = STATUSES.indexOf(b.status); }
      else { av = a.deadline || "9999"; bv = b.deadline || "9999"; }
      if (av === bv) return (a.deadline || "9999") < (b.deadline || "9999") ? -1 : 1;
      return (av < bv ? -1 : 1) * (sortAsc ? 1 : -1);
    });

    host.innerHTML = rows.map(function (p) {
      return "<tr>" +
        '<td><button class="row-btn" type="button" data-project="' + esc(p.id) + '">' + esc(p.title) + "</button></td>" +
        "<td>" + esc(clientName[p.clientId] || "None") + "</td>" +
        "<td>" + esc(p.type) + "</td>" +
        "<td>" + statusBadge(p.status) + "</td>" +
        "<td>" + fmtDate(p.shootDate) + "</td>" +
        "<td>" + fmtDate(p.deadline) + "</td>" +
        "</tr>";
    }).join("");
    if (el("board-count")) el("board-count").textContent = "(" + rows.length + ")";

    document.querySelectorAll(".sort-btn").forEach(function (btn) {
      var active = btn.dataset.sort === sortBy;
      btn.classList.toggle("is-sorted", active);
      btn.classList.toggle("asc", active && sortAsc);
    });
  }

  /* ================= CLIENTS ================= */

  function renderClients(data) {
    var host = el("clients");
    if (!host) return;

    host.innerHTML = data.clients.map(function (c) {
      var projects = data.projects.filter(function (p) { return p.clientId === c.id; });
      var invoices = data.invoices.filter(function (i) { return i.clientId === c.id; });
      var contracts = (data.contracts || []).filter(function (ct) { return ct.clientId === c.id; });

      var plines = projects.map(function (p) {
        return '<div class="line-item"><button class="row-btn" type="button" data-project="' + esc(p.id) + '">' +
          esc(p.title) + "</button>" + statusBadge(p.status) + "<span>due " + fmtDate(p.deadline) + "</span></div>";
      }).join("") || '<p class="empty-note">No projects yet.</p>';

      var ilines = invoices.map(function (i) {
        return '<div class="line-item"><strong>' + esc(i.number) + "</strong><span>" + fmtMoney(i.amount) + "</span>" +
          (i.status === "paid" ? '<span class="pbadge">Paid</span>' : '<span class="pbadge pbadge-solid">Unpaid</span>') +
          "<span>due " + fmtDate(i.due) + "</span></div>";
      }).join("") || '<p class="empty-note">No invoices yet.</p>';

      var ctlines = contracts.map(function (ct) {
        return '<div class="line-item"><strong>' + esc(ct.title) + "</strong>" +
          (ct.status === "signed"
            ? '<span class="pbadge">Signed ' + fmtDate(ct.signedDate) + "</span>"
            : '<span class="pbadge pbadge-accent">Awaiting signature</span>') + "</div>";
      }).join("");

      return '<article class="panel client-block">' +
        '<div class="client-block-head"><h3>' + esc(c.name) + '</h3><span class="project-type">' + esc(c.kind) + "</span>" +
        '<a class="btn btn-ghost btn-mini view-as" href="../index.html?client=' + encodeURIComponent(c.id) +
        '" target="_blank" rel="noopener">See their view</a></div>' +
        '<p class="client-contact">' + esc(c.contactName) + (c.email ? " · " + esc(c.email) : "") + (c.phone ? " · " + esc(c.phone) : "") + "</p>" +
        '<div class="client-lines">' + plines + "</div>" +
        '<div class="client-lines">' + ilines + "</div>" +
        (ctlines ? '<div class="client-lines">' + ctlines + "</div>" : "") +
        "</article>";
    }).join("");
  }

  /* ================= ACCOUNTING ================= */

  function renderInvoices(data) {
    var host = document.querySelector("#invoice-table tbody");
    if (!host) return;

    var clientName = {};
    data.clients.forEach(function (c) { clientName[c.id] = c.name; });

    var rows = data.invoices.slice().sort(function (a, b) { return a.due < b.due ? 1 : -1; });

    host.innerHTML = rows.map(function (i) {
      var overdue = i.status === "unpaid" && i.due < todayISO();
      return "<tr>" +
        "<td>" + esc(i.number) + "</td>" +
        "<td>" + esc(clientName[i.clientId] || "None") + "</td>" +
        "<td>" + fmtDate(i.issued) + "</td>" +
        '<td class="' + (overdue ? "num overdue-cell" : "num") + '">' + fmtDate(i.due) +
        (overdue ? " ⚠" : "") + "</td>" +
        '<td class="num">' + fmtMoney(i.amount) + "</td>" +
        "<td>" + (i.status === "paid"
          ? '<span class="pbadge">Paid</span>'
          : '<span class="pbadge pbadge-solid">Unpaid</span>') + "</td>" +
        '<td><button class="row-btn" type="button" data-toggle-invoice="' + esc(i.id) + '">' +
        (i.status === "paid" ? "Mark unpaid" : "Mark paid") + "</button> " +
        '<button class="row-btn" type="button" data-invoice-pdf="' + esc(i.id) +
        '" aria-label="Download PDF of invoice ' + esc(i.number) + '">PDF</button> ' +
        '<button class="row-btn" type="button" data-invoice-email="' + esc(i.id) +
        '" aria-label="Email invoice ' + esc(i.number) + ' to the client">Email</button></td>' +
        "</tr>";
    }).join("") || '<tr><td colspan="7" class="empty-note">No invoices yet.</td></tr>';

    var unpaid = data.invoices.filter(function (i) { return i.status === "unpaid"; });
    var overdue = unpaid.filter(function (i) { return i.due < todayISO(); });
    var totals = el("invoice-totals");
    if (totals) {
      totals.innerHTML =
        '<div class="stat"><span class="stat-label">Outstanding</span><span class="stat-value accent">' +
        fmtMoney(unpaid.reduce(function (t, i) { return t + i.amount; }, 0)) +
        '</span><span class="stat-sub">' + unpaid.length + " unpaid</span></div>" +
        '<div class="stat"><span class="stat-label">Overdue</span><span class="stat-value' +
        (overdue.length ? " accent" : "") + '">' +
        fmtMoney(overdue.reduce(function (t, i) { return t + i.amount; }, 0)) +
        '</span><span class="stat-sub">' + overdue.length + " invoice(s)</span></div>" +
        '<div class="stat"><span class="stat-label">Received</span><span class="stat-value">' +
        fmtMoney(data.invoices.filter(function (i) { return i.status === "paid"; })
          .reduce(function (t, i) { return t + i.amount; }, 0)) +
        '</span><span class="stat-sub">all time</span></div>';
    }
  }

  /* ================= INCOME & EXPENSE LEDGER ================= */

  var taxYearFilter = "all";
  var pendingImport = [];

  function money2(n) {
    return "£" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // UK tax year: 6 April – 5 April. "2026/27" starts 2026-04-06.
  function taxYearOf(dateISO) {
    if (!dateISO) return "Not set";
    var y = Number(dateISO.slice(0, 4));
    var start = y + "-04-06";
    return dateISO >= start
      ? y + "/" + String(y + 1).slice(2)
      : (y - 1) + "/" + String(y).slice(2);
  }

  async function renderLedger() {
    var tbody = document.querySelector("#ledger-table tbody");
    if (!tbody) return;

    var rows = await PortalStore.getLedger();

    // Tax-year dropdown (keep the current pick across re-renders)
    var years = [];
    rows.forEach(function (r) {
      var ty = taxYearOf(r.date);
      if (years.indexOf(ty) === -1) years.push(ty);
    });
    years.sort().reverse();
    var sel = el("tax-year");
    sel.innerHTML = '<option value="all">All</option>' + years.map(function (y) {
      return '<option value="' + y + '">' + y + "</option>";
    }).join("");
    if (taxYearFilter !== "all" && years.indexOf(taxYearFilter) === -1) taxYearFilter = "all";
    sel.value = taxYearFilter;

    var visible = rows.filter(function (r) {
      return taxYearFilter === "all" || taxYearOf(r.date) === taxYearFilter;
    });

    tbody.innerHTML = visible.map(function (r) {
      var amount = r.kind === "expense"
        ? '<span class="tx-out">−' + money2(r.amount) + "</span>"
        : '<span class="tx-in">+' + money2(r.amount) + "</span>";
      var action = r.source === "invoice"
        ? '<span class="t-meta">invoice</span>'
        : '<button class="row-btn" type="button" data-edit-tx="' + esc(r.id) + '">Edit</button>';
      return "<tr>" +
        "<td>" + fmtDate(r.date) + "</td>" +
        "<td>" + esc(r.description) + "</td>" +
        "<td>" + esc(r.category) + "</td>" +
        "<td>" + esc(r.client || "None") + "</td>" +
        '<td class="num">' + amount + "</td>" +
        "<td>" + action + "</td>" +
        "</tr>";
    }).join("") || '<tr><td colspan="6" class="empty-note">Nothing recorded yet.</td></tr>';

    var income = visible.filter(function (r) { return r.kind === "income"; })
      .reduce(function (t, r) { return t + r.amount; }, 0);
    var expenses = visible.filter(function (r) { return r.kind === "expense"; })
      .reduce(function (t, r) { return t + r.amount; }, 0);
    var profit = income - expenses;

    renderMonthly(visible);

    el("ledger-totals").innerHTML =
      '<div class="stat"><span class="stat-label">Income</span><span class="stat-value">' +
      money2(income) + '</span><span class="stat-sub">' +
      (taxYearFilter === "all" ? "all time" : "tax year " + taxYearFilter) + "</span></div>" +
      '<div class="stat"><span class="stat-label">Expenses</span><span class="stat-value">' +
      money2(expenses) + '</span><span class="stat-sub">' +
      visible.filter(function (r) { return r.kind === "expense"; }).length + " entries</span></div>" +
      '<div class="stat"><span class="stat-label">Profit</span><span class="stat-value' +
      (profit < 0 ? " accent" : "") + '">' + money2(profit) +
      '</span><span class="stat-sub">income minus expenses</span></div>';
  }

  // Month-by-month: income vs expense bars + profit, oldest first so the
  // trend reads left-to-right like a season.
  function renderMonthly(rows) {
    var panel = el("monthly-panel");
    if (!panel) return;

    var months = {};
    rows.forEach(function (r) {
      var key = r.date.slice(0, 7);                     // YYYY-MM
      if (!months[key]) months[key] = { income: 0, expense: 0 };
      months[key][r.kind === "income" ? "income" : "expense"] += r.amount;
    });

    var keys = Object.keys(months).sort();
    panel.hidden = keys.length === 0;
    if (!keys.length) return;

    var max = 0;
    keys.forEach(function (k) {
      max = Math.max(max, months[k].income, months[k].expense);
    });

    var bestKey = null, bestProfit = -Infinity;
    keys.forEach(function (k) {
      var profit = months[k].income - months[k].expense;
      if (profit > bestProfit) { bestProfit = profit; bestKey = k; }
    });

    var MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    el("monthly-breakdown").innerHTML = keys.map(function (k) {
      var m = months[k];
      var profit = m.income - m.expense;
      var label = MN[Number(k.slice(5, 7)) - 1] + " " + k.slice(0, 4);
      return '<div class="month-row">' +
        '<span class="month-name">' + label +
        (keys.length > 1 && k === bestKey ? ' <span class="pbadge">Best</span>' : "") + "</span>" +
        '<div class="month-bars" aria-hidden="true">' +
        '<div class="mbar mbar-in" style="width:' + (max ? (m.income / max * 100).toFixed(1) : 0) + '%"></div>' +
        '<div class="mbar mbar-out" style="width:' + (max ? (m.expense / max * 100).toFixed(1) : 0) + '%"></div>' +
        "</div>" +
        '<div class="month-nums">' +
        '<span class="m-in">+' + money2(m.income) + "</span>" +
        '<span class="m-out">−' + money2(m.expense) + "</span>" +
        '<strong class="m-profit' + (profit < 0 ? " is-loss" : "") + '">' + money2(profit) + "</strong>" +
        "</div></div>";
    }).join("");
  }

  /* ---- CSV: parse, import, export ---- */

  function parseCSV(text) {
    var rows = [], row = [], field = "", inQ = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQ = false;
        } else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else field += ch;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  // Accepts YYYY-MM-DD or DD/MM/YYYY (UK day-first)
  function normDate(s) {
    s = String(s).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (m) {
      return m[3] + "-" + String(m[2]).padStart(2, "0") + "-" + String(m[1]).padStart(2, "0");
    }
    return null;
  }

  function mapCsv(rows) {
    if (!rows.length) return { rows: [], bad: 0 };
    var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
    function col(names) {
      for (var i = 0; i < head.length; i++) {
        if (names.indexOf(head[i]) !== -1) return i;
      }
      return -1;
    }
    var cDate = col(["date", "transaction date", "when"]);
    var cDesc = col(["description", "desc", "details", "item", "narrative", "memo"]);
    var cAmount = col(["amount", "value", "total", "amount (£)", "gbp"]);
    var cKind = col(["type", "kind", "in/out", "direction"]);
    var cCat = col(["category", "cat"]);
    if (cDate === -1 || cAmount === -1) return { error: "Couldn't find Date and Amount columns in the header row." };

    var out = [], bad = 0;
    rows.slice(1).forEach(function (r) {
      var date = normDate(r[cDate]);
      var amount = parseFloat(String(r[cAmount]).replace(/[£,\s]/g, ""));
      if (!date || isNaN(amount) || amount === 0) { bad++; return; }
      var kind;
      if (cKind !== -1 && r[cKind]) {
        var k = String(r[cKind]).trim().toLowerCase();
        kind = (k.indexOf("in") === 0 || k === "credit") ? "income" : "expense";
      } else {
        kind = amount < 0 ? "expense" : "income";
      }
      out.push({
        date: date,
        description: cDesc !== -1 ? String(r[cDesc]).trim() : "Imported entry",
        amount: Math.abs(amount),
        kind: kind,
        category: cCat !== -1 && r[cCat] ? String(r[cCat]).trim() : (kind === "income" ? "Other income" : "Other expense")
      });
    });
    return { rows: out, bad: bad };
  }

  function ledgerCsv(rows) {
    function cell(v) {
      v = String(v == null ? "" : v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    var lines = ["Date,Tax year,Type,Category,Description,Client,Source,Amount"];
    rows.forEach(function (r) {
      lines.push([r.date, taxYearOf(r.date), r.kind, r.category, r.description,
        r.client, r.source, (r.kind === "expense" ? "-" : "") + r.amount.toFixed(2)
      ].map(cell).join(","));
    });
    return lines.join("\r\n");
  }

  /* ================= CONTRACTS ================= */

  function renderContracts(data) {
    var host = el("contracts-list");
    if (!host) return;

    var clientName = {};
    data.clients.forEach(function (c) { clientName[c.id] = c.name; });

    var items = (data.contracts || []).slice().sort(function (a, b) {
      return a.status === b.status ? 0 : a.status === "signed" ? 1 : -1;
    });

    host.innerHTML = items.map(function (ct) {
      return '<article class="panel contract-row">' +
        '<span class="contract-title">' + esc(ct.title) + "</span>" +
        '<span class="contract-sub">' + esc(clientName[ct.clientId] || "None") + " · sent " + fmtDate(ct.sentDate) + "</span>" +
        (ct.status === "signed"
          ? '<span class="pbadge">Signed by ' + esc(ct.signerName) + " · " + fmtDate(ct.signedDate) + "</span>" +
            '<button class="btn btn-ghost btn-mini" type="button" data-contract-pdf="' + esc(ct.id) + '">Download PDF</button>'
          : '<span class="pbadge pbadge-accent">Awaiting signature</span>') +
        "</article>";
    }).join("") || '<p class="empty-note">No contracts yet. Send one below.</p>';

    if (el("contracts-count")) {
      var waiting = items.filter(function (c) { return c.status !== "signed"; }).length;
      el("contracts-count").textContent = waiting ? "(" + waiting + " awaiting)" : "";
    }
  }

  /* ================= ENQUIRIES → CRM =================
     Every message sent through the website's contact form is kept by the
     gallery worker. When an admin opens the dashboard or the CRM, any new
     ones are added to the CRM as "To contact", due today, with a priority
     worked out from the budget, what they're after and who they are:
       budget    £1,000+ 3 · £500 to £1,000 2 · £250 to £500 1 · not sure 1 · under £250 0
       scope     ongoing monthly content +2 · event coverage +1
       who       club or team, brand or gym +1
       4 or more High · 2 to 3 Medium · 0 to 1 Low
     The priority is the first line of the contact's notes, which the CRM
     reads to rank people. Each enquiry is added once (its time is its
     reference), and someone already in the CRM by email gets the new
     enquiry on top of their notes instead of a second row. */

  var ENQ_KIND = {
    "athlete": "Athlete", "academy": "Athlete", "semi-pro": "Athlete", "professional": "Athlete",
    "club or team": "Team or club", "brand or gym": "Brand", "brand": "Brand",
    "coach or pt": "Coach", "other": "Other"
  };

  function enquiryPriority(e) {
    var budget = String(e.budget || "").toLowerCase();
    var looking = String(e.looking_for || "").toLowerCase();
    var who = String(e.level || "").toLowerCase();
    var score = /1,000\+|1000\+/.test(budget) ? 3
      : /500 to £?1,000/.test(budget) ? 2
      : /250 to £?500/.test(budget) ? 1
      : /under/.test(budget) ? 0
      : /150 to £?300|300 to £?500/.test(budget) ? 1      // the old form's ranges
      : /500\+/.test(budget) ? 2
      : 1;                                                  // not sure yet, or left blank
    if (/ongoing|monthly/.test(looking)) score += 2;
    else if (/event/.test(looking)) score += 1;
    if (/club|team|brand|gym/.test(who)) score += 1;
    return score >= 4 ? "High" : score >= 2 ? "Medium" : "Low";
  }

  function enquiryNotes(e, level) {
    var when = e.at ? new Date(e.at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    var lines = ["Priority: " + level + " (website enquiry)"];
    if (e.level) lines.push("Who: " + e.level);
    if (e.looking_for) lines.push("Looking for: " + e.looking_for);
    lines.push("Budget: " + (e.budget || "Not given"));
    if (e.goal) lines.push("Wants to: " + e.goal);
    if (e.club) lines.push("Club: " + e.club);
    if (e.start) lines.push("Start: " + e.start);
    if (e.message) lines.push("Message: " + e.message);
    lines.push("Enquiry " + when + " (ref " + e.at + ")");
    return lines.join("\n");
  }

  var enqRun = null;
  function syncEnquiries(contacts) {
    if (!enqRun) enqRun = (async function () {
      if (!window.PortalAuth || !PortalAuth.configured || !PortalAuth.configured()) return contacts;
      var t = await PortalAuth.getToken();
      if (!t) return contacts;
      var res = await fetch(GAL_API + "/admin/enquiries", { headers: { authorization: "Bearer " + t }, referrerPolicy: "no-referrer" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var list = await res.json();
      var seen = contacts.map(function (c) { return c.notes || ""; }).join("\n");
      var byEmail = {};
      contacts.forEach(function (c) { if (c.email) byEmail[String(c.email).trim().toLowerCase()] = c; });
      var added = 0;
      for (var i = list.length - 1; i >= 0; i--) {         // oldest first
        var e = list[i];
        if (!e || !e.at || !e.name || seen.indexOf("ref " + e.at + ")") !== -1) continue;
        var level = enquiryPriority(e);
        var block = enquiryNotes(e, level);
        var email = String(e.email || "").trim();
        var known = email && byEmail[email.toLowerCase()];
        if (known) {
          await PortalStore.updateContact(known.id, {
            notes: block + (known.notes ? "\n\n" + known.notes : ""),
            followUp: known.followUp || todayISO()
          });
        } else {
          var made = await PortalStore.addContact({
            name: String(e.name).slice(0, 120),
            email: email,
            instagram: e.instagram || "",
            sport: e.sport || "",
            kind: ENQ_KIND[String(e.level || "").toLowerCase()] || "",
            relationship: "New",
            status: "To contact",
            followUp: todayISO(),
            source: "Website enquiry",
            notes: block
          });
          if (made && made.email) byEmail[made.email.toLowerCase()] = made;
        }
        seen += "\n" + block;
        added++;
      }
      return added ? await PortalStore.getContacts() : contacts;
    })().finally(function () { enqRun = null; });
    return enqRun;
  }

  window.JoleroEnquiries = { sync: syncEnquiries, priority: enquiryPriority };

  /* ================= REVIEWS ================= */

  /* Reviews come from two places: the portal (a client reviewing a
     delivered project) and the form at the foot of every gallery, which
     the gallery worker keeps. Both show here, newest first. */
  var galReviews = null, galReviewsAt = 0;
  async function loadGalleryReviews() {
    if (galReviews && Date.now() - galReviewsAt < 60000) return galReviews;
    if (!window.PortalAuth || !PortalAuth.configured || !PortalAuth.configured()) return [];
    var t = await PortalAuth.getToken();
    if (!t) return [];
    var res = await fetch(GAL_API + "/admin/reviews", { headers: { authorization: "Bearer " + t }, referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    galReviews = await res.json();
    galReviewsAt = Date.now();
    return galReviews;
  }

  function allReviews(data, fromGalleries) {
    var clientName = {}, projectTitle = {};
    data.clients.forEach(function (c) { clientName[c.id] = c.name; });
    data.projects.forEach(function (p) { projectTitle[p.id] = p.title; });
    var portal = (data.testimonials || []).map(function (t) {
      return { stars: Number(t.rating) || 0, who: clientName[t.clientId] || "None", what: projectTitle[t.projectId] || "",
               quote: t.quote || "", date: String(t.date || "").slice(0, 10), pub: !!t.allowPublic, where: "Portal" };
    });
    var gal = (fromGalleries || []).map(function (r) {
      return { stars: Number(r.stars) || 0, who: r.name || r.title || "Gallery visitor", what: r.title ? "Gallery: " + r.title : "Gallery",
               quote: r.text || "", date: String(r.at || "").slice(0, 10), pub: !!r.consent, where: "Gallery" };
    });
    return portal.concat(gal).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  function drawTestimonials(items) {
    var host = el("testimonials");
    if (!host) return;
    var star = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.6-5.2 4.6 1.5 6.7L12 16.9 5.9 20.2l1.5-6.7L2.2 8.9l6.9-.6z"/></svg>';
    host.innerHTML = items.map(function (t) {
      var n = Math.max(0, Math.min(5, t.stars));
      return '<article class="panel client-block">' +
        '<div class="client-block-head"><span class="star-display" aria-label="' + n +
        ' out of 5">' + star.repeat(n) + "</span><h3>" + esc(t.who) + "</h3>" +
        '<span class="project-type">' + esc(t.what) + "</span></div>" +
        (t.quote ? '<p class="testimonial-quote">&ldquo;' + esc(t.quote) + "&rdquo;</p>" : "") +
        '<p class="testimonial-meta">' + fmtDate(t.date) + " · " +
        (t.pub ? "OK to use publicly" : "Private, not for public use") + " · left on the " + esc(t.where.toLowerCase()) + "</p>" +
        "</article>";
    }).join("") || '<p class="empty-note">No reviews yet. Clients can leave one at the foot of their gallery, and delivered projects prompt them in the portal.</p>';
    if (el("reviews-count")) el("reviews-count").textContent = items.length ? "(" + items.length + ")" : "";
  }

  function reviewSummary(items) {
    if (!items.length) return "No reviews yet";
    var avg = (items.reduce(function (t, r) { return t + r.stars; }, 0) / items.length).toFixed(1);
    return items.length + (items.length === 1 ? " review · " : " reviews · ") + avg + "★ average";
  }

  function renderTestimonials(data) {
    var wantList = !!el("testimonials"), wantCard = !!el("dc-rev");
    if (!wantList && !wantCard) return;
    var now = allReviews(data, galReviews);
    if (wantList) drawTestimonials(now);
    if (wantCard) el("dc-rev").textContent = reviewSummary(now);
    loadGalleryReviews().then(function (g) {
      var full = allReviews(data, g);
      if (wantList) drawTestimonials(full);
      if (wantCard && el("dc-rev")) el("dc-rev").textContent = reviewSummary(full);
    }, function () { /* the portal reviews still show */ });
  }

  /* ================= TASKS ================= */

  function renderTasks(data) {
    var host = el("task-list");
    if (!host) return;

    var projectTitle = {};
    data.projects.forEach(function (p) { projectTitle[p.id] = p.title; });

    var tasks = (data.tasks || []).slice().sort(function (a, b) {
      return (a.due || "9999") < (b.due || "9999") ? -1 : 1;
    });
    var open = tasks.filter(function (t) { return !t.done; });
    var done = tasks.filter(function (t) { return t.done; });

    function row(t) {
      var overdue = !t.done && t.due && t.due < todayISO();
      return '<div class="task-row' + (t.done ? " is-done" : "") + '">' +
        '<input type="checkbox" ' + (t.done ? "checked" : "") +
        ' data-toggle-task="' + esc(t.id) + '" aria-label="Mark ' + esc(t.title) + '">' +
        "<div><button class='row-btn t-title' type='button' data-edit-task='" + esc(t.id) + "'>" +
        esc(t.title) + "</button>" +
        '<div class="t-meta">' + esc(t.type) +
        (t.who ? " · " + esc(t.who) : "") +
        (t.projectId && projectTitle[t.projectId] ? " · " + esc(projectTitle[t.projectId]) : "") +
        "</div></div>" +
        '<span class="t-meta t-due' + (overdue ? " is-overdue" : "") + '">' +
        (overdue ? "Overdue · " : "") + fmtDate(t.due) + "</span>" +
        '<button class="task-del" type="button" data-del-task="' + esc(t.id) + '" aria-label="Delete task">&times;</button>' +
        "</div>";
    }

    host.innerHTML = (open.map(row).join("") + done.map(row).join("")) ||
      '<p class="empty-note">No tasks yet. Add one below.</p>';
    if (el("tasks-count")) el("tasks-count").textContent = open.length ? "(" + open.length + " open)" : "";
  }

  /* ================= CONTENT PLANNER ================= */

  function renderPosts(data) {
    var host = el("post-list");
    if (!host) return;

    var projectTitle = {};
    data.projects.forEach(function (p) { projectTitle[p.id] = p.title; });

    var posts = (data.posts || []).slice().sort(function (a, b) {
      return (a.date || "9999") < (b.date || "9999") ? -1 : 1;
    });
    var live = posts.filter(function (p) { return p.status !== "Posted"; });
    var posted = posts.filter(function (p) { return p.status === "Posted"; });

    function row(po) {
      var statusSel = '<select class="post-status" data-post-status="' + esc(po.id) + '" aria-label="Status of ' + esc(po.title) + '">' +
        PortalStore.POST_STATUSES.map(function (s) {
          return "<option" + (s === po.status ? " selected" : "") + ">" + esc(s) + "</option>";
        }).join("") + "</select>";
      var media = safeUrl(po.mediaLink)
        ? '<a class="btn btn-ghost btn-mini" href="' + esc(safeUrl(po.mediaLink)) + '" target="_blank" rel="noopener">Open media</a>'
        : '<span class="t-meta">no media yet</span>';
      return '<div class="post-row' + (po.status === "Posted" ? " is-done" : "") + '">' +
        '<span class="post-when">' + fmtDate(po.date) + (po.time ? " · " + esc(po.time) : "") + "</span>" +
        "<div><button class='row-btn t-title' type='button' data-edit-post='" + esc(po.id) + "'>" +
        esc(po.title) + "</button>" +
        '<div class="t-meta">' + esc(po.platform) +
        (po.projectId && projectTitle[po.projectId] ? " · " + esc(projectTitle[po.projectId]) : "") +
        (po.notes ? " · " + esc(po.notes) : "") + "</div></div>" +
        '<div class="post-actions">' + media + statusSel + "</div>" +
        "</div>";
    }

    host.innerHTML = (live.map(row).join("") + posted.map(row).join("")) ||
      '<p class="empty-note">Nothing planned yet. Add your first post below.</p>';
    if (el("posts-count")) {
      var ready = live.filter(function (p) { return p.status === "Ready"; }).length;
      el("posts-count").textContent = live.length
        ? "(" + live.length + " planned" + (ready ? " · " + ready + " ready" : "") + ")"
        : "";
    }
  }

  var postDialog = el("post-dialog");
  var postForm = el("post-form");

  window.AdminEditPost = async function (postId) {
    if (!postDialog) return;
    var po = await PortalStore.getPost(postId);
    if (!po) return;
    var f = postForm;
    el("pod-title").textContent = "Edit post";
    f.elements.id.value = po.id;
    f.elements.title.value = po.title;
    f.elements.platform.value = po.platform;
    f.elements.date.value = po.date;
    f.elements.time.value = po.time || "";
    f.elements.status.value = po.status;
    f.elements.mediaLink.value = po.mediaLink || "";
    f.elements.projectId.value = po.projectId || "";
    f.elements.notes.value = po.notes || "";
    el("pod-delete").hidden = false;
    postDialog.showModal();
  };

  window.AdminAddPost = function (dateISO) {
    if (!postDialog) return;
    postForm.reset();
    el("pod-title").textContent = "Plan a post";
    postForm.elements.id.value = "";
    postForm.elements.date.value = dateISO || todayISO();
    el("pod-delete").hidden = true;
    postDialog.showModal();
  };

  if (postForm) {
    postForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var f = postForm;
      var fields = {
        title: f.elements.title.value.trim(),
        platform: f.elements.platform.value,
        date: f.elements.date.value,
        time: f.elements.time.value,
        status: f.elements.status.value,
        mediaLink: f.elements.mediaLink.value.trim(),
        projectId: f.elements.projectId.value,
        notes: f.elements.notes.value.trim()
      };
      if (f.elements.id.value) await PortalStore.updatePost(f.elements.id.value, fields);
      else await PortalStore.addPost(fields);
      postDialog.close();
      renderAll();
      if (window.ScheduleRefresh) window.ScheduleRefresh();
    });
    on("pod-delete", "click", async function () {
      var id = postForm.elements.id.value;
      if (id && confirm("Delete this planned post?")) {
        await PortalStore.deletePost(id);
        postDialog.close();
        renderAll();
        if (window.ScheduleRefresh) window.ScheduleRefresh();
      }
    });
  }

  // Inline status change from the planner list
  document.addEventListener("change", async function (e) {
    var sel = e.target.closest("[data-post-status]");
    if (!sel) return;
    await PortalStore.updatePost(sel.dataset.postStatus, { status: sel.value });
    renderAll();
    if (window.ScheduleRefresh) window.ScheduleRefresh();
  });

  /* ================= NOTIFICATION BELL ================= */

  async function renderBell() {
    if (!el("bell-count")) return;
    var notifications = await PortalStore.getNotifications();
    var unread = notifications.filter(function (n) { return !n.read; }).length;
    el("bell-count").hidden = unread === 0;
    el("bell-count").textContent = unread;
    el("bell-list").innerHTML = notifications.map(function (n) {
      return '<li class="' + (n.read ? "" : "unread") + '"><span>' + esc(n.text) +
        '</span><span class="feed-date">' + fmtDate(n.date) + "</span></li>";
    }).join("") || '<li class="bell-empty">Nothing yet. Client actions land here.</li>';
  }

  /* ================= REFRESH ================= */

  async function renderAll() {
    var data = await PortalStore.getData();
    renderDashboard(data);
    await renderDashPanels(data);
    renderOverview(data);
    renderBoard(data);
    renderClients(data);
    renderInvoices(data);
    renderContracts(data);
    renderTestimonials(data);
    renderTasks(data);
    renderPosts(data);
    renderBell();
    await renderLedger();
    syncDropdowns(data);
  }
  window.AdminRefresh = renderAll;   // schedule.js calls this after edits

  function syncDropdowns(data) {
    var clientOpts = data.clients.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
    }).join("");
    ["np-client", "nc2-client", "ni-client"].forEach(function (id) {
      var sel = el(id);
      if (!sel) return;
      var current = sel.value;
      sel.innerHTML = clientOpts;
      if (current) sel.value = current;
    });

    var projectOpts = '<option value="">None</option>' + data.projects.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.title) + "</option>";
    }).join("");
    ["nt-project", "td-project", "pod-project"].forEach(function (id) {
      var sel = el(id);
      if (!sel) return;
      var current = sel.value;
      sel.innerHTML = projectOpts;
      if (current) sel.value = current;
    });

    syncContractProjects(data);
  }

  function syncContractProjects(data) {
    var sel = el("nc2-project");
    if (!sel || !el("nc2-client")) return;
    var clientId = el("nc2-client").value;
    sel.innerHTML = '<option value="">None</option>' + data.projects
      .filter(function (p) { return p.clientId === clientId; })
      .map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.title) + "</option>"; })
      .join("");
  }

  /* ================= PROJECT DIALOG ================= */

  var dialog = el("project-dialog");
  var editForm = el("edit-project");

  async function openProject(id) {
    if (!dialog) return;
    var data = await PortalStore.getData();
    var p = data.projects.find(function (x) { return x.id === id; });
    if (!p) return;

    el("pd-title").textContent = p.title;
    var f = editForm;
    f.elements.id.value = p.id;
    f.elements.title.value = p.title;
    f.elements.status.value = p.status;
    f.elements.type.value = p.type;
    f.elements.shootDate.value = p.shootDate || "";
    f.elements.deadline.value = p.deadline || "";
    f.elements.reviewLink.value = p.reviewLink || "";
    f.elements.deliveryLink.value = p.deliveryLink || "";
    f.elements.notes.value = p.notes || "";

    var brief = (data.briefs || []).find(function (b) { return b.projectId === p.id; });
    var briefEl = el("ep-brief");
    if (briefEl) {
      if (!brief) {
        briefEl.innerHTML = "<label>Pre-shoot brief</label>" +
          '<div><button class="btn btn-ghost" type="button" data-request-brief="' + esc(p.id) + '">Request brief from client</button></div>';
      } else if (brief.status === "requested") {
        briefEl.innerHTML = "<label>Pre-shoot brief</label>" +
          '<div><span class="pbadge pbadge-accent">Requested ' + fmtDate(brief.requestedDate) + ", waiting on client</span></div>";
      } else {
        var a = brief.answers || {};
        briefEl.innerHTML = "<label>Pre-shoot brief, submitted " + fmtDate(brief.submittedDate) + "</label>" +
          '<div class="contract-body">Goal: ' + esc(a.goal || "None") +
          "\nMust capture: " + esc(a.mustCapture || "None") +
          "\nAccess notes: " + esc(a.access || "None") +
          "\nTag: " + esc(a.handles || "None") +
          (a.extra ? "\nExtra: " + esc(a.extra) : "") + "</div>";
      }
    }
    dialog.showModal();
  }

  if (editForm) {
    editForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var f = editForm;
      await PortalStore.updateProject(f.elements.id.value, {
        title: f.elements.title.value.trim(),
        status: f.elements.status.value,
        type: f.elements.type.value,
        shootDate: f.elements.shootDate.value,
        deadline: f.elements.deadline.value,
        reviewLink: f.elements.reviewLink.value.trim(),
        deliveryLink: f.elements.deliveryLink.value.trim(),
        notes: f.elements.notes.value.trim()
      });
      dialog.close();
      renderAll();
    });
  }
  on("pd-close", "click", function () { dialog.close(); });
  on("pd-cancel", "click", function () { dialog.close(); });

  /* ================= TASK DIALOG =================
     Lives here so both the Tasks page and the calendar can open it. */

  var taskDialog = el("task-dialog");
  var taskForm = el("task-form");
  var taskHadWho = false;

  window.AdminEditTask = async function (taskId) {
    if (!taskDialog) return;
    var t = await PortalStore.getTask(taskId);
    if (!t) return;
    var f = taskForm;
    f.elements.id.value = t.id;
    f.elements.title.value = t.title;
    f.elements.type.value = t.type;
    f.elements.due.value = t.due || "";
    f.elements.projectId.value = t.projectId || "";
    f.elements.done.checked = !!t.done;
    f.elements.who.value = t.who || "";
    taskHadWho = !!t.who;
    taskDialog.showModal();
  };

  if (taskForm) {
    taskForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var f = taskForm;
      var patch = {
        title: f.elements.title.value.trim(),
        type: f.elements.type.value,
        due: f.elements.due.value,
        projectId: f.elements.projectId.value,
        done: f.elements.done.checked
      };
      // only sent when there's one to set or clear
      if (f.elements.who.value || taskHadWho) patch.who = f.elements.who.value;
      await PortalStore.updateTask(f.elements.id.value, patch);
      taskDialog.close();
      renderAll();
      if (window.ScheduleRefresh) window.ScheduleRefresh();
    });
    on("td-delete", "click", async function () {
      var id = taskForm.elements.id.value;
      if (id && confirm("Delete this task?")) {
        await PortalStore.deleteTask(id);
        taskDialog.close();
        renderAll();
        if (window.ScheduleRefresh) window.ScheduleRefresh();
      }
    });
  }

  document.querySelectorAll("[data-close]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var d = el(btn.dataset.close);
      if (d) d.close();
    });
  });

  /* ================= DELEGATED ACTIONS ================= */

  document.addEventListener("click", async function (e) {
    var btn;

    if ((btn = e.target.closest("[data-project]"))) { openProject(btn.dataset.project); return; }

    if ((btn = e.target.closest("[data-request-brief]"))) {
      await PortalStore.requestBrief(btn.dataset.requestBrief);
      if (el("ep-brief")) {
        el("ep-brief").innerHTML = "<label>Pre-shoot brief</label>" +
          '<div><span class="pbadge pbadge-accent">Requested, waiting on client</span></div>';
      }
      renderAll(); return;
    }

    if ((btn = e.target.closest("[data-toggle-invoice]"))) {
      await PortalStore.toggleInvoice(btn.dataset.toggleInvoice);
      renderAll(); return;
    }

    if ((btn = e.target.closest("[data-edit-task]"))) { window.AdminEditTask(btn.dataset.editTask); return; }
    if ((btn = e.target.closest("[data-contract-pdf]"))) {
      if (window.ContractPDF) {
        var cdata = await PortalStore.getData();
        var ct = (cdata.contracts || []).find(function (x) { return x.id === btn.dataset.contractPdf; });
        if (ct) {
          var cclient = cdata.clients.find(function (c) { return c.id === ct.clientId; });
          window.ContractPDF.download(ct, cclient ? cclient.name : "");
        }
      }
      return;
    }

    if ((btn = e.target.closest("[data-invoice-pdf]"))) {
      if (window.InvoicePDF) {
        var idata = await PortalStore.getData();
        var inv = (idata.invoices || []).find(function (x) { return x.id === btn.dataset.invoicePdf; });
        if (inv) {
          var iclient = idata.clients.find(function (c) { return c.id === inv.clientId; });
          window.InvoicePDF.download(inv, iclient || {});
        }
      }
      return;
    }

    if ((btn = e.target.closest("[data-edit-post]"))) { window.AdminEditPost(btn.dataset.editPost); return; }

    if ((btn = e.target.closest("[data-edit-tx]"))) {
      var tx = await PortalStore.getTransaction(btn.dataset.editTx);
      if (tx && txDialog) {
        txForm.elements.id.value = tx.id;
        txForm.elements.kind.value = tx.kind;
        fillTxCategories("txd-kind", "txd-cat");
        txForm.elements.date.value = tx.date;
        txForm.elements.description.value = tx.description;
        txForm.elements.category.value = tx.category;
        txForm.elements.amount.value = tx.amount;
        txDialog.showModal();
      }
      return;
    }

    if ((btn = e.target.closest("[data-toggle-task]"))) {
      await PortalStore.toggleTask(btn.dataset.toggleTask);
      renderAll();
      if (window.ScheduleRefresh) window.ScheduleRefresh();
      return;
    }
    if ((btn = e.target.closest("[data-del-task]"))) {
      if (confirm("Delete this task?")) {
        await PortalStore.deleteTask(btn.dataset.delTask);
        renderAll();
        if (window.ScheduleRefresh) window.ScheduleRefresh();
      }
      return;
    }
  });

  document.querySelectorAll(".sort-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (sortBy === btn.dataset.sort) sortAsc = !sortAsc;
      else { sortBy = btn.dataset.sort; sortAsc = true; }
      renderAll();
    });
  });

  /* ================= ADD FORMS ================= */

  function form(id, handler) {
    var f = el(id);
    if (!f) return;
    f.addEventListener("submit", async function (e) {
      e.preventDefault();
      await handler(f);
      f.reset();
      var d = f.closest("details");
      if (d) d.open = false;
      renderAll();
      if (window.ScheduleRefresh) window.ScheduleRefresh();   // new tasks show on the calendar straight away
    });
  }

  form("add-project", function (f) {
    return PortalStore.addProject({
      title: f.elements.title.value.trim(),
      clientId: f.elements.clientId.value,
      type: f.elements.type.value,
      shootDate: f.elements.shootDate.value,
      deadline: f.elements.deadline.value,
      notes: f.elements.notes.value.trim()
    });
  });

  form("add-client", function (f) {
    return PortalStore.addClient({
      name: f.elements.name.value.trim(),
      kind: f.elements.kind.value.trim(),
      contactName: f.elements.contactName.value.trim(),
      email: f.elements.email.value.trim(),
      phone: f.elements.phone.value.trim()
    });
  });

  form("add-contract", function (f) {
    return PortalStore.addContract({
      clientId: f.elements.clientId.value,
      projectId: f.elements.projectId.value,
      title: f.elements.title.value.trim(),
      body: f.elements.body.value.trim()
    });
  });

  form("add-invoice", function (f) {
    return PortalStore.addInvoice({
      clientId: f.elements.clientId.value,
      number: f.elements.number.value.trim(),
      amount: Number(f.elements.amount.value),
      issued: f.elements.issued.value,
      due: f.elements.due.value
    });
  });

  form("add-task", function (f) {
    var task = {
      title: f.elements.title.value.trim(),
      type: f.elements.type.value,
      due: f.elements.due.value,
      projectId: f.elements.projectId.value
    };
    if (f.elements.who.value) task.who = f.elements.who.value;
    return PortalStore.addTask(task);
  });

  on("nc2-client", "change", async function () {
    syncContractProjects(await PortalStore.getData());
  });

  /* ================= LEDGER HANDLERS ================= */

  function fillTxCategories(kindSelId, catSelId) {
    var kindSel = el(kindSelId), catSel = el(catSelId);
    if (!kindSel || !catSel) return;
    var current = catSel.value;
    var cats = PortalStore.TX_CATEGORIES[kindSel.value] || [];
    catSel.innerHTML = cats.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("");
    if (current && cats.indexOf(current) !== -1) catSel.value = current;
  }
  on("ntx-kind", "change", function () { fillTxCategories("ntx-kind", "ntx-cat"); });
  on("txd-kind", "change", function () { fillTxCategories("txd-kind", "txd-cat"); });

  form("add-tx", function (f) {
    return PortalStore.addTransaction({
      kind: f.elements.kind.value,
      date: f.elements.date.value,
      description: f.elements.description.value.trim(),
      category: f.elements.category.value,
      amount: f.elements.amount.value
    });
  });

  on("tax-year", "change", function () {
    taxYearFilter = el("tax-year").value;
    renderLedger();
  });

  on("export-ledger", "click", async function () {
    var rows = (await PortalStore.getLedger()).filter(function (r) {
      return taxYearFilter === "all" || taxYearOf(r.date) === taxYearFilter;
    });
    var blob = new Blob([ledgerCsv(rows)], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "jolero-media-ledger" + (taxYearFilter === "all" ? "" : "-" + taxYearFilter.replace("/", "-")) + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // CSV file chosen → parse and preview before anything is written
  on("csv-file", "change", function () {
    var input = el("csv-file");
    var preview = el("csv-preview");
    var importBtn = el("csv-import-btn");
    pendingImport = [];
    preview.hidden = false;
    importBtn.hidden = true;

    var file = input.files && input.files[0];
    if (!file) { preview.hidden = true; return; }

    var reader = new FileReader();
    reader.onload = function () {
      var mapped = mapCsv(parseCSV(String(reader.result)));
      if (mapped.error) {
        preview.innerHTML = '<p class="form-error">' + esc(mapped.error) + "</p>";
        return;
      }
      pendingImport = mapped.rows;
      var inc = mapped.rows.filter(function (r) { return r.kind === "income"; }).length;
      var exp = mapped.rows.length - inc;
      var sample = mapped.rows.slice(0, 5).map(function (r) {
        return "<tr><td>" + fmtDate(r.date) + "</td><td>" + esc(r.description) + "</td><td>" +
          esc(r.category) + "</td><td class='num'>" +
          (r.kind === "expense" ? "−" : "+") + money2(r.amount) + "</td></tr>";
      }).join("");
      preview.innerHTML =
        '<p class="hint"><strong>' + mapped.rows.length + " rows ready</strong>: " +
        inc + " income · " + exp + " expense" +
        (mapped.bad ? " · " + mapped.bad + " skipped (bad date or amount)" : "") + "</p>" +
        (sample
          ? '<div class="table-wrap"><table class="ptable"><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th></tr></thead><tbody>' +
            sample + "</tbody></table></div>" +
            (mapped.rows.length > 5 ? '<p class="hint">…and ' + (mapped.rows.length - 5) + " more.</p>" : "")
          : "");
      importBtn.hidden = mapped.rows.length === 0;
    };
    reader.readAsText(file);
  });

  on("csv-import-btn", "click", async function () {
    if (!pendingImport.length) return;
    var result = await PortalStore.importTransactions(pendingImport);
    el("csv-preview").innerHTML = '<p class="hint"><strong>Done.</strong> ' +
      result.added + " imported" +
      (result.duplicates ? ", " + result.duplicates + " skipped as duplicates already in the ledger" : "") + ".</p>";
    el("csv-import-btn").hidden = true;
    el("csv-file").value = "";
    pendingImport = [];
    renderAll();
  });

  /* ---- transaction edit dialog ---- */

  var txDialog = el("tx-dialog");
  var txForm = el("tx-form");

  if (txForm) {
    txForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      await PortalStore.updateTransaction(txForm.elements.id.value, {
        kind: txForm.elements.kind.value,
        date: txForm.elements.date.value,
        description: txForm.elements.description.value.trim(),
        category: txForm.elements.category.value,
        amount: txForm.elements.amount.value
      });
      txDialog.close();
      renderAll();
    });
    on("txd-delete", "click", async function () {
      var id = txForm.elements.id.value;
      if (id && confirm("Delete this entry?")) {
        await PortalStore.deleteTransaction(id);
        txDialog.close();
        renderAll();
      }
    });
  }

  /* ================= BELL ================= */

  var bellBtn = el("bell-btn");
  var bellPanel = el("bell-panel");
  if (bellBtn && bellPanel) {
    bellBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = bellPanel.hidden;
      bellPanel.hidden = !open;
      bellBtn.setAttribute("aria-expanded", String(open));
    });
    on("bell-read-all", "click", async function () {
      await PortalStore.markNotificationsRead();
      renderBell();
    });
    document.addEventListener("click", function (e) {
      if (!bellPanel.hidden && !e.target.closest(".bell-wrap")) {
        bellPanel.hidden = true;
        bellBtn.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !bellPanel.hidden) {
        bellPanel.hidden = true;
        bellBtn.setAttribute("aria-expanded", "false");
        bellBtn.focus();
      }
    });
  }

  /* Backup lives here because everything is in this browser's storage until
     Phase 2 — clearing site data or switching browser loses the lot. */
  on("export-data", "click", async function () {
    var json = await PortalStore.exportAll();
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var d = new Date();
    var stamp = d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
    a.href = url;
    a.download = "jolero-portal-backup-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  on("import-data", "click", function () {
    var input = el("import-file");
    if (input) input.click();
  });

  on("import-file", "change", async function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    e.target.value = "";                       // let the same file be picked twice
    if (!confirm("Restore from " + file.name + "?\n\nThis REPLACES everything currently in the portal.")) return;
    try {
      await PortalStore.importAll(await file.text());
      alert("Restored. Reloading.");
      location.reload();
    } catch (err) {
      alert("Couldn't restore that file.\n\n" + err.message);
    }
  });

  on("reset-all", "click", async function () {
    var typed = prompt(
      "This deletes EVERYTHING in the portal: clients, projects, invoices, " +
      "accounting, calendar and content.\n\nExport a backup first if you want one.\n\n" +
      "Type ERASE to confirm:");
    if (typed !== "ERASE") return;
    await PortalStore.resetAll();
    location.reload();
  });

  /* ================= INIT ================= */

  (function init() {
    if (el("ep-status")) {
      el("ep-status").innerHTML = STATUSES.map(function (s) { return "<option>" + esc(s) + "</option>"; }).join("");
    }
    var typeOpts = TYPES.map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("");
    ["ep-type", "np-type"].forEach(function (id) { if (el(id)) el(id).innerHTML = typeOpts; });

    var taskOpts = PortalStore.TASK_TYPES.map(function (t) { return "<option>" + esc(t) + "</option>"; }).join("");
    ["nt-type", "td-type"].forEach(function (id) { if (el(id)) el(id).innerHTML = taskOpts; });
    ["nt-who", "td-who"].forEach(function (id) { if (el(id)) el(id).innerHTML = PortalUtil.whoOptions(); });

    if (el("pod-platform")) {
      el("pod-platform").innerHTML = PortalStore.POST_PLATFORMS.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("");
      el("pod-status").innerHTML = PortalStore.POST_STATUSES.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("");
    }

    // Ledger form defaults
    fillTxCategories("ntx-kind", "ntx-cat");
    if (el("ntx-date")) el("ntx-date").value = todayISO();

    renderAll();
  })();

  /* Sign out — auth.js reveals this button only when a session exists. */
  (function () {
    var btn = document.getElementById("sign-out");
    if (!btn || !window.PortalAuth) return;
    btn.addEventListener("click", async function () {
      await PortalAuth.signOut();
      location.replace(location.pathname.indexOf("/admin/") !== -1 ? "../login.html" : "login.html");
    });
  })();


  /* ---------- Set your own admin password ----------
     PortalAuth.setPassword acts on the signed-in session, so this can only
     ever change your own. Nothing is stored or echoed here: the value goes
     straight to Supabase and the fields are cleared either way. */
  (function () {
    var dlg = document.getElementById("pw-dialog");
    var open = document.getElementById("set-password");
    if (!dlg || !open || !window.PortalAuth) return;

    var newPw = document.getElementById("pw-new");
    var confirmPw = document.getElementById("pw-confirm");
    var msg = document.getElementById("pw-msg");
    var save = document.getElementById("pw-save");

    function note(text, kind) {
      msg.textContent = text;
      msg.className = "login-msg" + (kind ? " is-" + kind : "");
      msg.hidden = false;
    }
    function clear() {
      newPw.value = ""; confirmPw.value = ""; msg.hidden = true;
    }

    open.addEventListener("click", function () { clear(); dlg.showModal(); newPw.focus(); });
    document.getElementById("pw-cancel").addEventListener("click", function () { clear(); dlg.close(); });
    dlg.addEventListener("close", clear);

    save.addEventListener("click", async function () {
      var a = newPw.value, b = confirmPw.value;
      if (a.length < 12) { note("Use at least 12 characters.", "error"); newPw.focus(); return; }
      if (a !== b) { note("Those two don't match.", "error"); confirmPw.focus(); return; }

      save.disabled = true;
      var label = save.textContent;
      save.textContent = "Saving…";
      try {
        await PortalAuth.setPassword(a);
        clear();
        note("Password set. You can sign in with it from now on.", "ok");
        setTimeout(function () { dlg.close(); }, 1400);
      } catch (e) {
        note(e.message || "Couldn't set that password.", "error");
      }
      save.disabled = false;
      save.textContent = label;
    });
  })();

})();
