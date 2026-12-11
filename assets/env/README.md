# Facade environment

These CC0 HDRIs are used by the graphics settings as environment presets:

| File | Source | License |
| --- | --- | --- |
| `studio_small_03_1k.hdr` | https://polyhaven.com/a/studio_small_03 | CC0 (public domain) |
| `studio_small_09_1k.hdr` | https://polyhaven.com/a/studio_small_09 | CC0 (public domain) |
| `autumn_field_puresky_1k.hdr` | https://polyhaven.com/a/autumn_field_puresky | CC0 (public domain) |
| `sunset_jhbcentral_1k.hdr` | https://polyhaven.com/a/sunset_jhbcentral | CC0 (public domain) |

They are decoded by `src/app/01-hdr-environment.js` and prefiltered with PMREM
for the facade metal reflections. If a file is unavailable, the app falls back
to the built-in room environment. A user-supplied `.hdr` is decoded through the
same RGBE path and stored locally in IndexedDB; it is never uploaded.
