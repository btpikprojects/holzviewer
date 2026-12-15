# Walk-mode character

`business-man.glb` is the third-person walk-mode avatar: a high-detail,
rigged businessman in a navy pinstripe three-piece suit, white shirt, orange
tie and tan leather shoes.

- **Model:** Businessman (Rigged) by [Grab3D](https://grab3d.com/models/characters/businessman)
- **Source page:** https://grab3d.com/models/characters/businessman
- **Download URL:** https://grab3d.com/dl/businessman-rigged/businessman-rigged.glb
- **License:** [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (public domain; full text in `LICENSE.txt`)
- **Origin note:** AI-assisted base mesh/textures (Meshy), cleaned up, rigged, textured and checked in Blender by Grab3D, as disclosed in `LICENSE.txt`.
- **Geometry:** 233,099 triangles, one skinned mesh, ~12.5 MB GLB with 1K PBR textures.
- **Animations:** rigged `walk` and `run` clips; the app builds an `Idle` clip from those poses (mirror-average of opposite walk phases plus subtle breathing/sway) when the model has no native idle clip.

The GLB is loaded locally by `src/app/03-walk-controller.js` via `GLTFLoader`;
it is never fetched from a third-party host at runtime.
