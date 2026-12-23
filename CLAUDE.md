# CLAUDE.md: Object Detection, the complete guide

Instructions for any assistant (or person) editing this repository. PROMPT.md is the authoring spec.

## Standing rules from the owner

1. **The last page is always the references page.** `sources.md` stays the final entry of `_config.yml` → `navigation`. It
   is generated from the `## References` table of every page and `tools/sources_extra.yml`: add the source there and run
   `python3 tools/build_sources.py`. Appendix F is the reading list by theme, chosen by hand.
2. **The appearance selector is a paint-palette icon, icon only** (`#prefsOpen`). Never a label, never "Aa".
3. **Be creative and visual.** Chapters have figures and live labs, and end with a summary for a ten-year-old with
   something to try (`_data/ten.yml`, printed by `_includes/ten.html`).
4. **Nothing appears out of nowhere.** The Big Picture comes first.
5. **Numbers are honest.** Computed, printed by code that ran, or cited with a date. Simulated figures say so.
6. **Plain words** in everything new. No hype, no emoji. No inline `style=` in Markdown.

## Build and check

```bash
bundle exec jekyll build --baseurl /object-detection     # LC_ALL=C.UTF-8
python3 tools/check_site.py _site /object-detection      # sources, data, links, JSON
python3 tools/check_reader.py _site /object-detection    # the rules above
python3 tools/build_sources.py --check                   # sources.md matches the References tables
python3 tools/build_model_index.py --check               # Appendix C matches detectors.json
node tools/test_labs.js                                  # lab arithmetic
node tools/test_bigpic.js                                # the drawing, and every number in its text (bigpic.facts.js)
(cd code && pytest -q)                                   # companion code against torchvision and pycocotools
```

## Layout

- The Big Picture is one drawn street. Text in `_data/bigpic.yml`, drawing in `assets/js/bigpic.js`, camera in `tour.js` and
  `tour.css` (shared with sibling guides; the `--t-*` colours and the `bp-` classes at the end of `tour.css` are this
  guide's). Frames, scores, NMS and AP come from `od-core.js`, the functions of the labs.
- `_data/paradigms.yml` and `OD.PARADIGMS`: the seven paradigms. `_data/labs.yml` lists every lab.
- `warmth.js` (the sepia slider) and `footbar.js` (star, bookmark, share, cite, visitor count) are the same file in every
  guide: change them everywhere at once. `_includes/seo.html` writes the preview card and citation tags.
