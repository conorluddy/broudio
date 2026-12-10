# Broudio

[Play Broudio](https://conorluddy.github.io/broudio/)

A polyphonic ambient pad for desktop Chrome. Run `npm ci` and `npm start`, then open http://localhost:8000. Hold A, D and G for a C major chord. Turn on Latch to sustain it while adjusting Tone, Movement and Space. Escape releases every held note.

The browser loads static HTML, CSS and compiled ES modules. The patch and parameter definitions live in `src/model.ts`, the Web Audio instrument in `src/engine.ts`, and the custom parameter element and keyboard adapters in `src/app.ts`.

For GitHub Pages, select **GitHub Actions** under **Settings → Pages**. The included workflow publishes `dist/` on pushes to `main` or manual dispatch. Relative asset URLs support repository subpaths.
