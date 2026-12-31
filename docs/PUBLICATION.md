# Publishing Common Ground

**Canonical site:** [geminert6-art.github.io](https://geminert6-art.github.io/)  
**Site source:** [geminert6-art/geminert6-art.github.io](https://github.com/geminert6-art/geminert6-art.github.io)

Common Ground is one static, public GitHub Pages site. It is not a hosted instance of any application. There is no server component, account, hosting build step or analytics integration. The canonical CSS files are embedded in the two HTML entry pages using qa/embed-site-css.py before review; run the script and its --check option after any CSS changes. Static original landscape plates remain available when optional drawing or JavaScript fails. The query ?lite=1 uses the static artwork and keeps the ordinary project demonstrations.

## Publish or update

1. Use the user-site repository `geminert6-art/geminert6-art.github.io`. If it already hosts other content, review it before making changes. Never replace unrelated files to deploy this portfolio.
2. In **Settings → Pages**, select **Deploy from a branch**, then `main` and `/ (root)`, and save. Keep `.nojekyll`, `index.html`, `css/`, `js/`, and `assets/` at the root, along with `robots.txt` and `sitemap.xml`.
3. Push the reviewed site update to `main`. Wait for the Pages deployment to finish, then open the **canonical site** above in a fresh browser. A successful Git push by itself does not establish that Pages has deployed.
4. Verify the three project sections, the existing two synthetic preview flows, actual CUT film playback and repository links. Check a narrow touchscreen-sized viewport, keyboard navigation and a reduced-motion session. With JavaScript disabled, project information and source links should remain usable.
5. Check the [share image](https://geminert6-art.github.io/assets/share-card.png), [crawl policy](https://geminert6-art.github.io/robots.txt), and [sitemap](https://geminert6-art.github.io/sitemap.xml). The share image is an original 1,200 × 630 PNG and must be reachable without authentication. Link-preview services may retain the previous image after deployment.

The sections are fragments of the same page, not separate sitemap documents. If the public hostname changes, update the page's social/canonical URLs, `robots.txt`, `sitemap.xml`, and this document together. For local review, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open `http://127.0.0.1:8000/`. Use HTTP rather than opening the HTML file directly, so browser modules can load.

## Public project destinations

| Project | Application source | Download |
| --- | --- | --- |
| NEXUS | [geminert6-art/NEXUS](https://github.com/geminert6-art/NEXUS) | [Source ZIP, main](https://github.com/geminert6-art/NEXUS/archive/refs/heads/main.zip) |
| OfflineBridge | [geminert6-art/OfflineBridge](https://github.com/geminert6-art/OfflineBridge) | [Source ZIP, main](https://github.com/geminert6-art/OfflineBridge/archive/refs/heads/main.zip) |
| CUT | [geminert6-art/CUT](https://github.com/geminert6-art/CUT) | Repository and current development status only; no unverified installer or source archive promise. |

The archives are **source code**, not installers or immutable release snapshots. NEXUS and OfflineBridge publish original code under Apache-2.0; bundled dependencies retain their respective licenses. See the corresponding repository for build requirements and notices. The portfolio does not link to private file shares or distribute APKs, executables, credentials, device identities, pairing invitations, or real user files. CUT’s separately verified original film is a public-intended demonstration, not an application download.

## What the visitor is seeing

- **NEXUS:** The interactive star map is a small, synthetic example inspired by the application's interface, not a live filesystem. It cannot read, launch, or edit anything on a visitor's device. Separate screenshots are from an actual app UI running with synthetic fixtures. NEXUS 1.0.2 is a developer release candidate; successful physical Windows/WebView2 and Android launches and real-device synchronization are not certified by this portfolio. See the [NEXUS verification record](https://github.com/geminert6-art/NEXUS/blob/main/docs/VERIFICATION.md).
- **OfflineBridge:** The transfer preview uses sample file names, simulated devices, and simulated progress. Accepting a preview does not pair devices, read files or transfer bytes. Cloud browser fixtures are not a substitute for testing two physical devices and local routers. R12 is a release candidate, not a publisher-certified store build. See the [hardware acceptance checklist](https://github.com/geminert6-art/OfflineBridge/blob/main/docs/DEVICE_VALIDATION.md).
- **CUT:** Actual authenticated local editor workbench screenshots with original procedural clips; the displayed 11-second 720p film was imported, trimmed, captioned, and independently verified by CUT. Native app/device certification and operating-system or screen-reader testing remain outside this site’s evidence. The portfolio is static, has no editing backend, and does not transfer media between the three apps. The film is silent; the visible caption transcript and extracted local WebVTT match the verified export. The CUT link points to the actual public development repository, not an unverified archive or installer.
- **Social preview:** The orbital chart, layered evergreen valley and footbridge are original, seeded artwork rendered with the site's local licensed fonts. The final image is a static asset; no chart or artwork generator runs in a visitor's browser. To rebuild it, run `python3 qa/generate-share-card.py` in a development environment with Python Playwright and Chromium. If needed, set `CHROME_BIN` to a compatible local Chromium executable. No remote images or fonts are fetched.
