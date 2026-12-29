# Three.js GLTFLoader r183 (MIT)
Source: https://github.com/mrdoob/three.js/tree/r183/examples/jsm
- loaders/GLTFLoader.js
- utils/BufferGeometryUtils.js
- utils/SkeletonUtils.js

The only modifications are the bare `three` import replaced by the existing offline `../../three.module.min.js` bundle. Original SHA-256 hashes are recorded in UPSTREAM_SHA256.txt. No Draco/KTX2/Meshopt decoder bundled; use ordinary glTF 2.0 geometry and embedded PNG/JPEG texture images.
