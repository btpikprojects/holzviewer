# Facade environment

`studio_small_03_1k.hdr` is a CC0 HDRI from Poly Haven:

- Source: https://polyhaven.com/a/studio_small_03
- License: CC0 (public domain)

It is decoded by `src/app/01-hdr-environment.js` and prefiltered with PMREM for
the facade metal reflections. If the file is unavailable, the app keeps the
built-in room environment as a fallback.
