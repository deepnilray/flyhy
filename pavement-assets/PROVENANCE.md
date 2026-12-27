# Mapped Lofoten pavement materials

* [Asphalt Track](https://polyhaven.com/a/asphalt_track), Dimitrios Savva, official Poly Haven 2m material scan.
* [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01), Rob Tuytel, official Poly Haven 2m material scan.
* Both are [CC0](https://polyhaven.com/license), source diffuse, OpenGL-normal, ARM and displacement JPEGs obtained only from publisher and publisher MD5 checked. Exact URLs, MD5 and SHA-256 in adjacent `flyhy_v21_pavement_assets/sources.json`; reproducible packing script and output hashes in that directory.
* Two 1024×512 atlas textures, wrapped 8-pixel gutters, 496-pixel tile interiors. Albedo RGB lossy WebP, exact roughness alpha; normal RG, occlusion B and relative microheight alpha lossless WebP. 1.37 MB total, 5.33 MiB theoretical mipmapped GPU RGBA8 allocation.
* Surface sampling uses physical scale and fades from 105 to 340 world units; broad rotated colour sample, sparse seams, bounded roughness and normal detail. Wet pooling is a plausible synthetic low-spot mask based on scan microheight, broad patch signal and slope gate, not surveyed drainage. No change to road/runway/apron footprints, terrain, flight or collision, no per-frame regeneration, no new meshes or draw calls. Original materials remain available with `?pavement=off`.
