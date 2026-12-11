---
id: PRD-0001
title: Browser Synth
status: draft
date: "2026-12-10"
---

# PRD-0001: Browser Synth

Draft · Desktop Chrome on macOS · Working title

## Problem

The initial audience is musicians and curious producers who want to shape and perform original sounds without having to understand every synthesis parameter upfront. The primary workflow is **choose a patch → play or latch a chord → shape it by ear → capture a stereo WAV → arrange it in a DAW**.

## Goals

Build a playable software synthesizer for evolving pads, drones, and ambient textures. Start with a web instrument that can turn a held chord into a layer worth keeping in a track. Grow toward a sound-design studio as the need for layers and coordinated movement emerges.

## Non-goals

First-release scope ends at one instrument and stereo output. Additional synthesis engines, layering, automation editing, stem export and desktop distribution are later milestones. Phrase arrangement and a general-purpose plugin host sit outside the current product direction.

## Requirements

### First release

| Area | Scope |
| --- | --- |
| Voice | Eight-note polyphony as an initial target, two oscillators and a sub oscillator per voice, resonant low-pass filter, amp envelope, slow modulation and shared reverb. Tune the voice before adding another synthesis engine. |
| Play | On-screen and typing keyboards, chord latch, optional per-note pitch bend from the edges of the on-screen keys, and a clear way to release all notes. MIDI input follows the first audio prototype and is useful for performance testing. |
| Shape | A few well-differentiated starting patches and immediate controls for tone, movement and space. Let users adjust the underlying parameters as the instrument takes shape. |
| Recall | Save and reopen a patch locally. Use stable parameter IDs and a versioned patch format from the first saved preset. |
| Capture | Record a live pass, including note changes and knob movements, and download a stereo WAV. Fixed-length, repeatable offline rendering is a separate follow-on workflow. |

### Modularity and extensibility

| Boundary | Responsibility | Extension check |
| --- | --- | --- |
| Patch model | Serializable engine type, parameter values, modulation assignments and stable references to any future source assets. Own defaults, versioning and migrations. | An earlier preset still opens with the intended values after a parameter is added. |
| Parameter definitions | Stable ID, name, unit, range, default and scaling. Declare modulation support where relevant. Runtime DSP still owns smoothing and applies values on its audio timeline. | A parameter can appear in the UI and be saved without duplicating its range or default. |
| Instrument engine | Own note lifetime, voice allocation, audio scheduling, DSP and output. Accept note and parameter commands and report lightweight status. | Changing the audio implementation preserves the editor's note and parameter interface. |
| Host adapters | Connect browser playback, local files, capture and input devices to the instrument. The engine's public control surface uses instrument concepts instead of browser objects. | Adding MIDI input reuses the same note commands as the typing keyboard. |
| Studio layer | Compose instrument instances, shared sends and recorded gestures when layering is warranted. | Add a second layer without teaching the underlying voice about scenes or the mixer. |

Start with a fixed signal path and explicit module boundaries in one codebase. Introduce a shared engine contract through the first real implementation. Use a second source, such as a granular voice with a sample dependency, to test whether that contract holds before investing in arbitrary routing or a plugin SDK.

The browser implementation starts with TypeScript and built-in Web Audio nodes. Move DSP into an AudioWorklet when profiling or a desired sound justifies custom processing. A later Tauri host can keep the editor and patch model while routing note and parameter commands to native DSP. Rust can be evaluated for the browser via WebAssembly, for native audio, or both. A replacement engine needs sound and timing parity checks for existing patches. Shared data and commands make that transition possible while the DSP itself may need to be rewritten.

### Interface and design system

Start with one playable screen and a small set of typography, spacing and colour tokens. Develop the parameter control first. It should show the editable base value and the modulation range distinctly, support fine adjustments, expose units, and have a predictable reset and keyboard interaction.

Watch what users actually reach for while a chord is latched. Use that to settle which controls are prominent, which belong together, and which details can sit behind a panel. Formalise the controls and modulation display once they work on two different patches. Use parameter definitions to share behaviour across knobs, sliders and future MIDI mappings while retaining control over each panel's layout.

The display shows a live trace of the output signal, so the player can see the sound move.

## Success criteria

1. **Audio prototype.** One expressive pad, playable in Chrome with an on-screen keyboard and latch. Verify that long notes evolve, adjustments sound smooth and all notes release correctly.
2. **Usable instrument.** Add distinct presets, patch recall and live WAV capture. Verify that a producer can make a texture they would keep in a track within a minute of choosing a patch, then play the exported take in a DAW and hear the intended gestures.
3. **Extension test.** Add a second source or engine internally. Check that parameter controls, preset recall and capture still work through their existing boundaries. Decide whether the next user-facing improvement is an additional engine or a layer mixer.
4. **Studio expansion.** Add independent layers, coordinated movement and aligned stems when sessions repeatedly call for them. Consider desktop packaging when installability, device control or measured audio performance warrants it.

Record the test MacBook, Chrome version and audio setup. Run a repeatable stress patch with sustained chords, long releases and active UI interaction. Check for dropouts and audible clicks before increasing polyphony or effects complexity. Treat desktop packaging and native DSP as separate decisions.

## Open decisions

- Which second source best extends the instrument's sound, granular or wavetable?
- Is live capture enough for early users, or do they also need reproducible offline takes or seamless loops?
- Which controls earn permanent space after real playing sessions, and which make sense as per-patch macros?
