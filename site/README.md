# boardpond.com

The website: plain HTML built by one Node script with no dependencies, deployed to GitHub Pages by `.github/workflows/pages.yml`.

```bash
node site/build.mjs                 # builds site/dist
npx serve site/dist                 # preview at http://localhost:3000
```

- **Content** lives in `build.mjs`: the home page, download page, comparison pages (`COMPARISONS`), privacy policy and terms. Styles are in `assets/site.css`, and the cookie banner, OS detection and demo player in `assets/site.js`.
- **Version** shown on the site comes from `apps/web/package.json`. Each release redeploys the site once its downloads are published.
- **Demo videos** in `assets/demo/` are recorded from the real app. Run `pnpm dev`, then `node site/tools/record-demos.mjs`, which needs Chrome and ffmpeg. The same tool renders `docs/screenshot.png` (`screenshot`) and the social card `assets/og.png` (`og`).
- **Cookies:** the site sets none of its own except the consent choice. To ever add analytics, load it from `OPTIONAL.analytics` in `site.js` so it only runs after consent, and list it in the privacy policy first.
- **Domain:** `boardpond.com` (the build writes `CNAME`).
