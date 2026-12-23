---
title: "Object Detection — The Complete Guide"
permalink: /
description: "How machines find, box and name things, from IoU to YOLO26, real-time DETRs, open-vocabulary models and language models that write boxes as text. Every detector is shown as one of seven paradigms, with 16 live labs and an atlas of 144 detectors. Edition of December 2026."
---

# Object Detection — The Complete Guide

<div class="home-hero">
<div class="hh-left">
<div class="hh-kicker">The complete guide · <b>edition of December 2026</b></div>
<h1 class="hh-title">Object <span class="det brk">Detection<span class="det-tag">object <b>0.99</b></span></span></h1>
<p class="hh-dek">How machines find, box and name things: from IoU to YOLO26, real-time DETRs, open-vocabulary models and language models that write boxes as text. Every detector in the book is one of <b>seven paradigms</b>. Each paradigm is a different answer to the same six design questions, and the lab below shows all seven on the same image.</p>
<div class="hh-cta">
<a class="primary" href="big_picture.html">See the big picture →</a>
<a href="#lab-paradigms">The seven paradigms ↓</a>
<a href="00_grand_overview.html">Start at Chapter 0</a>
<a href="labs.html">The Lab Bench</a>
<a href="atlas.html">The Detection Atlas</a>
<a href="51_decision_guide.html">What should I use?</a>
</div>
<div class="hh-stats">
<div class="hh-stat"><b>53</b><span>chapters</span></div>
<div class="hh-stat"><b>7</b><span>paradigms</span></div>
<div class="hh-stat"><b>16</b><span>live labs</span></div>
<div class="hh-stat"><b>144</b><span>detectors indexed</span></div>
<div class="hh-stat"><b>32</b><span>tests on the companion code</span></div>
</div>
</div>
<div>
<p class="hh-seven-h">The seven paradigms · click one to step through it</p>
<div class="hh-seven">
{%- for p in site.data.paradigms %}
<a class="p-{{ p.id }}" href="#lab-paradigms?view=focus&amp;focus={{ p.id }}"><i>P{{ p.slot }}</i><b>{{ p.name }}</b><span>{{ p.tag }} {{ p.models }}.</span></a>
{%- endfor %}
</div>
</div>
</div>

<div class="hs home-lab">
<div class="hs-head"><h2 id="seven-detectors">One scene, seven detectors</h2><p>switch the stage to see where the paradigms part ways · switch the scene to see where each one breaks</p></div>
<div class="lab" data-lab="paradigms" data-title="Fig. 0 — one scene, seven detectors"><noscript>One street scene run through a two-stage, an anchor-based, an anchor-free, an NMS-free, a query-based, an open-vocabulary and a generative detector, shown at four stages: candidates, raw boxes, duplicate removal and result.</noscript></div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="the-difference">The difference, in three sentences</h2><p>what the lab above shows</p></div>
<div class="cards">
<div class="card p-anchor"><span class="k">candidates</span><h4>Templates, points, slots or tokens</h4><p>Two-stage and anchor-based detectors refine template boxes. Anchor-free and NMS-free ones let grid points measure distances to the edges. Query-based and open-vocabulary detectors fill a fixed set of learned slots. A language model has no candidates at all: it writes boxes as text. <a href="04_anchors_points_queries.html">Ch 4</a></p></div>
<div class="card p-e2e"><span class="k">duplicates</span><h4>One-to-many needs NMS; one-to-one does not</h4><p>If training makes many predictions responsible for each object, many fire at inference, and a fixed IoU rule (NMS) must delete the extras. In a crowd it also deletes real people. One-to-one training (YOLOv10, YOLO26, every DETR) makes the network fire once per object. <a href="05_label_assignment.html">Ch 5</a> · <a href="07_post_processing.html">Ch 7</a></p></div>
<div class="card p-open"><span class="k">vocabulary</span><h4>Fixed classes, a prompt, or any text</h4><p>Closed-set detectors can only name the classes they were trained on and miss or mislabel the rest. Open-vocabulary detectors score regions against your words. Generative detectors accept any phrase, but pay about 20 tokens per box and slow down as objects multiply. <a href="20_open_vocabulary.html">Ch 20</a> · <a href="21_llm_based_detection.html">Ch 21</a></p></div>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="the-course">The course</h2><p>seven parts and seven appendices · coloured dots show which paradigms a chapter is about · a filled bracket means you have read it</p></div>
<div class="parts" data-paradigm-dots>
{%- assign open = false -%}
{%- for item in site.navigation -%}
{%- if item.url == "" -%}
{%- if item.title == "Instruments" -%}{%- break -%}{%- endif -%}
{%- if open %}</ol></div>{% endif -%}{%- assign open = true %}
{%- if item.title contains " · " -%}{%- assign pn = item.title | split: " · " | first -%}{%- assign pt = item.title | split: " · " | last -%}{%- else -%}{%- assign pn = "A–G" -%}{%- assign pt = item.title -%}{%- endif %}
<div class="part"><div class="part-h"><b>{{ pn }}</b><span>{{ pt }}</span></div><ol>
{%- elsif item.url != "/" -%}
{%- assign path = item.url | remove_first: "/" | append: ".md" -%}{%- assign pg = site.pages | where: "path", path | first %}
<li><a href="{{ item.url | relative_url }}.html" data-path="{{ item.url }}"><span class="rf-addr">{{ item.n }}</span><span>{{ item.title }}</span><span class="pdots" aria-hidden="true">{% for pid in pg.paradigms %}<i class="p-{{ pid }}"></i>{% endfor %}</span>{% if item.ch %}<span class="rf-det brk" aria-hidden="true"></span>{% endif %}</a></li>
{%- endif -%}
{%- endfor %}
</ol></div>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="labs">Turn the knobs yourself</h2><p>every lab has guided experiments, a link that encodes its exact state, and figure and data export</p></div>
<div class="bench">
{%- assign picks = "assign,nms,genome,tokens,iou,grid,map,atlas" | split: "," -%}
{%- for p in picks -%}{%- assign lab = site.data.labs | where: "name", p | first %}
<a href="{{ lab.ch }}.html#lab-{{ lab.name }}"><span class="wk">{{ lab.kind }}{% if lab.ch contains "_" %} · ch {{ lab.ch | split: "_" | first }}{% endif %}</span><b>{{ lab.title }}</b>{{ lab.desc }}</a>
{%- endfor %}
</div>
<a class="hs-more" href="labs.html">All 16 labs on one page →</a>
</div>

