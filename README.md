# evorecipes.github.io

The landing page and ecosystem portal for the [evorecipes](https://github.com/evorecipes) organization: a Julia guide covering evolutionary simulation, epidemiological phylodynamics, and phylogenetic & phylogeographic inference — organized by evolutionary scale × workflow stage, family, task, and cross-package weak-dependency extensions.

It is a static site with no frontend build step. GitHub Pages serves the repository root as is.

## Layout

| File | Purpose |
|------|---------|
| `index.html` | Compact homepage: hero, high-level ecosystem pillar cards, portal links, and `EvorecipesRegistry` install guide |
| `packages.html` | Dedicated searchable/filterable package catalogue (supports `?family=`, `?role=`, `?q=`) and task guide |
| `matrix.html` | Dedicated matrices page: Evolutionary Scale × Workflow map and searchable Compatibility, CI & Weakdep Matrix |
| `assets/packages.js` | **The catalogue**: families, roles, packages, Scale × Workflow map, and task guide |
| `assets/matrix.js` | Auto-generated metadata (versions, Julia compat, licenses, vignettes, CI/Docs workflows, OKF wikis, weakdep extensions) |
| `assets/app.js` | Shared multi-page renderer for `index.html`, `packages.html`, and `matrix.html`, filters, and live genealogy animation |
| `assets/style.css` | Styles, including light and dark themes |
| `scripts/build_matrix.py` | Regenerates `assets/matrix.js` directly from local `*.jl/Project.toml` checkouts |

## Refreshing the compatibility & extension matrix

From a workspace containing local clones of the `evorecipes` Julia repositories:

```sh
python3 scripts/build_matrix.py /path/to/workspace
```

By default, `build_matrix.py` includes only repositories listed in `PACKAGES` inside `assets/packages.js`. Pass `--all` to scan every local `*.jl` checkout.

## Adding or editing a package

Edit `assets/packages.js` and add an entry to `PACKAGES`:

```js
{
  name: "MyPackage.jl",      // repository name under github.com/evorecipes
  family: "inference",       // an id from FAMILIES
  role: "inference",         // an id from ROLES
  docs: true,                // true once https://evorecipes.github.io/MyPackage.jl/ is live
  private: false,            // true if the repository is currently private on GitHub
  blurb: "One or two sentences for someone deciding whether this is the package they need.",
  highlights: ["Short bullet 1", "Short bullet 2"],
  tags: "extra search keywords",
},
```

Optionally add entries to `SCALE_MAP` and `TASKS`, then re-run `scripts/build_matrix.py`. Counts, filter chips, CI badges, and weakdep extension tables update automatically.

Public repositories that exist in the organization but are missing from the catalogue are detected in the browser and listed under "New on GitHub" at the bottom of the page. To keep a public repository off the page, add its name to `HIDDEN` in `assets/packages.js`.

## Previewing locally

```sh
python3 -m http.server 8000
```

then open <http://localhost:8000>.

## Deploying

Create or push to `https://github.com/evorecipes/evorecipes.github.io` and configure GitHub Pages to serve `main` / root at <https://evorecipes.github.io/>.
