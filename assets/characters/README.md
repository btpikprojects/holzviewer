# Walk-mode character

`business-man.glb` is the third-person walk-mode avatar: Mixamo's realistic
**Joe** character in a dark navy suit, white shirt, blue tie and brown leather
shoes.

- **Model:** Joe (Mixamo / Adobe Fuse character `Ch33`), sourced from the
  [Linzhan/Mixamo-Animations-Characters](https://huggingface.co/datasets/Linzhan/Mixamo-Animations-Characters)
  dataset (`character_refined_glb/Joe.glb`, a glTF conversion of the Mixamo character export).
- **License:** [Mixamo terms](https://www.mixamo.com/#/?page=faq) / Adobe Mixamo
  library assets, free to use in personal and commercial projects as part of a
  product (notice in `LICENSE.txt`). The source character and animation files
  are not redistributed as standalone assets; this project ships only the
  optimized GLB and baked animation tracks needed by the viewer.
- **Rig:** full 65-joint `mixamorig` skeleton including all finger joints for
  both hands (`LeftHandThumb1-4` … `RightHandPinky1-4`), 54,935 triangles across
  9 skinned material parts, one skin. No hand geometry is deformed or hand-posed
  by scripts: the hands use the original Mixamo skinning and real Mixamo clips.
- **Optimization for the web:** textures were resized and recompressed
  (4096² body diffuse/normal → 2048² JPEG, 2048² hair diffuse → 1024² PNG with
  alpha, hair normal → 1024² JPEG; the unused glossiness map was removed) and the
  cloth material was corrected from the conversion's metallic/glossy response to
  matte navy fabric. The GLB went from ~57.9 MB to ~5.4 MB; geometry, skin
  weights and skeleton rest pose are unchanged.
- **Grounding:** the `mixamorigHips` translation tracks in
  `mixamo-animations.json` are adjusted per keyframe from the actual skinned
  sole vertices so the lowest sole touches `y = 0` during Idle and Walk contact
  frames. Run keeps its two flight phases while contact frames touch `y = 0`.
  Jump contact frames touch `y = 0` and its airborne segment is preserved.

## Animations

`mixamo-animations.json` stores four clips exported from Mixamo source FBX files
(`animation_motion/` in the same dataset) and retargeted onto Joe's 65-joint
skeleton by per-bone world-space rotation deltas (rest-pose differences such as
the arm/hand bind orientation are handled by the retarget; no hand-pose
overrides are applied):

| Clip | Mixamo source | Source file | Duration | Playback |
| --- | --- | --- | --- | --- |
| `Idle` | Breathing Idle | `Breathing_Idle.fbx` | 9.933 s (299 frames @ 30 fps) | loops at 1× |
| `Walk` | Walking With A Swagger (`Swagger Walk`) | `Swagger_Walk.fbx` | 2.8 s (85 frames @ 30 fps) | loops at 2×; root motion stripped, sway kept |
| `Run` | Run Forward | `Run_Forward.fbx` | 0.6 s (19 frames @ 30 fps) | loops at 1.05×; root motion stripped |
| `Jump` | Forward Jump | `Forward_Jump.fbx` | 2.433 s (74 frames @ 30 fps) | one-shot; while airborne the clip plays its takeoff-to-touchdown segment (0.8–1.2 s) synced to jump airtime |

Each clip carries 52 bone quaternion tracks (including fingers) plus the
`mixamorigHips` position track. Walk/Run/Jump horizontal root motion is removed
by subtracting the linear horizontal drift from the Hips track, keeping lateral
sway and vertical bob. Loop clips have exact first/last keyframes.

## Runtime

The GLB and animation JSON are loaded locally by
`src/app/03-walk-controller.js`; they are never fetched from a third-party host
at runtime. The model is normalized to 1.8 m, centered on the player's feet and
turned toward movement. `Space` triggers `Jump` and crossfades back to
`Idle`/`Walk`/`Run` on landing.

Review contact sheets are in `docs/walk-animation-check/`:
`walk-closeup-all.jpg`, `walk-upper-body-closeup.jpg`, `idle-run-closeup.jpg`,
`jump-closeup.jpg`, `hands-closeup.jpg` and `feet-closeup.jpg`.
