# Approved movement review checkpoint — 2026-12-29
This checkpoint is the exact 14.083333 s preview approved by the project owner, not a final cinematic and not a live deployment. It preserves the original video, 169 actual rendered frames, exact audio mix, textures, licensed Rocketbox assets and recovered animation/source manifests. It does not include the prohibited initial face, raw CMU BVH, unrelated private media or credentials.

The 21,100,489-byte original ZIP was split only for transport. Reconstruct its exact bytes after cloning this branch:
```sh
cd aster-coast-source/checkpoints/approved-movement-20261229
cat chunks/chunk-* > Aster_Coast_Approved_Movement_Checkpoint.zip
sha256sum Aster_Coast_Approved_Movement_Checkpoint.zip
unzip -t Aster_Coast_Approved_Movement_Checkpoint.zip
```
Expected archive SHA-256: `3017368da85ec7261ee129e85a84a68d898ad76586d54ddf246328954f35b3d3`.
Expected exact MP4 SHA-256 inside: `d25d658509a76e6bf8bf12644dec9c6668d7aec7c9066506cc784b3f86bf6bfc`.
The source snapshots are explicitly documented as one exact saved scene and reconstructed later versions; the delivered frames/audio/MP4 are exact. See included README, provenance and checksum manifest. This branch is a safety checkpoint only, separate from main and existing GitHub Pages.