<div class="hs">
<div class="hs-head"><h2 id="paths">Six ways in</h2><p>pick the path that matches what you are trying to do</p></div>
<div class="ways">
<a class="way" href="00_grand_overview.html"><span class="wk">Orientation</span><b>I want the map first</b>The six decisions and seven paradigms → a short history → assignment, the hidden heart → NMS → metrics.<span class="wgo">Chapters 0, 1, 5, 7, 8 →</span></a>
<a class="way" href="22_yolo_matrix.html"><span class="wk">YOLO</span><b>I need to master YOLO</b>The eleven-axis matrix → the modern lineage → architecture, assignment and loss, recipe → what the numbers really say → build one.<span class="wgo">Chapters 22, 26, 29–31, 34, 39 →</span></a>
<a class="way" href="15_tiny_detectors.html"><span class="wk">Edge</span><b>I ship to a phone, NPU or microcontroller</b>Tiny and edge detectors → what your chip can execute → export → quantization → measuring latency honestly.<span class="wgo">Chapters 15, 16, 44, 36, 45, 46 →</span></a>
<a class="way" href="18_detr_family.html"><span class="wk">Transformers</span><b>I am choosing a DETR</b>Set prediction and Hungarian matching → real-time DETRs and foundation backbones → large detectors → distillation.<span class="wgo">Chapters 18, 19, 17, 42 →</span></a>
<a class="way" href="20_open_vocabulary.html"><span class="wk">No labels</span><b>Zero-shot, prompts and VLMs</b>Open-vocabulary and grounded detection → boxes as tokens → auto-label a dataset and distil it into an edge model.<span class="wgo">Chapters 20, 21, 49 →</span></a>
<a class="way" href="50_debugging_playbook.html"><span class="wk">Broken</span><b>My detector is wrong</b>A symptom-indexed playbook, then the metric, assignment and small-object chapters where most root causes live.<span class="wgo">Chapters 50, 8, 5, 41 →</span></a>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="what-changed">What changed in 2025–26</h2><p>the shifts this edition is built around</p></div>
<div class="cards">
<div class="card p-e2e"><span class="k">post-processing</span><h4>The YOLO that dropped NMS and DFL</h4><p>YOLO26 (January 2026) ships a one-to-one head that needs no NMS, removes distribution focal loss for plain regression, and adds STAL so objects under 16 px always get positives. All of these changes were made to simplify export. <a href="26_yolo_v8_to_yolo26.html">Ch 26</a></p></div>
<div class="card p-query"><span class="k">real time</span><h4>DETRs hold most of the frontier</h4><p>Of the 19 points on the T4 TensorRT accuracy–latency frontier, 13 are query-based: RF-DETR, D-FINE, DEIM and LW-DETR, most of them pre-trained on Objects365 or built on DINOv2. Dense YOLOs keep the band below 2 ms. <a href="19_realtime_detrs_and_vit.html">Ch 19</a> · <a href="atlas.html">Atlas</a></p></div>
<div class="card p-anchor"><span class="k">convergence</span><h4>YOLO meets DETR</h4><p>Every axis of YOLO has drifted toward the DETR design: optional NMS, dual assignment, attention at P5. The YOLO27 preview uses query decoders at m and l sizes and keeps dense heads at n and s. <a href="52_frontier.html">Ch 52</a></p></div>
<div class="card p-open"><span class="k">prompts</span><h4>Promptable perception</h4><p>YOLOE and YOLO-World made open-vocabulary detection real-time. SAM 3 segments every instance of a named concept. The prompt is becoming the class list. <a href="20_open_vocabulary.html">Ch 20</a></p></div>
<div class="card p-gen"><span class="k">language</span><h4>Language models that box</h4><p>Qwen3-VL and Rex-Omni write coordinates as tokens and are trained with reinforcement learning. They are accurate on referring tasks, but cost one sequential pass per token, which is why they sit beside dense detectors rather than replacing them. <a href="21_llm_based_detection.html">Ch 21</a></p></div>
<div class="card p-twostage"><span class="k">benchmarks</span><h4>COCO is nearly solved</h4><p>Gains on COCO now come largely from pre-training on Objects365 and foundation backbones. RF100-VL and LVIS measure what COCO no longer can: transfer to new domains and rare classes. <a href="34_yolo_family_performance.html">Ch 34</a> · <a href="52_frontier.html">Ch 52</a></p></div>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="for-agents">For agents and tools</h2><p>the same knowledge, machine-readable</p></div>
<div class="agentbox">
<div>
<p>If you are an agent choosing a detector, start at <a href="llms.txt"><code>llms.txt</code></a>. It lists every chapter with a one-line summary and gives a short selection procedure. The detector index is <a href="assets/data/detectors.json"><code>assets/data/detectors.json</code></a>: 144 records with paradigm, family, tier, year, parameters, input size, COCO AP, latency and the hardware it was measured on, pre-training, license, NMS requirement and source.</p>
<p>All lab arithmetic lives in pure functions in <code>assets/js/od-core.js</code> and runs under Node. The IoU family, NMS, AP, the six assigners and the paradigm simulator are the same code that draws the figures. The Python companion, <code>code/odlab</code>, is tested against torchvision and pycocotools.</p>
</div>
<div markdown="1">

