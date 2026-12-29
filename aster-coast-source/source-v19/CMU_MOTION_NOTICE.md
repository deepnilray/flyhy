# Motion provenance
CMU Graphics Lab Motion Capture Database, subject 18 trial 08, "conversation - explain with hand gestures (2 subjects - subject A)".
Official database: https://mocap.cs.cmu.edu/
BVH conversion: Bruce Hahne (cgspeed), mirrored at https://github.com/una-dinosauria/cmu-mocap
Exact source: https://github.com/una-dinosauria/cmu-mocap/blob/master/data/018/18_08.bvh
Exact Git blob SHA: aa623da51aaa15ce87e9b76ec6342ac404eff4b6.
Index: https://github.com/una-dinosauria/cmu-mocap/blob/master/cmu-mocap-index-text.txt
The official database allows research and commercial product usage; direct resale of raw/converted motion data is prohibited.
Data from mocap.cs.cmu.edu, funded by NSF EIA-0196217.
Source 2087 frames at 120Hz, artificial first calibration frame excluded. Active briefing clip 11.8–15.8 seconds, 121 samples at 30Hz. Attentive/listener clip 5.6–9.6 seconds, 121 samples. Both reflected across actor X, initial pelvic heading canonicalized, scaled to reference stature 1.73m. Actual captured arms, wrists, torso/head, pelvis and legs retained; no unmeasured finger/thumb motion copied. Static thumb rest offset used only to orient hand local axes. Game uses retargeted animation, not raw BVH distributed separately.

Flyhy uses the 11.8–15.8s explanation segment at its original 1× measured time, with brief entry blending and short quaternion smoothing for capture noise. Captured pelvis/chest/head, shoulder/forearm/wrist orientations and foot trajectories drive the avatar. Retarget corrections rebase the original speaker’s initial gaze, constrain elbows/knees to the game's body/foot proportions, and retain a natural smaller airport gesture. Full finger-marker data is unavailable; hand shape morphs follow recorded hand height and are model-authored, not claimed to be mocap fingers. Only derived motion frames necessary for the product are included, not raw BVH.
