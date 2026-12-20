#!/usr/bin/env python3
"""Generate assets/matrix.js from local evorecipes Julia package checkouts.

Usage:
    python3 scripts/build_matrix.py /path/to/workspace
    python3 scripts/build_matrix.py /path/to/workspace --all
"""

import argparse
import glob
import json
import os
import re


def parse_project_toml(path):
    sec = ""
    out = {
        "name": None,
        "version": "?",
        "julia": "?",
        "deps": [],
        "weakdeps": [],
        "extensions": {},
    }
    with open(path, encoding="utf-8") as f:
        for raw in f:
            line = raw.split("#", 1)[0].strip()
            if not line:
                continue
            m = re.match(r"^\[([^\]]+)\]$", line)
            if m:
                sec = m.group(1).strip()
                continue
            if "=" not in line:
                continue
            k, v = [x.strip() for x in line.split("=", 1)]
            if sec == "":
                if k == "name":
                    out["name"] = v.strip('"')
                elif k == "version":
                    out["version"] = v.strip('"')
            elif sec == "compat" and k == "julia":
                out["julia"] = v.strip('"')
            elif sec == "deps":
                out["deps"].append(k)
            elif sec == "weakdeps":
                out["weakdeps"].append(k)
            elif sec == "extensions":
                out["extensions"][k] = v
    return out


def detect_workflows(repo_dir):
    wf_dir = os.path.join(repo_dir, ".github", "workflows")
    if not os.path.isdir(wf_dir):
        return None, None
    files = sorted(
        f for f in os.listdir(wf_dir) if f.endswith((".yml", ".yaml"))
    )
    ci_wf = None
    docs_wf = None
    for preferred in ("CI.yml", "ci.yml", "CI.yaml", "ci.yaml"):
        if preferred in files:
            ci_wf = preferred
            break
    for preferred in ("Documentation.yml", "docs.yml", "Docs.yml", "documentation.yml"):
        if preferred in files:
            docs_wf = preferred
            break
    return ci_wf, docs_wf


def detect_license(repo_dir):
    for name in ("LICENSE", "LICENSE.md", "LICENSE.txt"):
        p = os.path.join(repo_dir, name)
        if not os.path.isfile(p):
            continue
        with open(p, encoding="utf-8", errors="ignore") as f:
            head = f.read(1200)
        if "GNU GENERAL PUBLIC LICENSE" in head and "Version 3" in head:
            return "GPL-3.0"
        if "MIT License" in head or "Permission is hereby granted, free of charge" in head:
            return "MIT"
        if "Apache License" in head and "Version 2.0" in head:
            return "Apache-2.0"
        if "BSD" in head:
            return "BSD"
        return "Custom"
    return None


def count_vignettes(repo_dir):
    vdir = os.path.join(repo_dir, "vignettes")
    if not os.path.isdir(vdir):
        return 0
    qmds = glob.glob(os.path.join(vdir, "**", "*.qmd"), recursive=True)
    # Exclude Quarto book cover page index.qmd so the count reflects actual tutorials/chapters.
    return sum(1 for q in qmds if os.path.basename(q) != "index.qmd")


def load_catalogued_names(packages_js_path):
    if not os.path.isfile(packages_js_path):
        return None
    with open(packages_js_path, encoding="utf-8") as f:
        text = f.read()
    m = re.search(r"PACKAGES\s*:\s*\[(.*)\]\s*,?\s*\}\s*;", text, re.S)
    if not m:
        return None
    return set(re.findall(r'name\s*:\s*"([^"]+)"', m.group(1)))


