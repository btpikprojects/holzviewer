# Walk-mode vehicle

`executive-sedan.glb` is the drivable car used in walk mode: a realistic deep
blue four-door executive saloon with a full interior, separate wheels and a
steering wheel.

- **Model:** Executive Sedan by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars)
- **Download:** https://models.vinish.dev/realistic-cars/executive-sedan.glb
- **License:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Credit:** `"Executive Sedan" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
- **Asset size:** 3,810,216 bytes, 107,398 triangles, 59 materials, embedded
  credit metadata (`asset.copyright`), unmodified original GLB.
- **Dimensions (metres):** 2.17 × 5.01 × 1.50 (W × D × H), wheel radius 0.345,
  wheelbase 2.98, front toward +Z, tyres on y = 0.
- **Moving nodes:** `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`,
  `Steering_Wheel` (driver side +X); root `Body`.

The walk controller loads the model locally from this directory; it is only
visible in walk mode and is never fetched from a third-party host at runtime.
See `LICENSE.txt` for the license notice.
