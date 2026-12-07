#!/usr/bin/env python3
"""House-rule lint for the Markdown sources and data, and link/JSON checks for the built site.

    python3 tools/check_site.py                          # lint sources and data only
    python3 tools/check_site.py _site /object-detection  # ...and check the built site under that baseurl

Source rules (PROMPT.md §4): no inline style attributes; links inside raw HTML point at .html pages,
because jekyll-relative-links rewrites .md links only in Markdown syntax; every chapter and appendix has a
description; `paradigms:` uses only the seven ids in _data/paradigms.yml; `related:` uses only ids in
_data/related.yml. Data rules: every detector in assets/data/detectors.json has a known paradigm, and a
latency only together with the hardware it was measured on. Site checks: the generated JSON parses, and
every internal href/src in every built page resolves to a file.
"""
import glob
import html.parser
import json
import os
import re
import sys
import urllib.parse

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
FENCE = re.compile(r"^(```|~~~).*?^\1", re.S | re.M)


def yaml_ids(path, pattern):
    return set(re.findall(pattern, open(os.path.join(ROOT, path), encoding="utf-8").read(), re.M))


def front_matter(src):
    if not src.startswith("---\n"):
        return ""
    end = src.find("\n---\n", 4)
    return src[4:end] if end > 0 else ""


def lint():
    errors = []
    paradigms = yaml_ids("_data/paradigms.yml", r"^- \{ id: ([a-z0-9]+),")
    related = yaml_ids("_data/related.yml", r"^([a-z0-9-]+):")
    if len(paradigms) != 7:
        errors.append(f"_data/paradigms.yml: expected 7 paradigms, found {len(paradigms)}")
    for path in sorted(glob.glob(os.path.join(ROOT, "*.md"))):
        name = os.path.basename(path)
        src = open(path, encoding="utf-8").read()
        body, fm = FENCE.sub("", src), front_matter(src)
        for m in re.finditer(r"\sstyle\s*=\s*\"", body):
            errors.append(f"{name}: inline style attribute near {body[max(0, m.start() - 40):m.start() + 40]!r}")
        for m in re.finditer(r"href=\"(\./)?[0-9a-zA-Z_]+\.md(#[^\"]*)?\"", body):
            errors.append(f"{name}: raw-HTML link to a .md file ({m.group(0)}); use .html")
        if re.match(r"(\d\d|appendix)_", name):
            if not re.search(r"^description: \S", fm, re.M):
                errors.append(f"{name}: no description in front matter")
            title = re.search(r'^title: "([^"]+)"', fm, re.M)
            h1 = re.search(r"^# (.+)$", body, re.M)
            if title and h1 and title.group(1).strip() != h1.group(1).strip():
                errors.append(f"{name}: front-matter title {title.group(1)!r} differs from heading {h1.group(1)!r}")
        pm = re.search(r"^paradigms: \[([^\]]*)\]", fm, re.M)
        if pm:
            for pid in [p.strip() for p in pm.group(1).split(",") if p.strip()]:
                if pid not in paradigms:
                    errors.append(f"{name}: unknown paradigm id {pid!r} in front matter")
        for rid in re.findall(r"^\s+- \{ id: ([a-z0-9-]+),", fm, re.M):
            if rid not in related:
                errors.append(f"{name}: unknown related id {rid!r} in front matter")
    data = json.load(open(os.path.join(ROOT, "assets/data/detectors.json"), encoding="utf-8"))
    names = set()
    for m in data["models"]:
        n = m.get("name", "?")
        if n in names:
            errors.append(f"detectors.json: duplicate name {n!r}")
        names.add(n)
        if m.get("paradigm") not in paradigms:
            errors.append(f"detectors.json: {n}: unknown paradigm {m.get('paradigm')!r}")
        if m.get("latency_ms") is not None and not m.get("latency_hw"):
            errors.append(f"detectors.json: {n}: latency without the hardware it was measured on")
        if not m.get("source"):
            errors.append(f"detectors.json: {n}: no source")
    return errors


class Links(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if v and ((k == "href" and tag in ("a", "link")) or (k == "src" and tag in ("script", "img"))):
                self.links.append(v)


def check_site(site, base):
    errors = []
    for rel in ("assets/data/detectors.json", "assets/data/search.json"):
        try:
            json.load(open(os.path.join(site, rel), encoding="utf-8"))
        except Exception as e:  # noqa: BLE001
            errors.append(f"{rel}: invalid JSON ({e})")
    if not os.path.exists(os.path.join(site, "llms.txt")):
        errors.append("llms.txt: not generated")
    pages = sorted(glob.glob(os.path.join(site, "**", "*.html"), recursive=True))
    for page in pages:
        p = Links()
        p.feed(open(page, encoding="utf-8").read())
        for href in p.links:
            u = urllib.parse.urlparse(href)
            if u.scheme or u.netloc or href.startswith(("#", "mailto:", "javascript:", "data:")):
                continue
            path = urllib.parse.unquote(u.path)
            if path.startswith(base + "/") or path == base:
                target = os.path.join(site, path[len(base):].lstrip("/"))
            elif path.startswith("/"):
                errors.append(f"{os.path.relpath(page, site)}: link outside the base url: {href}")
                continue
            else:
                target = os.path.normpath(os.path.join(os.path.dirname(page), path))
            if path.endswith("/") or os.path.isdir(target):
                target = os.path.join(target, "index.html")
            if not (os.path.exists(target) or os.path.exists(target + ".html")):
                errors.append(f"{os.path.relpath(page, site)}: broken link {href}")
    return errors, len(pages)


def main(argv):
    errors = lint()
    msg = "sources and data lint clean"
    if argv:
        site_errors, n = check_site(argv[0], argv[1].rstrip("/") if len(argv) > 1 else "")
        errors += site_errors
        msg += f"; {n} built pages, links and JSON checked"
    for e in errors:
        print("ERROR", e)
    print(msg if not errors else f"{len(errors)} problem(s)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
