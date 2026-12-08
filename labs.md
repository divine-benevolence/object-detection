---
title: "The Lab Bench"
description: "All 16 interactive labs in one place: the seven-paradigm comparator, the detector genome, IoU, assignment, NMS, AP, boxes as tokens, the Detection Atlas and deployment arithmetic."
wide: true
---

[← Back to Table of Contents](./README.md)

# The Lab Bench

<p class="hh-dek">Sixteen instruments, each a small, exact model of one idea. Their arithmetic is a set of pure functions in <code>assets/js/od-core.js</code>, tested by <code>tools/test_labs.js</code> against the numbers printed in the chapters. Every lab has guided experiments, a link button that puts its exact configuration in the URL, and figure and data export. Each one also appears in its own chapter, next to the text that explains it.</p>

{%- assign kinds = "paradigms|How the paradigms differ|Start here. The same scene, the same six decisions and the same two detectors compared across all seven paradigms.;foundations|The shared mechanics|Every detector, whatever its paradigm, matches boxes, assigns targets, pays a loss, removes duplicates and is scored. These labs take each step apart.;systems|Deployment numbers|What the paradigm choice costs on real hardware: measured latency, the NMS bill, memory on a microcontroller and pixels on a small object." | split: ";" %}

<div class="bench">
{%- for k in kinds %}{%- assign kp = k | split: "|" %}{%- assign group = site.data.labs | where: "kind", kp[0] %}
{%- for lab in group %}
<a href="#lab-{{ lab.name }}"><span class="wk">{{ lab.kind }}{% if lab.ch contains "_" %} · ch {{ lab.ch | split: "_" | first }}{% endif %}</span><b>{{ lab.title }}</b>{{ lab.desc }}</a>
{%- endfor %}{%- endfor %}
</div>

{% for k in kinds %}{% assign kp = k | split: "|" %}
## {{ kp[1] }}
{: #{{ kp[0] }}}

<p class="lab-lead">{{ kp[2] }}</p>

{% assign group = site.data.labs | where: "kind", kp[0] %}{% for lab in group %}
<div class="lab" data-lab="{{ lab.name }}" id="lab-{{ lab.name }}"><noscript>{{ lab.desc }}</noscript></div>
<p class="lab-note">{% if lab.ch contains "_" %}From <a href="{{ lab.ch }}.html#lab-{{ lab.name }}">Chapter {{ lab.ch | split: "_" | first | plus: 0 }}</a>, where the text explains it.{% else %}Also on <a href="{{ lab.ch }}.html">its own page</a>, with notes on how to read it.{% endif %}</p>
{% endfor %}{% endfor %}
