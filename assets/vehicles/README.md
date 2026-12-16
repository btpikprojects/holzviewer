# Walk-mode vehicle

`porsche-taycan-gts.glb` is the drivable car used in walk mode: a detailed
Porsche Taycan GTS 2022 four-door sedan in metallic grey with tinted clear
glass, a transparent rear window with a dark frit border, dark interior, black
tyres, gunmetal rims, red brake calipers, brushed steel discs, license plates,
Porsche crests and red rear lights.

## Source and licensing

- **Source model:** user-provided 3ds Max scene `Porsche-Taycan GTS 2022
  Corona.max` from archive `4782896.63b1da93103a2` (a 106-object, mostly quad
  car model with a V-Ray sibling scene and six textures in `maps/`).
- **Author watermark:** the source preview image reads "DESIGN BY DENNGUYEN
  (3DSMAX | DENNGUYEN)".
- **License:** not verified. The source archive did not include a license
  document, so no open license (and no CC BY claim) is made here. Contact the
  original author for terms before redistributing or using the model
  commercially. See `LICENSE.txt`.
- **Credit line:** `Porsche Taycan GTS 2022 (3ds Max scene, Corona.max);
  source archive 4782896.63b1da93103a2; preview watermark DESIGN BY DENNGUYEN
  (3DSMAX | DENNGUYEN); license not verified; converted MAX->FBX via AnyConv,
  adapted for HolzViewer (welded quad topology, rebuilt PBR materials, 6 maps
  applied, wheel/steering nodes, metre scale)`.

## Import and adaptation for HolzViewer

- 3ds Max is not installed on the build machine, so `Porsche-Taycan GTS 2022
  Corona.max` was converted to FBX through AnyConv (`Porsche-Taycan GTS 2022
  converted.fbx`, 94.8 MB) and imported into Blender 5.2. The editable
  Blender result (`Porsche-Taycan GTS 2022 converted.blend`) is kept alongside
  the source scene; the conversion service dropped the original materials and
  textures, so all materials and texture assignments were rebuilt in Blender.
- Transformed to metres, Z-up, front toward -Y in Blender (+Z in glTF),
  centred and grounded on its tyres (2.095 × 4.831 × 1.332 m, W × L × H).
- Duplicate FBX vertices welded at 2 × 10⁻⁵ m: **1,618,238 → 362,142
  vertices**, and 100 degenerate triangles dropped (**464,400 → 464,300
  polygons**: 224,958 quads, 239,302 triangles, 40 pentagons). Decoded artist
  corner normals from the source FBX are re-applied as vector custom normals
  after welding/splitting (a 60° angle-based smooth fallback is used only if a
  mesh has no custom normals), keeping UV maps intact; welding with Blender's
  encoded normal attribute directly is avoided because it skews normals.
- The steering wheel (16 connected components, 27,853 polygons: rim trim,
  airbag pad, hub housing, spoke pods and buttons) is separated from the
  dashboard `Object388` into its own `Steering_Wheel` mesh node, pivoted at the
  rim centre with its local Z aligned to the steering column (away from the
  driver; rotates around local Z in glTF / local Y on the Blender empty).
- Wheels are split into `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` mesh
  nodes with pivots at the hubs and no static rotation; each wheel carries its
  tyre, 7 rim parts and centre crest. Brake discs and calipers stay in `Body`
  (static, they do not spin with the wheels). Driver side is +X in glTF
  (+Z forward).
- Materials rebuilt: 14 PBR materials (`Body_Paint_Grey`, `Glass_Clear`,
  `Glass_Rear_Mask`, `Interior_Dark`, `Tire_Rubber`, `Rim_Metal`,
  `Brake_Disc_Brushed`, `Brake_Caliper`, `Trim_Black`, `Chrome_Badge`,
  `Headlight_Lens`, `Taillight_Red`, `License_Plate`, `Crest_Logo`).
  `Body_Paint_Grey` is metallic grey: linear base colour `[0.105, 0.112,
  0.120]`, metallic 0.55, roughness 0.32, clearcoat 0.6 / 0.05.
  `Glass_Clear` is alpha-blended at 0.18; `Glass_Rear_Mask` uses an RGBA
  texture whose alpha is 0.96 on the black frit border and 0.18 on the glass
  centre (in the Blender source this is built from the black/white
  `car glass BACK.jpg` mask through RGB-to-BW → Map Range → Alpha and
  ColorRamp → Base Color).
- All six source maps from `maps/` are applied:
  - `car_number.jpg` → `License_Plate` (front and rear plates `Object806` /
    `Object807`);
  - `porsche-logo-png-5a355a0ebdfec8.4754316315134459027782.jpg` →
    `Crest_Logo` (front hood crest + four wheel centre caps);
  - `car.jpg` → `Brake_Disc_Brushed` (radial brushed steel base colour,
    metallic 1.0) on the four brake discs;
  - `car_tyre_bump.jpg` → tyre sidewall bump in the Blender Bump node
    (strength 0.45, distance 0.01) and a derived tangent-space normal map for
    glTF (`Tire_Rubber.normalTexture`, gain 1.2);
  - `car_headlight_bump.png` → headlight/DRL lens bump in Blender (strength
    0.22, distance 0.003) and a derived tangent-space normal map for glTF
    (`Headlight_Lens.normalTexture`, gain 4.0);
  - `car glass BACK.jpg` → rear-glass frit mask (`Glass_Rear_Mask`; linear
    ColorRamp + Map Range in Blender, derived RGBA PNG texture in the GLB).
- Body, interior, glass, lights, brakes, trim and badges are merged into the
  `Body` mesh (12 primitives); each wheel has 3 primitives (tyre, rim, crest);
  `Steering_Wheel` has 1 primitive. Total 25 primitives across 6 meshes.

## Asset summary

- **File:** `porsche-taycan-gts.glb`, 20,479,308 bytes, 689,338 triangles,
  14 materials, 6 embedded texture images (PNG/JPEG), no external URIs and no
  decoders required (`extensionsRequired` unset; only
  `KHR_materials_clearcoat` and `KHR_materials_specular` used).
- **Dimensions (metres):** 2.095 × 4.831 × 1.332 (W × L × H); wheel radius
  0.348, wheelbase 2.821, front toward +Z, tyres rest on y = 0.
- **Nodes:** root `Porsche_Taycan_GTS`; children `Body`, `Steering_Wheel`,
  `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (driver side +X; front
  wheels at ≈ z +1.442, rear at ≈ z −1.379, hub height y ≈ 0.348).
- **Metadata:** credit, source, unknown/unverified license note and full
  adaptation notes are embedded in `asset.copyright` and `asset.extras`.

The walk controller loads the model locally from this directory; it is only
visible in walk mode and is never fetched from a third-party host at runtime.
See `LICENSE.txt` for the license caveat and modification notes.
