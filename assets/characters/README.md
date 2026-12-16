# Walk-mode character

`business-man.glb` is the third-person walk-mode avatar: a high-detail,
rigged businessman in a navy pinstripe three-piece suit, white shirt, orange
tie and tan leather shoes.

- **Model:** Businessman (Rigged) by [Grab3D](https://grab3d.com/models/characters/businessman)
- **Source page:** https://grab3d.com/models/characters/businessman
- **Download URL:** https://grab3d.com/dl/businessman-rigged/businessman-rigged.glb
- **License:** [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) (public domain; full text in `LICENSE.txt`)
- **Origin note:** AI-assisted base mesh/textures (Meshy), cleaned up, rigged, textured and checked in Blender by Grab3D, as disclosed in `LICENSE.txt`.
- **Geometry:** 233,099 triangles, one skinned mesh, ~12.5 MB GLB with 1K PBR textures. The bind-pose hand geometry is relaxed for the viewer: the four fingers are drawn together and curled toward the palm, and the thumb is tucked alongside the index finger; the hand vertices keep their original `Hand` bone weights.
- **Grounding:** the `Hips` translation tracks in `mixamo-animations.json` are adjusted per keyframe so the lowest sole vertex touches `y = 0` during Idle and Walk (Run keeps its flight frames while contact frames touch `y = 0`).

## Animations

`mixamo-animations.json` stores the `Idle`, `Walk` and `Run` cycles retargeted
onto this model's 24-bone skeleton (root motion removed, Hips kept to vertical
bob, 30 fps for locomotion and 15 fps for the slow idle):

| Clip | Mixamo source | Source file | Duration |
| --- | --- | --- | --- |
| `Idle` | Neutral Idle | `anim/Neutral_Idle.glb` from [MisterYI/deevid-mixamo-assets](https://github.com/MisterYI/deevid-mixamo-assets) | 8.75 s |
| `Walk` | Walk | `examples/models/gltf/Soldier.glb` from [three.js](https://github.com/mrdoob/three.js) (Mixamo Y-Bot clips) | 1.033 s |
| `Run` | Run | `examples/models/gltf/Soldier.glb` from three.js (Mixamo Y-Bot clips) | 0.7 s |

The clips are from [Mixamo](https://www.mixamo.com/) and are used as animation
data in the viewer under Adobe's Mixamo terms (free for personal and commercial
projects as part of a product). The source models and their meshes are not
shipped here; only the retargeted keyframe tracks for this skeleton are stored
in `mixamo-animations.json`. The source `Soldier.glb` rig faces the opposite
world direction from the businessman model, so its root is yaw-corrected to
`+Z` before retargeting; this keeps left/right limb axes, shoulders and arm
twist aligned with the target skeleton.

The GLB and animation JSON are loaded locally by
`src/app/03-walk-controller.js`; they are never fetched from a third-party host
at runtime.
