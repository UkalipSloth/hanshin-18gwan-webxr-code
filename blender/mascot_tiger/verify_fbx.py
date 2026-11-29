import bpy, sys, math
from mathutils import Vector
fbx, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
print('BONES', len(arm.data.bones), [b.name for b in arm.data.bones])
print('ACTIONS', [(a.name, tuple(a.frame_range)) for a in bpy.data.actions])
print('IMAGES', [(i.name, i.size[:], i.packed_file is not None) for i in bpy.data.images])
print('VGROUPS', len(mesh.vertex_groups), 'UV', [u.name for u in mesh.data.uv_layers], 'DIM', tuple(round(d, 3) for d in mesh.dimensions))
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x = sc.render.resolution_y = 400
arm.hide_render = True
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.3
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (1.6, -2.6, 1.0)
co.rotation_euler = (Vector((0, 0, 0.5)) - co.location).to_track_quat('-Z', 'Y').to_euler()
# FBX import may scale objects; frame the mesh bbox center
for a in bpy.data.actions:
    arm.animation_data_create(); arm.animation_data.action = a
    try:
        arm.animation_data.action_slot = a.slots[0]
    except Exception:
        pass
    f0, f1 = a.frame_range
    for i, f in enumerate([f0 + (f1 - f0) * k / 4 for k in range(4)]):
        sc.frame_set(int(f))
        sc.render.filepath = f'{out}_{a.name.split("|")[-1]}_{i}.png'
        bpy.ops.render.render(write_still=True)
