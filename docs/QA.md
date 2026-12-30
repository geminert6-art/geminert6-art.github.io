# Quality and verification

This portfolio is a static public website, not a native build of either linked application. The product previews use in-memory synthetic data. NEXUS text edits are not transferred into the OfflineBridge sample; the handoff offers a fixed, authored example, and requires an explicit recipient decision before a simulated transfer. The final receipt is computed by the browser from the sample bytes.

## Independent visual gate

The first review identified weak atmospheric composition and text contrast; both were substantially rebuilt and retested. The second independent review gave these scores:

| Dimension | Round 1 | Round 2 |
| --- | ---: | ---: |
| Craft and cohesion | 8.5 | 9.1 |
| Narrative and transition | 7.0 | 9.0 |
| Mobile readability | 7.6 | 8.8 |
| Interactive demos | 8.7 | 9.2 |
| Visual polish | 7.8 | 8.8 |

These are subjective reviews of actual rendered Chromium views, not universal quality certifications. The second gate passed on widths 320, 393, 820, 1280 and 1440 pixels, with no horizontal document overflow or page exceptions. Follow-up refinements added a real italic typeface, improved short-height hero spacing, enlarged keyboard/touch focus targets, and highlighted the sample handoff.

## What was exercised

- Responsive desktop, tablet and phone-size layouts, including 320px; real keyboard and emulated touch interaction; user text spacing overrides and 200% desktop root text.
- Native chapter links, initial fragments, Back/Forward including restoration of the handoff origin, and early manual scroll respecting user input.
- NEXUS star graph selection, index, search/filtering, bookmarks, note editing, tasks, map zoom and reset.
- Early cross-demo carry before the receiver is mounted; unchanged fixed sample despite editing the visitor's note; explicit review and consent, decline, pause/resume, cancellation, verified receipt, repeated/queued handoffs and resets.
- Local-only CSP, source and screenshot links, independent SHA-256 result, no real device access or foreign runtime requests.
- Decorative layers under normal and reduced motion, worker-disabled path, resizing, offscreen pausing, and original no-JavaScript stills plus accessible source links.
- Custom 404 recovery page and source archive destinations.

The accessibility and acceptance scripts in `qa/` were used alongside focused browser tests. Run the tests against your own local Chromium and optional local axe-core bundle as described in [README](../README.md).

## Limits

The checks were conducted in cloud Chromium with simulated device viewports and CPU/network throttling where noted. Physical phones/computers, Safari and Firefox were not independently exercised. This is not a formal WCAG certification or an assurance of native-app functionality. The separate projects document their release-candidate limitations in their own repositories.

The website has no installer downloads, account system, tracking, permission prompts, actual filesystem integration, actual network file transfer, or paid runtime services. The full-size application screenshots are actual browser captures with synthetic fixture data, and source links point to the publicly available projects.
