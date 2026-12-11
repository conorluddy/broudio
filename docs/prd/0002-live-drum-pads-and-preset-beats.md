---
id: PRD-0002
title: Live drum pads and preset beats
status: draft
date: "2026-12-11"
---

# PRD-0002: Live drum pads and preset beats

## Problem

The live capture workflow in PRD-0001 lets players sustain a chord and shape it. Adding percussion currently requires another instrument or a second pass in a DAW.

## Goals

Play and capture a chord, a genre beat, and spontaneous drum fills together.

## Non-goals

Pattern editing, MIDI drum mapping, song arrangement, and separate drum stems are follow-ons.

## Requirements

1. Offer House, Techno, and DnB kits with four playable hits, a one-bar beat, and a suggested tempo.
2. Place the genre, BPM, and beat transport in the header. Quantize genre changes to bars and tempo changes to beats during playback.
3. Support immediate pointer and keyboard hits and a shared drum level. Restore the selected genre, tempo, and drum level across visits.
4. Capture the mixed performance in the existing stereo WAV recorder independently of monitoring level.

## Success criteria

A player can start with percussion alone, latch a chord, play a fill, change tempo, and stop the beat while the chord and recorder continue. The exported take retains the performance timing and mix.
