(function () {
  "use strict";

  var DATA = window.EVORECIPES;
  var MATRIX = window.EVORECIPES_MATRIX || {};
  var ORG = DATA.org;
  var GH = "https://github.com/" + ORG + "/";
  var DOCS = "https://" + ORG + ".github.io/";

  var byName = {};
  DATA.PACKAGES.forEach(function (p) { byName[p.name] = p; });
  var roleById = {};
  DATA.ROLES.forEach(function (r, i) { roleById[r.id] = { label: r.label, order: i, hint: r.hint }; });

  var state = { q: "", family: null, role: null, matrixFilter: "all", matrixQ: "" };
  var hasCatalogue = !!document.getElementById("families");

  /* ---------- tiny DOM helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  function $(id) { return document.getElementById(id); }
  function anchorId(name) { return "pkg-" + name.replace(/[^A-Za-z0-9]+/g, "-"); }
  function icon(path) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "14"); s.setAttribute("height", "14");
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path); p.setAttribute("fill", "none"); p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2"); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }
  var ICON = {
    book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm0 16a2 2 0 0 0 2 2h13",
    code: "m8 8-4 4 4 4m8-8 4 4-4 4M14 5l-4 14",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  };

  function isJuliaPkg(p) {
    return !p.lang || p.lang === "Julia";
  }

  function installCommand(p) {
    return 'using Pkg; Pkg.add(url="' + GH + p.name + '")';
  }

  function ciBadgeUrl(name, wf) {
    return GH + name + "/actions/workflows/" + encodeURIComponent(wf) + "/badge.svg";
  }

  function ciActionsUrl(name, wf) {
    return GH + name + "/actions/workflows/" + encodeURIComponent(wf);
  }

  function primaryWorkflow(m) {
    if (!m) return null;
    if (m.ci) return { file: m.ci, label: "CI" };
    if (m.docsWorkflow) return { file: m.docsWorkflow, label: "Docs" };
    return null;
  }

  function copyText(text, btn, done) {
    var original = btn.lastChild.textContent;
    function ok() {
      btn.lastChild.textContent = done || "Copied";
      setTimeout(function () { btn.lastChild.textContent = original; }, 1400);
    }
    function fallback() {
      var ta = h("textarea", { style: "position:fixed;opacity:0" });
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) {}
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else fallback();
  }

  /* ---------- package link (used by tasks, map, matrix, see-also) ---------- */
  function pkgLink(name, shortLabel) {
    var p = byName[name];
    var label = shortLabel ? name.replace(/\.jl$/, "") : name;
    var target = "#" + anchorId(name);
    var attrs = {
      class: "pkg-link",
      href: hasCatalogue ? target : "packages.html" + target,
      "data-family": p ? p.family : null,
      title: name,
      text: label,
    };
    if (hasCatalogue) {
      attrs.onclick = function (e) { e.preventDefault(); reveal(name); };
    }
    return h("a", attrs);
  }

  function reveal(name) {
    if (!byName[name] || !hasCatalogue) return;
    state.q = ""; state.family = null; state.role = null;
    if ($("q")) $("q").value = "";
    applyFilters();
    var el = $(anchorId(name));
    if (!el) return;
    history.replaceState(null, "", "#" + el.id);
    el.scrollIntoView({ block: "center" });
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }

  /* ---------- cards ---------- */
  function card(p) {
    var isJulia = isJuliaPkg(p);
    var m = MATRIX[p.name];
    var base = p.name.replace(/\.jl$/, "");
    var title = h("a", { href: p.docs ? DOCS + p.name + "/" : GH + p.name }, base,
      /\.jl$/.test(p.name) ? h("span", { class: "ext", text: ".jl" }) : null);

    var badges = [
      h("span", { class: "role", text: roleById[p.role].label, title: roleById[p.role].hint }),
    ];
    if (m && m.version && m.version !== "?") {
      badges.push(h("span", { class: "badge mono", text: "v" + m.version }));
    }
    if (m && m.julia && m.julia !== "?") {
      badges.push(h("span", { class: "badge mono", text: "Julia " + m.julia + "+" }));
    }
    if (m && m.license) {
      badges.push(h("span", { class: "badge", text: m.license }));
    }
    if (m && m.vignettes > 0) {
      badges.push(h("span", { class: "badge accent", text: m.vignettes + (m.vignettes === 1 ? " vignette" : " vignettes") }));
    }
    if (p.private) {
      badges.push(h("span", { class: "badge warn", text: "Private repo", title: "Repository is currently private on GitHub" }));
    }
    if (!isJulia) {
      badges.push(h("span", { class: "badge", text: p.lang }));
    }

    var highlightsEl = null;
    if (p.highlights && p.highlights.length) {
      highlightsEl = h("ul", { class: "card-highlights" });
      p.highlights.forEach(function (item) {
        highlightsEl.appendChild(h("li", { text: item }));
      });
    }

    var extRow = null;
    if (m && ((m.ecoWeak && m.ecoWeak.length) || (m.extWeak && m.extWeak.length))) {
      var list = h("div", { class: "card-exts" }, h("span", { class: "ext-label", text: "Extends:" }));
      (m.ecoWeak || []).forEach(function (dep) {
        list.appendChild(pkgLink(dep, true));
      });
      (m.extWeak || []).forEach(function (w) {
        list.appendChild(h("span", { class: "badge mono", text: w }));
      });
      extRow = list;
    }

    var wf = primaryWorkflow(m);
    var ciNode = null;
    if (wf && !p.private) {
      ciNode = h("a", { class: "ci-pill", href: ciActionsUrl(p.name, wf.file), title: "GitHub Actions " + wf.label + " workflow" },
        h("img", { src: ciBadgeUrl(p.name, wf.file), alt: p.name + " " + wf.label, loading: "lazy", height: "18" }));
    } else if (wf && p.private) {
      ciNode = h("span", { class: "no-docs", text: "CI configured (private)" });
    }

    var actions = h("div", { class: "card-actions" },
      p.docs
        ? h("a", { href: DOCS + p.name + "/" }, icon(ICON.book), "Docs")
        : h("span", { class: "no-docs", text: "Docs pending" }),
      h("a", { href: GH + p.name }, icon(ICON.code), "Source"),
      ciNode,
      isJulia
        ? h("button", {
            type: "button", class: "copy-install", title: installCommand(p),
            onclick: function (e) { copyText(installCommand(p), e.currentTarget); },
          }, icon(ICON.copy), "Copy install")
        : null
    );

    return h("article", { class: "card", id: anchorId(p.name), "data-family": p.family, "data-name": p.name },
      h.apply(null, ["div", { class: "card-top" }].concat(badges)),
      h("h4", null, title),
      p.pkg ? h("p", { class: "aka" }, "Package name: ", h("code", { text: p.pkg })) : null,
      h("p", { class: "blurb", text: p.blurb }),
      highlightsEl,
      extRow,
      actions
    );
  }

  /* ---------- Evolutionary Scale × Workflow Stage map ---------- */
  function renderScaleMap() {
    var container = $("scale-map");
    if (!container || !DATA.SCALE_MAP) return;
    var sm = DATA.SCALE_MAP;
    var theadRow = h("tr", null, h("th", { scope: "col", text: "Evolutionary scale" }));
    sm.stages.forEach(function (st) {
      theadRow.appendChild(h("th", { scope: "col", text: st }));
    });
    var tbody = h("tbody");
    sm.rows.forEach(function (r) {
      var tr = h("tr", null,
        h("th", { scope: "row" },
          h("span", { class: "scale-name", text: r.scale }),
          h("span", { class: "scale-hint", text: r.hint })
        )
      );
      r.cells.forEach(function (cellPkgs) {
        var td = h("td");
        var stack = h("div", { class: "cell-pills" });
        cellPkgs.forEach(function (name) {
          stack.appendChild(pkgLink(name, true));
        });
        td.appendChild(stack);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    container.appendChild(
      h("figure", { class: "scale-figure" },
        h("div", { class: "scale-scroll" },
          h("table", { class: "scale-table" }, h("thead", null, theadRow), tbody)
        ),
        h("figcaption", { text: sm.caption })
      )
    );
  }

  /* ---------- render family overview (index.html) ---------- */
  function renderFamilyOverview() {
    var root = $("family-overview");
    if (!root) return;
    var MAX_PILLS = 6;
    DATA.FAMILIES.forEach(function (f) {
      var pkgs = DATA.PACKAGES.filter(function (p) { return p.family === f.id; });
      var pills = h("div", { class: "cell-pills pillar-pills" });
      pkgs.slice(0, MAX_PILLS).forEach(function (p) {
        pills.appendChild(pkgLink(p.name, false));
      });
      if (pkgs.length > MAX_PILLS) {
        pills.appendChild(h("span", { class: "badge", text: "+" + (pkgs.length - MAX_PILLS) + " more" }));
      }
      var countLabel = pkgs.length + (pkgs.length === 1 ? " package" : " packages");
      root.appendChild(h("article", { class: "pillar-card", "data-family": f.id },
        h("div", { class: "pillar-top" },
          h("span", { class: "pillar-swatch", "aria-hidden": "true" }),
          h("span", { class: "badge", text: countLabel })
        ),
        h("h3", null, f.title),
        h("p", { class: "blurb", text: f.blurb }),
        pills,
        h("div", { class: "pillar-foot" },
          h("a", { href: "packages.html?family=" + encodeURIComponent(f.id) }, "Explore " + f.short + " \u2192")
        )
      ));
    });
  }

  /* ---------- render families & tasks & chips & stats ---------- */
  function renderFamilies() {
    var root = $("families");
    if (!root) return;
    DATA.FAMILIES.forEach(function (f) {
      var pkgs = DATA.PACKAGES.filter(function (p) { return p.family === f.id; })
        .sort(function (a, b) { return roleById[a.role].order - roleById[b.role].order; });
      var grid = h("div", { class: "grid" });
      pkgs.forEach(function (p) { grid.appendChild(card(p)); });

      var head = h("header", { class: "family-head" },
        h("h3", null, f.title, h("span", { class: "count", text: pkgs.length + (pkgs.length === 1 ? " repository" : " repositories") })),
        h("p", { text: f.blurb })
      );
      if (f.seeAlso) {
        var sa = h("p", { class: "see-also" }, "See also ");
        f.seeAlso.forEach(function (n, i) { if (i) sa.appendChild(document.createTextNode(" ")); sa.appendChild(pkgLink(n)); });
        head.appendChild(sa);
      }
      root.appendChild(h("section", { class: "family", id: "family-" + f.id, "data-family": f.id },
        head, grid));
    });
  }

  function renderTasks() {
    var ul = $("tasks");
    if (!ul) return;
    DATA.TASKS.forEach(function (t) {
      var use = h("span", { class: "use" });
      t.use.forEach(function (n) { use.appendChild(pkgLink(n)); });
      ul.appendChild(h("li", null, h("span", { class: "want", text: t.want }), use));
    });
  }

  function renderChips() {
    var fam = $("family-chips");
    var roles = $("role-chips");
    if (!fam || !roles) return;
    function famChip(id, label, n) {
      return h("button", {
        type: "button", class: "chip", "data-family": id, "data-value": id || "", "aria-pressed": id ? "false" : "true",
        onclick: function () { state.family = id; applyFilters(); },
      }, id ? h("span", { class: "dot" }) : null, label, h("span", { class: "n", text: String(n) }));
    }
    fam.appendChild(famChip(null, "All", DATA.PACKAGES.length));
    DATA.FAMILIES.forEach(function (f) {
      var n = DATA.PACKAGES.filter(function (p) { return p.family === f.id; }).length;
      fam.appendChild(famChip(f.id, f.short, n));
    });

    DATA.ROLES.forEach(function (r) {
      roles.appendChild(h("button", {
        type: "button", class: "chip", "data-value": r.id, "aria-pressed": "false", title: r.hint,
        onclick: function () { state.role = state.role === r.id ? null : r.id; applyFilters(); },
        text: r.label,
      }));
    });
  }

  function renderStats() {
    var juliaPkgs = DATA.PACKAGES.filter(isJuliaPkg);
    var nJulia = juliaPkgs.length;
    var docs = juliaPkgs.filter(function (p) { return p.docs; }).length;
    var mKeys = Object.keys(MATRIX);
    var vignettes = mKeys.reduce(function (acc, k) { return acc + (MATRIX[k].vignettes || 0); }, 0);
    var weakdeps = mKeys.reduce(function (acc, k) {
      return acc + (MATRIX[k].ecoWeak ? MATRIX[k].ecoWeak.length : 0) + (MATRIX[k].extWeak ? MATRIX[k].extWeak.length : 0);
    }, 0);
    var stats = [
      [nJulia, "Julia packages"],
      [docs + "/" + nJulia, "live online manuals"],
      [vignettes, "Quarto vignettes"],
      [weakdeps, "weakdep extensions"],
    ];
    var dl = $("stats");
    if (dl) {
      stats.forEach(function (s) {
        dl.appendChild(h("div", null, h("dt", { text: s[1] }), h("dd", { text: String(s[0]) })));
      });
    }
    document.querySelectorAll('[data-stat="julia"]').forEach(function (el) { el.textContent = String(nJulia); });
    document.querySelectorAll('[data-stat="packages"]').forEach(function (el) { el.textContent = String(DATA.PACKAGES.length); });
  }

  /* ---------- compatibility & weakdep matrix ---------- */
  function renderMatrix() {
    var body = $("matrix-body");
    var chips = $("matrix-chips");
    if (!body || !chips) return;

    var names = Object.keys(MATRIX).sort();
    var filters = [
      { id: "all", label: "All packages", fn: function () { return true; } },
      { id: "weak", label: "With weakdeps", fn: function (m) { return (m.ecoWeak && m.ecoWeak.length > 0) || (m.extWeak && m.extWeak.length > 0); } },
      { id: "docs", label: "Live manuals", fn: function (m, name) { return !!(byName[name] && byName[name].docs); } },
      { id: "wiki", label: "OKF wiki", fn: function (m) { return !!m.okfWiki; } },
    ];

    function paint() {
      body.textContent = "";
      var active = filters.filter(function (f) { return f.id === state.matrixFilter; })[0] || filters[0];
      var terms = state.matrixQ.toLowerCase().split(/\s+/).filter(Boolean);
      var shown = 0;
      names.forEach(function (name) {
        var m = MATRIX[name];
        var p = byName[name];
        if (!active.fn(m, name)) return;
        if (terms.length) {
          var hay = (name + " " + (m.pkg || "") + " " + (m.license || "") + " " + (m.julia || "") + " " +
            (m.ecoWeak || []).join(" ") + " " + (m.extWeak || []).join(" ") + " " +
            (p && p.tags ? p.tags : "")).toLowerCase();
          if (!terms.every(function (t) { return hay.indexOf(t) !== -1; })) return;
        }
        shown++;

        var ecoCell = h("div", { class: "cell-pills" });
        if (m.ecoWeak && m.ecoWeak.length) {
          m.ecoWeak.forEach(function (dep) { ecoCell.appendChild(pkgLink(dep, true)); });
        } else {
          ecoCell.appendChild(h("span", { class: "muted", text: "—" }));
        }

        var extCell = h("div", { class: "cell-pills" });
        if (m.extWeak && m.extWeak.length) {
          m.extWeak.forEach(function (w) { extCell.appendChild(h("span", { class: "badge mono", text: w })); });
        } else {
          extCell.appendChild(h("span", { class: "muted", text: "—" }));
        }

        var wf = primaryWorkflow(m);
        var ciCell;
        if (wf && !(p && p.private)) {
          ciCell = h("a", { href: ciActionsUrl(name, wf.file) },
            h("img", { src: ciBadgeUrl(name, wf.file), alt: name + " " + wf.label, loading: "lazy", height: "18" }));
        } else if (wf && p && p.private) {
          ciCell = h("span", { class: "badge warn", text: wf.file + " (private)" });
        } else {
          ciCell = h("span", { class: "muted", text: "—" });
        }

        var docsCell = (p && p.docs)
          ? h("a", { href: DOCS + name + "/", text: "Manual" })
          : h("span", { class: "muted", text: "Pending" });

        body.appendChild(h("tr", null,
          h("td", null, pkgLink(name, false)),
          h("td", { class: "mono", text: "v" + m.version }),
          h("td", { class: "mono", text: m.julia + "+" }),
          h("td", null, h("span", { class: "badge", text: m.license || "—" })),
          h("td", { class: "mono", text: m.vignettes ? String(m.vignettes) : "—" }),
          h("td", null, ciCell),
          h("td", null, docsCell),
          h("td", null, ecoCell),
          h("td", null, extCell)
        ));
      });
      $("matrix-count").textContent = "Showing " + shown + " of " + names.length + " Julia packages";
      chips.querySelectorAll(".chip").forEach(function (c) {
        c.setAttribute("aria-pressed", String(c.dataset.value === state.matrixFilter));
      });
    }

    filters.forEach(function (f) {
      var n = names.filter(function (k) { return f.fn(MATRIX[k], k); }).length;
      chips.appendChild(h("button", {
        type: "button", class: "chip", "data-value": f.id,
        "aria-pressed": String(f.id === state.matrixFilter),
        onclick: function () { state.matrixFilter = f.id; paint(); },
      }, f.label, h("span", { class: "n", text: String(n) })));
    });
    var mq = $("matrix-q");
    if (mq) {
      mq.addEventListener("input", function () { state.matrixQ = mq.value; paint(); });
    }
    paint();
  }

  /* ---------- filtering ---------- */
  function matches(p, terms) {
    if (state.family && p.family !== state.family) return false;
    if (state.role && p.role !== state.role) return false;
    if (!terms.length) return true;
    var m = MATRIX[p.name];
    var extra = m ? (" " + (m.ecoWeak || []).join(" ") + " " + (m.extWeak || []).join(" ") + " " + (m.license || "") + (m.okfWiki ? " okf wiki" : "")) : "";
    var hl = (p.highlights || []).join(" ");
    var hay = (p.name + " " + (p.pkg || "") + " " + p.blurb + " " + hl + " " + (p.tags || "") + " " +
      roleById[p.role].label + " " + (p.lang || "Julia") + extra).toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function applyFilters() {
    if (!hasCatalogue) return;
    var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    DATA.FAMILIES.forEach(function (f) {
      var sec = $("family-" + f.id), any = false;
      sec.querySelectorAll(".card").forEach(function (el) {
        var ok = matches(byName[el.dataset.name], terms);
        el.hidden = !ok;
        if (ok) { any = true; shown++; }
      });
      sec.hidden = !any;
    });
    document.querySelectorAll("#family-chips .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", String((c.dataset.value || null) === state.family));
    });
    document.querySelectorAll("#role-chips .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", String(c.dataset.value === state.role));
    });
    var filtered = !!(terms.length || state.family || state.role);
    $("empty").hidden = shown > 0;
    $("result-count").textContent = filtered
      ? "Showing " + shown + " of " + DATA.PACKAGES.length + " repositories"
      : "";
  }

  /* ---------- repositories not yet in the catalogue ---------- */
  function checkUncatalogued() {
    if (!$("uncatalogued-grid") || !$("uncatalogued")) return;
    var KEY = "evorecipes-repos-v1";
    function show(repos) {
      var hidden = DATA.HIDDEN || [];
      var extra = repos.filter(function (r) {
        return !byName[r.name] && hidden.indexOf(r.name) === -1 && r.name !== ORG + ".github.io" && r.name !== ".github";
      });
      if (!extra.length) return;
      var grid = $("uncatalogued-grid");
      extra.forEach(function (r) {
        grid.appendChild(h("article", { class: "card" },
          h("h4", null, h("a", { href: GH + r.name, text: r.name })),
          h("p", { class: "blurb", text: r.description || "No description yet." })
        ));
      });
      $("uncatalogued").hidden = false;
    }
    try {
      var cached = sessionStorage.getItem(KEY);
      if (cached) return show(JSON.parse(cached));
    } catch (e) {}
    if (!window.fetch || location.protocol === "file:") return;
    fetch("https://api.github.com/orgs/" + ORG + "/repos?type=public&per_page=100&sort=created")
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (list) {
        var repos = list.filter(function (r) { return !r.archived; })
          .map(function (r) { return { name: r.name, description: r.description }; });
        try { sessionStorage.setItem(KEY, JSON.stringify(repos)); } catch (e) {}
        show(repos);
      })
      .catch(function () {});
  }

  /* ---------- hero: live branching & coalescing Moran genealogy ---------- */
  function heroEvolution() {
    var canvas = $("hero-evo");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var STEP_X = 24;
    var W = 0, H = 0, dpr = 1, N = 16, COLS = 32;
    var slices = []; // each slice: { parent: Int16Array(N), mut: Int8Array(N), allele: Int8Array(N) }
    var currentAllele = [];
    var timer = null, visible = true;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function colors() {
      var cs = getComputedStyle(document.documentElement);
      return {
        lineage: cs.getPropertyValue("--accent").trim(),
        mut: cs.getPropertyValue("--mut").trim(),
        alt: cs.getPropertyValue("--c-inference").trim(),
      };
    }
    var col = colors();

    function makeSlice() {
      // Moran-like step with 1-2 branching events per time slice so the genealogy looks crisp & organic.
      var parent = new Int16Array(N);
      var mut = new Int8Array(N);
      var nextAllele = new Int8Array(N);
      for (var i = 0; i < N; i++) {
        parent[i] = i;
        nextAllele[i] = currentAllele[i];
      }
      var events = Math.random() < 0.55 ? 2 : 1;
      for (var e = 0; e < events; e++) {
        var donor = Math.floor(Math.random() * N);
        // Prefer nearby replacement so branches don't turn into visual spaghetti
        var offset = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 3));
        var target = (donor + offset + N) % N;
        if (target !== donor) {
          parent[target] = donor;
          nextAllele[target] = currentAllele[donor];
        }
      }
      // Occasional mutation along a lineage
      for (var j = 0; j < N; j++) {
        if (Math.random() < 0.045) {
          mut[j] = 1;
          nextAllele[j] = (nextAllele[j] + 1) % 3;
        }
      }
      currentAllele = nextAllele;
      return { parent: parent, mut: mut, allele: new Int8Array(nextAllele) };
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      N = Math.max(10, Math.min(22, Math.round(H / 26)));
      COLS = Math.ceil(W / STEP_X) + 2;
      currentAllele = new Int8Array(N);
      for (var i = 0; i < N; i++) currentAllele[i] = i % 3 === 0 ? 1 : 0;
      slices = [];
      for (var c = 0; c < COLS; c++) slices.push(makeSlice());
      draw();
    }

    function step() {
      slices.shift();
      slices.push(makeSlice());
    }

    function rowY(i) {
      var pad = 28;
      return pad + (i / Math.max(1, N - 1)) * Math.max(10, H - 2 * pad);
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!slices.length) return;

      // Mark lineages surviving to the rightmost (present) slice so extant ancestry stands out.
      var alive = new Uint8Array(N);
      for (var k = 0; k < N; k++) alive[k] = 1;
      var aliveByCol = new Array(slices.length);
      for (var c = slices.length - 1; c >= 0; c--) {
        aliveByCol[c] = new Uint8Array(alive);
        var prevAlive = new Uint8Array(N);
        var pArr = slices[c].parent;
        for (var i = 0; i < N; i++) {
          if (alive[i]) prevAlive[pArr[i]] = 1;
        }
        alive = prevAlive;
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (var colIdx = 0; colIdx < slices.length; colIdx++) {
        var sl = slices[colIdx];
        var x0 = (colIdx - 1) * STEP_X;
        var x1 = colIdx * STEP_X;
        var xm = (x0 + x1) * 0.5;
        var live = aliveByCol[colIdx];

        for (var r = 0; r < N; r++) {
          var pr = sl.parent[r];
          var y0 = rowY(pr);
          var y1 = rowY(r);
          var isExtant = live[r] === 1;
          var allele = sl.allele[r];

          ctx.strokeStyle = allele === 2 ? col.mut : (allele === 1 ? col.alt : col.lineage);
          ctx.lineWidth = isExtant ? 1.8 : 1.0;
          ctx.globalAlpha = isExtant ? 0.34 : 0.11;

          ctx.beginPath();
          if (pr === r) {
            ctx.moveTo(x0, y1);
            ctx.lineTo(x1, y1);
          } else {
            ctx.moveTo(x0, y0);
            ctx.bezierCurveTo(xm, y0, xm, y1, x1, y1);
          }
          ctx.stroke();

          if (sl.mut[r]) {
            ctx.fillStyle = col.mut;
            ctx.globalAlpha = isExtant ? 0.85 : 0.25;
            ctx.beginPath();
            ctx.arc(xm, (y0 + y1) * 0.5, isExtant ? 3.0 : 2.0, 0, 6.2832);
            ctx.fill();
          }
        }
      }

      // Draw present-day tips along the right edge
      var lastX = (slices.length - 1) * STEP_X;
      for (var t = 0; t < N; t++) {
        var tipAllele = slices[slices.length - 1].allele[t];
        ctx.fillStyle = tipAllele === 2 ? col.mut : (tipAllele === 1 ? col.alt : col.lineage);
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(Math.min(W - 8, lastX), rowY(t), 2.8, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function tick() { step(); draw(); }
    function run() {
      var should = visible && !document.hidden && !reduce;
      if (should && !timer) timer = setInterval(tick, 320);
      else if (!should && timer) { clearInterval(timer); timer = null; }
    }

    resize();
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    document.addEventListener("visibilitychange", run);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; run(); }).observe(canvas);
    }
    document.addEventListener("evorecipes:theme", function () { col = colors(); draw(); });
    run();
  }

  /* ---------- theme ---------- */
  function initTheme() {
    $("theme-toggle").addEventListener("click", function () {
      var root = document.documentElement;
      var dark = root.dataset.theme
        ? root.dataset.theme === "dark"
        : window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.dataset.theme = dark ? "light" : "dark";
      try { localStorage.setItem("evorecipes-theme", root.dataset.theme); } catch (e) {}
      document.dispatchEvent(new Event("evorecipes:theme"));
    });
  }

  /* ---------- init ---------- */
  if (hasCatalogue && window.URLSearchParams) {
    var params = new URLSearchParams(location.search);
    var pf = params.get("family");
    if (pf && DATA.FAMILIES.some(function (f) { return f.id === pf; })) state.family = pf;
    var pr = params.get("role");
    if (pr && roleById[pr]) state.role = pr;
    var pq = params.get("q");
    if (pq) {
      state.q = pq;
      if ($("q")) $("q").value = pq;
    }
  }

  renderStats();
  renderFamilyOverview();
  renderScaleMap();
  renderTasks();
  renderChips();
  renderFamilies();
  renderMatrix();
  applyFilters();
  initTheme();
  heroEvolution();
  checkUncatalogued();

  var q = $("q");
  var mq = $("matrix-q");
  var searchBox = q || mq;
  if (q) {
    q.addEventListener("input", function () { state.q = q.value; applyFilters(); });
  }
  if ($("clear-filters")) {
    $("clear-filters").addEventListener("click", function () {
      state.q = ""; state.family = null; state.role = null;
      if (q) { q.value = ""; q.focus(); }
      applyFilters();
    });
  }
  document.addEventListener("keydown", function (e) {
    if (!searchBox) return;
    if (e.key === "/" && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault(); searchBox.focus();
    } else if (e.key === "Escape" && document.activeElement === searchBox) {
      searchBox.value = "";
      searchBox.dispatchEvent(new Event("input"));
      searchBox.blur();
    }
  });
  document.querySelectorAll("[data-copy-from]").forEach(function (btn) {
    btn.addEventListener("click", function () { copyText($(btn.dataset.copyFrom).textContent, btn); });
  });

  if (/^#pkg-/.test(location.hash)) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) { target.scrollIntoView({ block: "center" }); target.classList.add("flash"); }
  }
})();
