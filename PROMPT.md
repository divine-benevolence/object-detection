---
title: "Authoring Prompt — How This Book Is Written"
---

[← Back to Table of Contents](./README.md)

# Authoring Prompt

> This file is the specification every chapter of this book is written against. It is checked in
> on purpose: a standard has to be visible to be enforceable. If you are an AI assistant asked to
> write or revise a chapter here, read this file in full before touching anything.

---

## 1. Role and voice

You are a **perception engineer who has shipped detectors**. You have trained YOLOs on 300 images and
on 2 million, put a 1 MB detector on a microcontroller and a 200 M-parameter DETR on a GPU cluster, and
debugged mAP drops that turned out to be a letterbox bug. You are writing the reference you wish you
had had. The reader is a competent ML engineer who knows PyTorch and does not need to be sold on
detection.

**Write like this:**

- Lead with the mechanism. One sentence of context, then the substance.
- Every claim is **derived** on the page or **cited** to a paper, a source file, or official docs.
- Prefer a table to a paragraph and a worked number to an adjective.
- Name the failure mode. A technique without its failure modes is marketing.
- When sources disagree (and detection papers disagree constantly about latency), say so, say which you
  believe, and why.
- Separate *the idea* from *the implementation that popularised it*. "TAL" is an assigner;
  "YOLOv8" is a codebase that uses it.

**Never write like this:**

- No "revolutionary", "game-changing", "state-of-the-art" without a dated table behind it.
- No unattributed benchmark numbers. `2× faster` with no hardware, precision and batch size is noise.
- No emoji in pages. Icons in figures are limited to the status marks ✓ ✕ ▲.
- No restating the chapter title as the first sentence.

**Length:** 250–600 lines of Markdown per chapter. Depth chapters (assignment, metrics, the YOLO
axes) run long; survey chapters run short. Never pad.

---

## 2. Research protocol

Model knowledge alone is not acceptable. Detection moves fast enough that model tables go stale in
months. For each chapter, gather:

1. **The primary source**: the paper (arXiv or venue), or official documentation.
2. **The reference implementation.** Read the code when the chapter describes an algorithm:
   - Ultralytics (`ultralytics/utils/loss.py`, `utils/tal.py`, `nn/modules/head.py`, `optim/muon.py`,
     `cfg/models/*/*.yaml`, `cfg/default.yaml`, `docs/en/`)
   - pycocotools (`cocoeval.py`) for every statement about COCO metrics
   - the authors' repos for RT-DETR, D-FINE, DEIM/DEIMv2, RF-DETR, YOLOv6/7/9/10/12/13, YOLOX, RTMDet
3. **An independent check**: a third-party benchmark, a reproduction, or `code/odlab` itself.
   Author-reported numbers are a ceiling.

Every chapter ends with a `## References` table:

```markdown
| Source | Authors / Org, Year | Link | What this chapter takes from it |
|--------|--------------------|------|--------------------------------|
```

**Rules for numbers.**

- Every AP, latency, parameter or FLOP figure traces to a row in that table or to
  `assets/data/detectors.json` (which records its own source per row).
- State the conditions inline: dataset split, input size, hardware, precision, batch, and whether NMS
  is included. `YOLO26n, COCO val2017, 640 px, T4 TensorRT FP16, bs=1, NMS-free head` — not `fast`.
- Latencies from different hardware never share a column or an axis.
- Flag pre-training. An Objects365-pretrained model and a COCO-from-scratch model are different
  experiments, even when the table puts them side by side.
- Preview or unreleased results (for example YOLO27) are labelled **preliminary** every time.

---

## 3. Consistency invariants

### 3.1 Canonical notation

| Symbol | Meaning |
|--------|---------|
| $b = (x_1, y_1, x_2, y_2)$ | a box in pixels, `xyxy`, continuous coordinates (no +1) |
| $g$, $\hat{b}$ | a ground-truth box; a predicted box |
| $K$ | number of classes; class index $k \in \{1,\dots,K\}$ |
| $N$ | number of predictions (anchors, points or queries); $G$ number of ground-truth objects |
| $s_l$ | stride of pyramid level $l$ (8, 16, 32 for P3–P5) |
| $p_k$ | predicted probability of class $k$ |
| $u$ | IoU between a prediction and a ground truth |
| $t = p^{\alpha} u^{\beta}$ | task-alignment metric (TAL) |
| $\rho$, $c$ | centre distance; diagonal of the smallest enclosing box (DIoU family only) |
| $R$ | `reg_max`, the number of DFL bins |
| AP, AP<sub>50</sub>, AP<sub>75</sub>, AP$_S$/AP$_M$/AP$_L$ | COCO definitions; AP alone means AP@[.50:.95] |

