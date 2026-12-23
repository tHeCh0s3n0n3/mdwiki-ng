# AGENTS.md

Guidelines and non-obvious constraints for working on **MDWiki-ng**.

## Core Invariant: Single-File Output
- The project builds a single, completely self-contained HTML file at `dist/index.html` with **no external or CDN runtime dependencies**.
- Do not introduce code-splitting or emit separate JS, CSS, image, or font files into `dist/`. Keep JS/CSS inlining enabled (`inline: true`) and use `type: 'asset/inline'` for any bundled assets.

## Build, CI & Verification
- **Build:** `./build.sh` (or `./build.sh -v` for verbose webpack output; wraps `npm run build` / `npm run buildv`).
- **Tests:** There is currently no automated test suite (`npm test` exits `1`). Verify changes by confirming:
  1. `./build.sh` exits `0` and `dist/` contains only `index.html`.
  2. Styles and scripts are inlined properly in `dist/index.html` and parse cleanly.
- **Release CI (`.github/workflows/build_mdwiki-ng.yml`):** Triggered on `v*` tags; runs `npm ci` and `bash ./build.sh` on Node `lts/*` (`.nvmrc`) and uploads `dist/index.html` to the GitHub Release. Always keep `package-lock.json` committed and in sync with `package.json`.

## Webpack & Template Quirks
- **HTML entry point:** `webpack.config.js` uses `html-bundler-webpack-plugin` with `src/index.tt.html` as the entry point (not `src/js/app.js`). `src/index.tt.html` references `./js/app.js`, and CSS imported inside `src/js/app.js` is automatically extracted and inlined.
- **Asset resolution in comments & runtime files:** `html-bundler-webpack-plugin` resolves `<link href="...">` attributes even inside HTML comments, and fails the build if a referenced file does not exist in `src/`. Runtime-only paths (such as `favicon.ico`, which users deploy next to `index.html`) must remain excluded via the `sources` filter in `webpack.config.js`.
- **`marked` dependency placement:** `marked` is imported at runtime by `src/js/app.js` and `src/js/main.js` and bundled into `dist/index.html`, even though it is listed under `devDependencies` in `package.json`. Do not treat it as an unused build-only dependency.

## Dependency Hygiene
- Keep `npm audit` at **0 vulnerabilities** (Dependabot monitors this repository).
- Never run `npm audit fix --force` blindly; inspect proposed changes first to avoid silent major upgrades or harmful downgrades.
- `package.json` uses `allowScripts` for `@fortawesome/*` postinstall scripts; update those entries if upgrading FontAwesome packages.