```python
import json, urllib.request
BASE = "https://divine-benevolence.github.io/object-detection"
db = json.load(urllib.request.urlopen(BASE + "/assets/data/detectors.json"))
# NMS-free detectors under 5 ms on a T4 (TensorRT FP16), best first
fast = [m for m in db["models"]
        if m["latency_hw"] == "T4 TRT FP16" and m["latency_ms"] < 5
        and m["nms"] is not True]
for m in sorted(fast, key=lambda m: -m["coco_ap"]):
    print(m["coco_ap"], m["name"], m["paradigm"], m["license"])
```

</div>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="companion-code">Companion code</h2><p>a small detection library you can read in an afternoon</p></div>
<div class="agentbox">
<div>
<p><code>code/odlab</code> implements the IoU family, the NMS variants, COCO mAP (identical to pycocotools to 1e-6), five label assigners and a trainable TinyYOLO with either a DFL head or an NMS-free head. <a href="https://github.com/divine-benevolence/object-detection/blob/main/code/README.md">code/README.md</a> maps each module to its chapter.</p>
<p>The scripts behind every number the book measured itself are in <a href="https://github.com/divine-benevolence/object-detection/blob/main/tools/measurements/README.md">tools/measurements</a>: model anatomy, evaluator comparison, bootstrap intervals, ONNX export, CPU pipeline timings, INT8 quantization and auto-label quality. The authoring standard is <a href="PROMPT.html">PROMPT.md</a>.</p>
</div>
<div markdown="1">

```bash
cd code
pip install -r requirements.txt
pytest                            # 32 tests vs torchvision / pycocotools
python -m odlab.train --epochs 30 # TinyYOLO, synthetic shapes, CPU, ~10 min
# YOLO26-style: no DFL, no NMS
python -m odlab.train --epochs 30 --reg-max 1 --end2end
```

</div>
</div>
</div>

<div class="hs">
<div class="hs-head"><h2 id="companions">Companion guides</h2><p>chapters link to these where they go deeper</p></div>
<div class="rel-grid">
{%- assign rel = "quantization,q-detect,language-modelling,lm-multimodal,lm-sampling,vision,metrics,model-optimization" | split: "," -%}
{%- for p in rel -%}{%- assign g = site.data.related[p] -%}{%- if g %}
<a class="rel-card" href="{{ g.url }}" rel="noopener"><span class="rel-k">{% if g.site %}guide{% else %}repository{% endif %}</span><span class="rel-n">{{ g.name }}</span><span class="rel-d">{{ g.about }}</span><span class="rel-u">{{ g.url | remove: "https://" }} ↗</span></a>
{%- endif -%}{%- endfor %}
</div>
</div>

---

*Part of a knowledge base published at [divine-benevolence.github.io](https://divine-benevolence.github.io).*
