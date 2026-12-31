# Common Ground — Geminert6

A continuous illustrated portfolio of three local-first projects: an orbital workspace for your ideas, a private bridge for your files, and CUT, a developing creative workbench.

**Website:** https://geminert6-art.github.io/

- [NEXUS](https://github.com/geminert6-art/NEXUS) — local-first spatial workspace for notes, files, projects and tasks.
- [OfflineBridge](https://github.com/geminert6-art/OfflineBridge) — private peer-to-peer file transfers and scoped reconciliation.
- [CUT](https://github.com/geminert6-art/CUT) — a developing local video editor with precise timeline edits, captions, standalone voiceover, editable project packages, and verified supported MP4 exports.

## Run locally

This is a static HTML, CSS and ES-module site. No package install, API keys, build service or backend are required. Serve the repository over HTTP so browsers can load the modules:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/. Use `npm run check` (with Node installed) to check JavaScript syntax. The portfolio has no external runtime dependency, analytics or sign-in. Canonical CSS lives in css/ and is deterministically embedded in the HTML to remove render-blocking stylesheet requests. After editing CSS, run python3 qa/embed-site-css.py and verify with python3 qa/embed-site-css.py --check.

The NEXUS and OfflineBridge interactions are explicitly labeled synthetic previews, not web ports of the native applications. They do not access personal files, pair real devices or transfer files. The full-size product screenshots are captured from the actual browser interfaces using synthetic test data. CUT is an actual editor screenshot and original silent 11-second exported film, not another simulated interactive editor on this website. Native-device support and production certification are not implied by the captures. Consult the respective project repositories for current source, build and device-test status.

## Site design

The route starts with a seeded orbital illustration, travels through an atmospheric descent into a forest valley, follows the story of a sample file across a woodland footbridge, and then enters the graphite-and-amber CUT workbench, where the same landscapes appear in an actually edited film. The illustrations are generated locally by the decorative Canvas modules; native scroll, keyboard navigation, reduced-motion preferences, and a usable no-JavaScript page are preserved. Original static plates are always available until a decorative canvas has actually painted and remain as fallbacks if scripts or contexts fail. Touch, narrow, low-memory, reduced-motion and data-saving visitors get original static illustrations by default: no procedural canvases or rendering workers are imported. `?lite=1` forces the same static artwork while preserving the interactive demonstrations. `/lite.html` is an independent, script-free overview with only ordinary links and original artwork. Wide desktop visitors retain animated procedural art.

See [publication instructions](docs/PUBLICATION.md), [design references](docs/REFERENCES.md), and [asset provenance and licenses](docs/ASSET-NOTICES.md).

NEXUS and OfflineBridge are Apache-2.0 projects, and CUT is a developing open-source project linked to its own repository. This repository is the portfolio website, not the application source. The included fonts retain their original licenses in `assets/licenses/`.

## Browser acceptance checks

The `qa/` folder contains repeatable, loopback-only browser checks and the original artwork render helpers. To run the browser suite, install Python Playwright and Chromium in your development environment, and supply a local axe-core bundle for the accessibility scan:

```sh
python qa/check_site.py --browser /path/to/chromium --axe /path/to/axe.min.js
```

To verify the CUT chapter, exact preserved screenshots and sample film, native playback and caption track, responsive layout and local-only media loading, use qa/check_cut.py with the same local Chromium and axe paths.

For slow-network, blocked-script, missing-canvas, context loss and lightweight recovery checks, use qa/check_mobile_resilience.py.

For frame timing, larger text, keyboard and contrast probes, use `qa/access-perf.py` with the locally installed toolchain described at the top of that script. These are website tests, not certification of the native NEXUS or OfflineBridge applications.