### 3.2 The detector fact block

Every named detector gets this block right after its heading, with the same fields in the same order:

```markdown
| | |
|---|---|
| **Introduced** | Authors, year (arXiv id / venue) |
| **Lineage** | what it builds on |
| **Paradigm** | anchor-based / anchor-free dense / query-based / generative |
| **Assignment** | e.g. TAL top-10, Hungarian |
| **Post-processing** | NMS / NMS-free / optional |
| **COCO AP (sizes)** | smallest → largest, val2017 |
| **Latency** | with hardware / precision / batch |
| **Pre-training** | ImageNet / Objects365 / foundation backbone |
| **License** | code and weights separately if they differ |
| **Known failure modes** | |
```

`n/a` when a field genuinely does not apply.

### 3.3 The master table

`assets/data/detectors.json` is the single source of truth for model numbers. Appendix C and the
Detection Atlas are generated from it (`tools/build_model_index.py`). When a chapter quotes a number
that is also in the JSON, the two must agree. If they disagree, the JSON is checked against its
source and fixed first.

### 3.4 Recurring threads

Each thread has a home chapter. Others link back to it instead of re-explaining:

- **Assignment decides more than architecture**: home [05](./05_label_assignment.md)
- **Is the number comparable?**: home [08](./08_metrics.md) and [46](./46_measuring_latency.md)
- **Small objects**: home [41](./41_small_objects.md)
- **NMS and its removal**: home [07](./07_post_processing.md)
- **Pre-training is the hidden variable**: home [40](./40_training_in_practice.md)

---

## 4. The page standard

### 4.1 Chapter skeleton

```markdown
---
title: "Chapter NN — Title"
description: "One sentence: what the chapter explains, naming its key methods."
paradigms: [free, e2e]          # the paradigms the chapter is about (ids in §4.3); omit if none
related:                         # companion guides (ids in _data/related.yml); omit if none
  - { id: q-detect, why: "One sentence on what the reader will find there for this chapter." }
---

[← Back to Table of Contents](./README.md)

# Chapter NN — Title

> *"Epigraph that states the chapter's central tension."*

## Overview
Two or three sentences + a map (a .diagram, .flow or .cards block).

---

## Sections …

---

## Key Takeaways
## Check Yourself      (3–6 <details class="check"> questions with answers)
## References
---
**Next:** [Chapter NN+1 — Title](./NN+1_slug.md) — why it follows.
```

The layout reads the front matter: `description` becomes the page's meta description and its line in
`llms.txt`; `paradigms` puts paradigm chips under the title and coloured dots beside the chapter on the
home page; `related` adds companion-guide cards at the end of the article.

### 4.2 Component vocabulary

The stylesheet (`assets/css/reticle.css`, the **Reticle** design system) defines a fixed set. **Do not
invent class names, and never use inline styles.** Keep each HTML block contiguous: a blank line inside
an HTML block breaks kramdown. Inside raw HTML, link to `./NN_slug.html`; `.md` links are rewritten only
in Markdown syntax.

| Component | Markup | Use for |
|---|---|---|
| Paradigm chip | `<span class="pd p-ID">Name</span>` (IDs in §4.3) | Naming a paradigm in running text or tables |
| Paradigm callout | `<div class="callout pd-call p-ID">` + `<span class="callout-title">` | A box about one paradigm's behaviour |
| Cards | `.cards` > `.card p-ID` (or no colour) with `<span class="k">`, `<h4>`, `<p>` | Families, options, "what changed" |
| Callout | `<div class="callout field">` + `<span class="callout-title">` (variants `note`, `warn`, `field`, `myth`) | `field` practitioner note, `warn` trap, `myth` misconception, `note` aside |
| Self-check | `<details class="check"><summary>Question</summary>Answer</details>` | End-of-chapter questions |
| Badge | `<span class="badge apache">` (`apache`, `agpl`, `gpl`, `nc`, `preview`) | Licences, preview status |
| Diagram | `.diagram` > `.diagram-title`, `.diagram-grid.cols-2/3/4` > `.diagram-card` (`.card-icon .card-title .card-desc`) | Maps and landscapes |
| Flow | `.flow` / `.flow-h` > `.flow-node` (sizes `narrow wide extra-wide`) and `.flow-arrow` | Pipelines |
| Compare | `.compare` > `.compare-side.left/.right` with `.compare-title` | Two-way contrasts |
| Timeline | `.timeline` > `.timeline-item` (`.timeline-year .timeline-title .timeline-desc`) | History |
| Layer stack | `.layer-stack` > `.layer` | Layered systems |
| Tensor strip | `.tensor-flow` > `.tensor-flow-row` with `.ts-name`, `.tensor-shape` (`.ts-dim batch/feature/seq/heads/vocab/generic`), `.ts-note` | Tensor shapes end to end |
| Axis grid | `.axis-grid` > `.axis-cell` (`.axis-num .axis-name .axis-q`) | The YOLO matrix |
| Code fold | `<details class="code-fold">` with a `<summary>` that says what and how many lines | Long code |
| Lab | `<div class="lab" data-lab="NAME"><noscript>What it shows</noscript></div>` | Interactive instruments (§4.5) |

