#!/usr/bin/env python3
"""Write sources.md, the last page of the site, from the References table of every page and tools/sources_extra.yml.
Each source appears once, with the pages that use it.

    python3 tools/build_sources.py           # rewrite sources.md
    python3 tools/build_sources.py --check   # exit 1 if sources.md is out of date
"""
import pathlib, re, sys, yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
KINDS = [('papers', 'Papers', 'Research papers and technical reports, by year.'),
         ('code', 'Code and models', 'Repositories and model pages.'),
         ('docs', 'Documentation, standards and vendor material', 'What the makers of the hardware and the tools write themselves. Their figures about themselves are claims.'),
         ('other', 'Articles, courses and other pages', '')]
PAPER = ('arxiv.org', 'cvpr', 'iccv', 'eccv', 'ijcv', 'tpami', 'iclr', 'icml', 'neurips', 'neurips.cc', 'openreview', 'aclanthology', 'mlr.press', 'doi.org', 'thecvf', 'ieeexplore', 'dl.acm', 'jmlr', 'usenix', 'biorxiv', 'nature.com', 'springer', 'semanticscholar', 'papers.nips')
CODE = ('github.com', 'huggingface.co')
DOCS = ('docs.', 'nvidia.com', 'opencompute', 'intel.com', 'qualcomm', 'apple.com', 'amd.com', 'arm.com', 'pytorch.org', 'onnxruntime', 'openvino', 'google.dev', 'tensorflow.org', 'xilinx', 'cerebras', 'groq', 'documentation', 'docs.ultralytics', 'nvidia.github.io', 'quic.github.io', 'apple.github.io', 'sony.github.io')


def plain(link):
    """The tables of this guide name links without Markdown: arXiv:1506.01497; github.com/x/y; docs/en/models/yolo26.md. -> list of links"""
    out = []
    fix = {'THU-MIG/yolov10, sunsmarterjie/yolov12, iMoonLab/yolov13': 'github.com/THU-MIG/yolov10; github.com/sunsmarterjie/yolov12; github.com/iMoonLab/yolov13', 'docs/macros/export-table.md': 'github.com/ultralytics/ultralytics/blob/main/docs/macros/export-table.md',
           'PaddleDetection/configs/ppyoloe': 'github.com/PaddlePaddle/PaddleDetection', 'mmdetection/configs/rtmdet': 'github.com/open-mmlab/mmdetection', 'open-mmlab/mmdetection': 'github.com/open-mmlab/mmdetection'}
    link = fix.get(link, link).replace('ultralytics docs/en/models', 'ultralytics')
    for part in re.split(r';| \+ | / (?=github)', link):
        part = part.strip().strip('.'); m = re.search(r'\b(\d{4}\.\d{4,5})\b', part)
        if m and not part.startswith('http') and '](' not in part:
            out.append(f'[arXiv:{m[1]}](https://arxiv.org/abs/{m[1]})')
        elif part.startswith('doi:'):
            out.append(f'[{part}](https://doi.org/{part[4:]})')
        elif part == '—' or part.startswith('see Chapter'):
            continue
        elif '](http' in part:
            out.append(part)
        elif re.match(r'docs/en/\S+$', part):
            out.append(f'[ultralytics: {part}](https://github.com/ultralytics/ultralytics/blob/main/{part})')
        elif re.match(r'(https?://)?[\w-]+(\.[\w-]+)+(/\S*)?$', part):
            u = part if part.startswith('http') else 'https://' + part
            out.append(f"[{re.sub('^https?://', '', part)}]({u})")
        elif part:
            out.append(part)
    return out


def rows(path):
    m = re.search(r'^## References\n(.*?)(?=^\*\*Next|^\[←|\Z)', path.read_text(encoding='utf-8'), re.S | re.M)
    for line in (m.group(1).splitlines() if m else []):
        if not line.startswith('|') or re.match(r'\|\s*(Source|:?-)', line):
            continue
        c = [x.strip() for x in re.split(r'(?<!\\)\|', line.strip().strip('|'))]
        if len(c) < 4 or c[1].lower().startswith('this book') or './' in c[2] or c[2].startswith('code/'):
            continue
        links = plain(c[2]); names = [x.strip() for x in c[0].split(';')]; by = [x.strip() for x in c[1].split(';')]
        if len(links) > 1 and len(names) == len(links):
            for k, l in enumerate(links):
                yield names[k], by[k] if len(by) == len(links) else c[1], l, ''
        else:
            yield c[0], c[1], ' · '.join(links), ''


