# Broudio

[Play Broudio](https://conorluddy.github.io/broudio/)

A polyphonic ambient pad for desktop Chrome. Run `npm ci` and `npm start`, then open http://localhost:8000. Hold Z, C and B for a C major chord. Turn on Latch to sustain it while adjusting Tone, Movement and Space. Choose House, Techno, or DnB in the header and press Play beat to start its loop. Edit BPM and press Enter to set the tempo. During playback, tempo edits land on the next beat and kit changes land on the next bar.

Play the four drum pads with A, F, K, and the apostrophe key. Drum level balances live hits and the loop against the synth. Record captures the combined stereo output independently of listening volume. Stop beat leaves the chord and recorder running. Escape stops the beat and releases held notes.

The browser loads static HTML, CSS and compiled ES modules. The patch and parameter definitions live in `src/model.ts`, the Web Audio instrument in `src/engine.ts`, and the custom parameter element and keyboard adapters in `src/app.ts`.

For GitHub Pages, select **GitHub Actions** under **Settings → Pages**. The included workflow publishes `dist/` on pushes to `main` or manual dispatch. Relative asset URLs support repository subpaths.