def load_existing_matrix(matrix_js_path):
    if not os.path.isfile(matrix_js_path):
        return {}
    with open(matrix_js_path, encoding="utf-8") as f:
        text = f.read()
    m = re.search(r"window\.EVORECIPES_MATRIX\s*=\s*(\{.*\})\s*;\s*$", text, re.S)
    if not m:
        return {}
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        return {}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "workspace",
        nargs="?",
        default=os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")),
        help="Directory containing local *.jl package checkouts",
    )
    parser.add_argument(
        "--extra",
        action="append",
        default=[],
        help="Additional local checkout directory (may be specified as repo=path or path)",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Include all local *.jl packages instead of filtering to assets/packages.js",
    )
    args = parser.parse_args()

    site_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    out_path = os.path.join(site_root, "assets", "matrix.js")
    packages_js = os.path.join(site_root, "assets", "packages.js")
    catalogued = None if args.all else load_catalogued_names(packages_js)
    existing = load_existing_matrix(out_path)

    candidates = []
    for pt in sorted(glob.glob(os.path.join(args.workspace, "*.jl", "Project.toml"))):
        repo_dir = os.path.dirname(pt)
        candidates.append((os.path.basename(repo_dir), repo_dir, pt))

    for spec in args.extra:
        if "=" in spec:
            repo_override, raw_dir = spec.split("=", 1)
        else:
            repo_override, raw_dir = None, spec
        repo_dir = os.path.abspath(raw_dir)
        pt = os.path.join(repo_dir, "Project.toml")
        if not os.path.isfile(pt):
            continue
        info_tmp = parse_project_toml(pt)
        repo_name = repo_override or (f"{info_tmp['name']}.jl" if info_tmp["name"] else os.path.basename(repo_dir))
        candidates.append((repo_name, repo_dir, pt))

    raw_pkgs = {}
    for repo, repo_dir, pt in candidates:
        if catalogued is not None and repo not in catalogued:
            continue
        info = parse_project_toml(pt)
        if not info["name"]:
            continue
        info["repo"] = repo
        info["repo_dir"] = repo_dir
        raw_pkgs[repo] = info

    pkg_to_repo = {info["name"]: repo for repo, info in raw_pkgs.items()}
    for repo, entry in existing.items():
        if repo not in raw_pkgs and (catalogued is None or repo in catalogued):
            if "pkg" in entry:
                pkg_to_repo.setdefault(entry["pkg"], repo)

    matrix = {}
    for repo, entry in sorted(existing.items()):
        if repo not in raw_pkgs and (catalogued is None or repo in catalogued):
            matrix[repo] = entry

    for repo, info in sorted(raw_pkgs.items()):
        repo_dir = info["repo_dir"]
        eco_deps = sorted(pkg_to_repo[d] for d in info["deps"] if d in pkg_to_repo)
        eco_weak = sorted(pkg_to_repo[w] for w in info["weakdeps"] if w in pkg_to_repo)
        ext_weak = sorted(w for w in info["weakdeps"] if w not in pkg_to_repo)
        ci_wf, docs_wf = detect_workflows(repo_dir)
        n_vigs = count_vignettes(repo_dir)
        okf_wiki = os.path.isfile(os.path.join(repo_dir, "lab", "wiki", "index.md"))
        lic = detect_license(repo_dir)

        matrix[repo] = {
            "pkg": info["name"],
            "version": info["version"],
            "julia": info["julia"],
            "license": lic,
            "ci": ci_wf,
            "docsWorkflow": docs_wf,
            "vignettes": n_vigs,
            "okfWiki": okf_wiki,
            "ecoDeps": eco_deps,
            "ecoWeak": eco_weak,
            "extWeak": ext_weak,
        }

    header = (
        "/* Auto-generated by scripts/build_matrix.py from local Project.toml files.\n"
        " * Do not hand-edit; re-run scripts/build_matrix.py to refresh.\n"
        " */\n"
        "window.EVORECIPES_MATRIX = "
    )
    payload = json.dumps(matrix, indent=2, sort_keys=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(header + payload + ";\n")

    print(
        f"Wrote {out_path}: {len(matrix)} Julia packages, "
        f"{sum(len(v['ecoWeak']) for v in matrix.values())} internal weakdep bridges, "
        f"{sum(len(v['extWeak']) for v in matrix.values())} external weakdeps, "
        f"{sum(v['vignettes'] for v in matrix.values())} Quarto vignettes."
    )


if __name__ == "__main__":
    main()
