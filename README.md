# Common Ground — Geminert6

A continuous illustrated portfolio of two open-source projects: an orbital workspace for your ideas and a private bridge for your files.

**Website:** https://geminert6-art.github.io/

- [NEXUS](https://github.com/geminert6-art/NEXUS) — local-first spatial workspace for notes, files, projects and tasks.
- [OfflineBridge](https://github.com/geminert6-art/OfflineBridge) — private peer-to-peer file transfers and scoped reconciliation.

## Run locally

This is a static HTML, CSS and ES-module site. No package install, API keys, build service or backend are required. Serve the repository over HTTP so browsers can load the modules:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/. Use `npm run check` (with Node installed) to check JavaScript syntax. The portfolio has no external runtime dependency, analytics or sign-in.

The NEXUS and OfflineBridge interactions are explicitly labeled synthetic previews, not web ports of the native applications. They do not access personal files, pair real devices or transfer files. The full-size product screenshots are captured from the actual browser interfaces using synthetic test data. The applications remain release candidates: consult the respective project verification documents for hardware limitations and build instructions.

## Site design

The route starts with a seeded orbital illustration, travels through an atmospheric descent into a forest valley, and follows the story of a sample file across a woodland footbridge. The illustrations are generated locally by the decorative Canvas modules; native scroll, keyboard navigation, reduced-motion preferences, and a usable no-JavaScript page are preserved.

See [publication instructions](docs/PUBLICATION.md), [design references](docs/REFERENCES.md), and [asset provenance and licenses](docs/ASSET-NOTICES.md).

The two linked application repositories are Apache-2.0 projects. This repository is the portfolio website, not the application source. The included fonts retain their original licenses in `assets/licenses/`.

## Browser acceptance checks

The `qa/` folder contains repeatable, loopback-only browser checks and the original artwork render helpers. To run the browser suite, install Python Playwright and Chromium in your development environment, and supply a local axe-core bundle for the accessibility scan:

```sh
python qa/check_site.py --browser /path/to/chromium --axe /path/to/axe.min.js
```

For frame timing, larger text, keyboard and contrast probes, use `qa/access-perf.py` with the locally installed toolchain described at the top of that script. These are website tests, not certification of the native NEXUS or OfflineBridge applications.
