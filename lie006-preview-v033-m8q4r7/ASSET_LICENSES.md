# Instrument provenance — 26 November 2026

This is an unpublished development preview. Musical quality and device listening are not accepted yet.

| Instrument | Source and permission | Included state |
|---|---|---|
| Grand Piano — partial preview | Alexander Holm, Salamander Grand Piano V3, CC BY 3.0. Source: https://freepats.zenvoid.org/Piano/ ; mobile conversion: https://github.com/lidge-ai/music2-gen/tree/main/instruments/grand-piano | 20 stereo PCM samples, 10 roots, 2 velocity layers, 32 kHz/16-bit. Every included WAV matches the upstream Git blob. Shortened/faded/resampled by music2. Sparse upper register and short decays are preview limitations; not the requested completed concert grand. |
| Rhodes-style electric piano | Paul Kellett (2008), MDA ePiano; Ricardo Wurmus LV2 port. https://github.com/nphilipp/lv2-mda ; dual MIT/GPL release per upstream README, MIT option used. MIT notice in samples/licenses/MDA-MIT.txt. | Original raw blob SHA-1 4d5dbc5a778f219a467289b78e3a4d7d5b903178 verified; 33 mapped segments, 3 velocity layers, 32 kHz mono. Converted to WAV and 50-sample loop crossfades applied by this project. No JUCE code included. |
| Strings | VSCO 2 Community Edition, Sam Gossner / Versilian Studios, CC0 1.0. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e | Mapping and licence only. No recovered audio. Unavailable; no synthesis substitute. |
| Mellotron | No compatible redistribution permission established | Unavailable; no samples or substitute included. |
| Tonewheel organ and analogue synthesis | Original MIDIum implementation | No third-party recordings. Descriptive instrument labels imply no manufacturer affiliation. |

Salamander attribution: “Salamander Grand Piano V3” by Alexander Holm, licensed under Creative Commons Attribution 3.0 Unported, https://creativecommons.org/licenses/by/3.0/ . Modified for music2 (subset, shortened fades, resampled); further subset selected for this preview. Preserve this notice and samples/licenses/Salamander-README.txt with redistribution.

The interrupted C3v7.wav is truncated (45,000 of 320,044 bytes). Both C3 layers are excluded from packs. The unexplained C4.mp3 is excluded. They remain in source recovery history only. `samples/packs.json` is the authoritative distributable sample allowlist, with SHA-256, size, frame count and loop coordinates. Never package an entire source samples directory blindly.

Sources were checked against upstream repository metadata and notices on this date. Missing downloads are a separate issue from licence permission. No paid samples or external streaming are used. Optional downloads are same-origin files included in the preview. Browser storage may be evicted; the app detects missing files and offers reinstall.

## V0.3 original Tape Strings
Tape Strings uses original additive/detuned synthesis with a gentle pitch wobble and filtered bandwidth. It is inspired by tape-string character; it contains no Mellotron recordings, emulated tape sample set, or third-party instrument code. It is not represented as an authentic sampled Mellotron. The approved grand, tonewheel and analogue instrument definitions and sample files are preserved.

Fake Receipt Regular 4.101 by Ray Larabie, Typodermic Fonts. Public domain (CC0).
https://typodermicfonts.com/public-domain/

MIDIum Receipt Regular 1.000 is a separately named derivative of Fake Receipt
Regular 4.101. New a–z drawings for the MIDIum interface, CC0. The original
font remains available for the printed score. Rebuild with development/receipt.py.

## Noto Sans SC
The bundled regular WOFF2 is the weight 400 instance of Noto Sans SC
from https://github.com/google/fonts/tree/main/ofl/notosanssc.
Copyright 2014–2021 Adobe, with Reserved Font Name "Source".
SIL Open Font License 1.1 is included in fonts/NotoSansSC-OFL.txt.
The font retains the complete source character map.