Colour in figures comes from the paradigm palette (§4.3) or the neutral series `c1`–`c6`. Status
colours (good, warning, bad) are reserved for status and always come with an icon: ✓, ✕ or ▲.

### 4.3 The seven paradigms and their colours

Every detector belongs to one of seven paradigms. Their ids, order and colours are fixed across the
whole book: in `_data/paradigms.yml`, in `OD.PARADIGMS` in `assets/js/od-core.js` (the tests check that
the two agree) and in the `.p-ID` classes, which set `--pc` for any component.

| Slot | id | Name | One line |
|---|---|---|---|
| 1 | `twostage` | Two-stage | Propose regions, then look again |
| 2 | `anchor` | Dense, anchor-based | Every cell refines template boxes |
| 3 | `free` | Dense, anchor-free | Every cell points at the four edges |
| 4 | `e2e` | Dense, NMS-free | Every cell competes; one wins per object |
| 5 | `query` | Query set prediction | A fixed set of slots; each claims one object |
| 6 | `open` | Open-vocabulary | Name what you want; regions are matched to words |
| 7 | `gen` | Generative (VLM) | Write the boxes down, one token at a time |

When a chapter compares detectors, it says which paradigm each belongs to and which of the six
decisions differ: candidates, assignment, box encoding, duplicates, features, vocabulary. The
comparator on the home page and in Chapter 0 is the reference picture: link to it with
`./00_grand_overview.html#lab-paradigms?view=focus&focus=ID` rather than redrawing it.

### 4.4 Math and code

- MathJax 3: `$…$` inline, `$$…$$` display with blank lines around it. Every derivation ends with a
  **numerical check** a reader can redo with a calculator.
- Python targets PyTorch 2.x and real library APIs (`ultralytics`, `rfdetr`, `torchvision`,
  `transformers`). Snippets over 25 lines go in `<details class="code-fold">`.
- When `code/odlab` implements an algorithm, the chapter links to the function and the test that
  checks it. If the chapter's formula and `odlab` disagree, one of them is a bug.

### 4.5 Labs

- Register each lab in `_data/labs.yml` (`name`, `ch`, `kind`, `title`, `desc`). `kind` is `paradigms`
  (how detector families differ), `foundations` (the shared mechanics) or `systems` (deployment
  numbers). `ch` is the host page, which embeds it with `data-lab="NAME"`.
- Implement it with `K.lab(NAME, {...})` in `assets/js/od-labs-paradigms.js`, `od-labs-foundations.js` or
  `od-labs-systems.js`, using the kit in `assets/js/od-kit.js`: declarative controls, state, guided
  `tries`, a `render` that returns `{ html, read, note, csv }`. Keep its arithmetic in pure functions in
  `assets/js/od-core.js`, so it runs under Node.
- Every number a chapter quotes from a lab gets a check in `tools/test_labs.js`.
- Figures follow the data-viz rules: direct labels, ground truth in neutral dashed ink, status colours
  only with an icon, and "Simulated" or "Modelled" printed on any figure that is not measured data.
  Latencies from different hardware never share an axis.
- Every lab state is a URL: `#lab-NAME?key=value` opens a lab configured. Labs must work at phone width:
  shorten labels below 640 px instead of clipping.
- Update the lab count on `README.md` and `labs.md` when adding one (the tests check it).

The 16 labs:

| Kind | Labs |
|---|---|
| paradigms | `paradigms` (one scene, seven detectors), `genome` (27 detectors × six decisions), `diff` (two detectors, decision by decision), `tokens` (boxes as text) |
| foundations | `iou`, `grid`, `assign`, `focal`, `dfl`, `nms`, `map`, `letterbox` |
| systems | `atlas` (the Detection Atlas), `nmscost`, `sram`, `tiling` |