def kind(link):
    u = (re.search(r'\]\((https?://[^)]+)\)', link) or [None, link])[1].lower()
    host = re.sub(r'^https?://(www\.)?', '', u)
    for name, keys in (('papers', PAPER), ('code', CODE), ('docs', DOCS)):
        if any(k in host for k in keys):
            return name
    return 'papers' if u.endswith('.pdf') and 'nvidia' not in host else 'other'


def key(name, link):
    ax = re.search(r'arxiv\.org/(?:abs|pdf)/(\d{4}\.\d{4,5})', link)
    if ax:
        return 'arxiv ' + ax[1]
    u = re.search(r'\]\((https?://[^)#]+)', link)
    return u[1].rstrip('/').lower() if u else re.sub(r'\W+', ' ', name.lower())


def build():
    seen = {}

    def add(name, by, link, page, lab):
        e = seen.setdefault(key(name, link), dict(name=name, by=by, link=link, at=[]))
        if (lab, page) not in e['at']:
            e['at'].append((lab, page))
    for ch in sorted(ROOT.glob('*.md'), key=lambda p: (not p.name[:2].isdigit(), p.name)):
        if ch.name in ('sources.md', 'PROMPT.md', 'CLAUDE.md', 'README.md'):
            continue
        lab = str(int(ch.name[:2])) if ch.name[:2].isdigit() else ch.stem.split('_')[1].upper() if ch.name.startswith('appendix_') else ch.stem.replace('_', ' ')
        for name, by, link, _ in rows(ch):
            add(name, by, link, ch.name, lab)
    extra = yaml.safe_load((ROOT / 'tools/sources_extra.yml').read_text(encoding='utf-8'))
    out = ['---', 'title: "Sources & Further Reading"', 'description: "Every paper, repository, standard, vendor document and tool used to write this guide, with the chapters that use it."', 'wide: true', '---', '',
           '[← Back to Contents](./README.md)', '', '# Sources & Further Reading', '',
           f'<p class="src-dek">Everything this guide stands on: {len(seen)} sources from the reference tables of the chapters, and the software that made the site. The numbers at the end of a line are the chapters that use the source; their tables say what for.</p>', '',
           '<!-- Written by tools/build_sources.py. Do not edit: change the References table of a chapter or tools/sources_extra.yml. -->', '']
    groups = {k: [] for k, _, _ in KINDS}
    for e in seen.values():
        groups[kind(e['link'])].append(e)

    def year(e):
        y = re.findall(r'\b(19\d\d|20\d\d)\b', e['by'])
        return (int(y[-1]) if y else 9999, e['name'].lower())
    for k, title, note in KINDS:
        if not groups[k]:
            continue
        out += [f'## {title}', '', f'{len(groups[k])} entries. {note}'.strip(), '']
        for e in sorted(groups[k], key=year):
            at = ', '.join(f'[{l}]({p})' for l, p in e['at'])
            out.append(f"- **{e['name'].replace('**', '')}**, {e['by']}.{' ' if e['link'] else ''}{e['link']} · chapter{'s' if len(e['at']) > 1 else ''} {at}")
        out.append('')
    for g in extra:
        out += [f"## {g['title']}", ''] + ([g['note'], ''] if g.get('note') else []) + [f"- **{i['n']}**, {i['by']}. [{re.sub('^https?://', '', i['u']).rstrip('/')}]({i['u']}) · {i['w']}" for i in g['items']] + ['']
    out += ['[← Back to Contents](./README.md)', '']
    return '\n'.join(out), len(seen)


if __name__ == '__main__':
    text, n = build(); p = ROOT / 'sources.md'
    if '--check' in sys.argv:
        ok = p.exists() and p.read_text(encoding='utf-8') == text
        print(f'sources.md: {n} sources, ' + ('up to date' if ok else 'STALE, run tools/build_sources.py')); sys.exit(0 if ok else 1)
    p.write_text(text, encoding='utf-8'); print(f'sources.md: {n} sources written')
