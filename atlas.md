---
title: "Detection Atlas"
description: "COCO AP against measured latency for every detector benchmarked on an NVIDIA T4 with TensorRT FP16, coloured by paradigm, with the Pareto frontier. 144 detectors with their sources, licences and pre-training."
wide: true
---

[← Back to Table of Contents](./README.md)

# The Detection Atlas

<p class="hh-dek">Every detector in this book, in one data file: 144 rows, each with its paradigm, pre-training, licence, NMS requirement and the source its numbers were copied from. The chart puts accuracy against latency for the 89 rows measured the same way, on an NVIDIA T4 with TensorRT FP16, and colours each point by its paradigm. Look at which colours sit on the frontier, the dashed line no model beats on both accuracy and speed.</p>

<div class="lab" data-lab="atlas" data-title="The Detection Atlas"><noscript>COCO AP against T4 TensorRT FP16 latency for every detector measured that way, coloured by paradigm, with the Pareto frontier. Appendix C has the same rows as a static table.</noscript></div>

## What the chart says

<div class="cards">
<div class="card p-query"><span class="k">the frontier</span><h4>Query-based detectors hold most of it</h4><p>13 of the 19 frontier points are query set predictors: RF-DETR from 1 ms to 17 ms, then D-FINE, DEIM and LW-DETR. Set prediction needs no NMS, and the latency here covers the whole model, so nothing is left out of the measurement. <a href="19_realtime_detrs_and_vit.html">Ch 19</a></p></div>
<div class="card p-free"><span class="k">below 2 ms</span><h4>Dense anchor-free YOLOs keep the fastest band</h4><p>YOLOv6-N, YOLO11n, Gold-YOLO-N and YOLOv12-N sit on the frontier between 1.3 and 1.7 ms. Their reported latency usually excludes NMS, which adds real time on crowded images (the <a href="46_measuring_latency.html#lab-nmscost">NMS-cost lab</a> models it). <a href="34_yolo_family_performance.html">Ch 34</a></p></div>
<div class="card p-e2e"><span class="k">pre-training</span><h4>Rings mark the data advantage</h4><p>Nine of the 11 frontier points above 45 AP are ringed: they were pre-trained on Objects365 or start from a DINOv2 backbone. A ring means part of the accuracy came from data, not from the architecture, so compare like with like before choosing. <a href="17_large_detectors.html">Ch 17</a></p></div>
</div>

## How to read it

- **Only rows measured on an NVIDIA T4 with TensorRT FP16 are plotted together.** Rows measured on
  other hardware (V100, Jetson, RTX PRO 6000, CPUs, "paper GPU") appear in the table but never on the
  same axes. Mixing hardware is the most common error in published comparisons. The latency axis is
  logarithmic, so equal steps mean equal speed-up ratios.
- **AP** is COCO val2017 AP50:95 unless the row's note says otherwise (LVIS, test-dev, minival).
- **Latency** is as reported by each source, not re-measured. Whether NMS is included differs by source:
  rows marked "needs NMS" usually exclude it (Chapter 34).
- **YOLO26 rows** carry the one-to-many AP (40.9 … 57.5) with latency measured on the one-to-one head.
  Chapter 34's plot uses the matched one-to-one AP.
- **Open-vocabulary and generative detectors are in the table but not on the chart.** Their speed
  depends on the prompt and on how many objects there are, so a single latency number would mislead.
  The [boxes-as-text lab](21_llm_based_detection.html#lab-tokens) shows why.
- **Pre-training** and **licence** columns matter as much as AP (Chapters 34–35). Filter by licence
  before you fall in love with a point.

## The data file

Each row has: `name, family, tier, paradigm, org, year, params_m, gflops, input, coco_ap, latency_ms,
latency_hw, pretrain, license, nms, source, note`. `source` names the paper, README or documentation page the
numbers were copied from. `paradigm` is one of the seven ids used by every figure in the book
(`twostage, anchor, free, e2e, query, open, gen`). The same file generates
[Appendix C — Model Index](./appendix_c_model_index.md) (`tools/build_model_index.py`) and the
accuracy–latency figure in Chapter 34 (`tools/plot_pareto.py`).

To add a model: append a row with its source, keep `latency_hw` exactly `"T4 TRT FP16"` only if the source
measured it that way, and regenerate the appendix and figure.

If the interactive view does not load (for example on the raw GitHub view), use
[Appendix C](./appendix_c_model_index.md), which contains the same rows as a static table.
