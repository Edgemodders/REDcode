# An FBX's motion as plain numbers: every bone's place and turn in the world, at rest and at each frame. Run by Blender:
#   blender --background --factory-startup --python sample.py -- <file.fbx> <out.json>
import json
import sys

import bpy

source, out = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=source, use_anim=True)
scene = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
first, last = (int(round(x)) for x in arm.animation_data.action.frame_range)


def values(m):
    p, q, _ = m.decompose()
    return [round(x, 6) for x in (*p, q.x, q.y, q.z, q.w)]


scene.frame_set(first)
bones = [b.name for b in arm.data.bones]
data = {
    "fps": scene.render.fps / scene.render.fps_base,
    "bones": bones,
    "parent": {b.name: b.parent.name if b.parent else None for b in arm.data.bones},
    "rest": {b.name: values(arm.matrix_world @ b.matrix_local) for b in arm.data.bones},
    "frames": [],
}
for f in range(first, last + 1):
    scene.frame_set(f)
    data["frames"].append([values(arm.matrix_world @ arm.pose.bones[n].matrix) for n in bones])
with open(out, "w", encoding="utf-8") as o:
    json.dump(data, o)
print("SAMPLED", len(bones), "bones", len(data["frames"]), "frames")