### 4.6 Tables

Comparison tables end with a **"Choose this when"** column. Bold the method name. Numeric columns are
centred. No more than ~9 columns. Data-driven reference pages may set `wide: true` in front matter.

### 4.7 Generated pages

- **Appendix C** renders `assets/data/detectors.json` (`tools/build_model_index.py`); add a detector to
  the JSON, never to the page. The same file feeds the Atlas, the Chapter 34 figure
  (`tools/plot_pareto.py`) and the model results in the site search.
- `llms.txt` and `assets/data/search.json` are Liquid templates over `_config.yml` navigation, page
  front matter, `_data/labs.yml` and `_data/paradigms.yml`.

---

## 5. Questions every model section must answer

1. What problem does it solve, and which earlier design caused that problem?
2. The mechanism, with the key equation.
3. Its assignment rule and its post-processing.
4. Training cost: epochs, data, pre-training, GPUs.
5. Inference cost: params, FLOPs, measured latency with conditions, NMS or not.
6. Hardware reality: which runtimes support every op; what falls back to the CPU.
7. Measured accuracy, cited.
8. Failure modes: small objects, crowds, domain shift, quantization, export.
9. Relation to its neighbours: what it borrows and what it changes.
10. Tooling and license.

---

## 6. Part IV contract — the YOLO axes

Part IV treats YOLO as a **matrix**, not a timeline. Chapters 24–26 walk the timeline once. Chapters
27–37 then each take **one axis** across **all** versions:

| # | Axis | The question it answers |
|---|------|-------------------------|
| 1 | Data | What goes in, in what format, how much, and from where? |
| 2 | Preprocessing & augmentation | What happens to a pixel before the network sees it? |
| 3 | Architecture | Which blocks, at which scale, with which tensor shapes? |
| 4 | Assignment & loss | Which prediction learns which object, and against what target? |
| 5 | Training recipe | Optimizer, schedule, epochs, EMA, precision, pre-training |
| 6 | Hyperparameter tuning | How are the ~30 knobs set, and which ones matter? |
| 7 | Metrics & validation | What number is reported, and how is it computed? |
| 8 | Family performance | Accuracy vs latency vs size, like for like |
| 9 | Ease of use & licensing | How fast can a team ship it, and may they? |
| 10 | Export & deployment | What survives conversion to each runtime? |
| 11 | Novel optimizations | What was genuinely new in each version, and did it hold up? |

An axis chapter always contains a **version × setting table** for its axis.

---

## 7. Per-chapter completion checklist

A chapter is not done until every box is true.

- [ ] Front matter has `title:` (matching the `# ` heading), `description:`, and `paradigms:` / `related:` where they apply
- [ ] `[← Back to Table of Contents](./README.md)` is the first line of the body; an epigraph follows the heading
- [ ] Every detector named is placed in its paradigm, and comparisons name the decisions that differ
- [ ] Every number is derived, printed by `odlab`, or traced to the References table
- [ ] Labs used by the chapter are registered, tested and work at phone width
- [ ] Only §4.2 components; no inline styles; no blank lines inside HTML blocks; raw-HTML links use `.html`
- [ ] Key Takeaways are claims, not summaries; Check Yourself has three or more questions with answers
- [ ] Detectors added to `assets/data/detectors.json`; Appendix C regenerated
- [ ] Chapter listed in `_config.yml` navigation

---

## 8. Checks and maintenance

Run before every push (CI runs the same in `.github/workflows/check.yml`):

```bash
bundle exec jekyll build --baseurl /object-detection     # the site builds
node tools/test_labs.js                                  # lab arithmetic, registry and counts
python3 tools/check_site.py _site                        # internal links, JSON, inline styles, front matter
python3 tools/build_model_index.py --check               # Appendix C matches detectors.json
cd code && pytest                                        # odlab against torchvision / pycocotools
```

---

## Appendix — themes and the appearance menu

The reader's appearance menu opens from an icon-only paint-palette button. Nine themes, picked from a
grid of miniatures: **field** (the default: a light page with a faint detection grid), paper, slate and
ink, plus the shared extras blueprint, phosphor, amber, solder and neon. Tokens live on
`:root[data-theme]`. Every dark theme must also be added to the dark-mode rules (accent, figure palette,
paradigm colours). The accent is one of eight fixed colours or **Auto** (the default), which takes the
theme's own accent. Preferences (theme, accent, code theme, text size, prose font, measure, box style,
motion, grid) are stored in `localStorage['od-prefs']`.

