import bpy, sys, math
from mathutils import Vector, Quaternion
blend, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=blend)
rig = bpy.data.objects['Tiger_Rig']; rig.animation_data.action = None
for p in rig.pose.bones:
    p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
    for c in p.constraints: c.influence = 0
def world_rot(bn, axis, deg):
    pb = rig.pose.bones[bn]; R = pb.bone.matrix_local.to_quaternion()
    pb.rotation_quaternion = R.inverted() @ Quaternion(Vector(axis), math.radians(deg)) @ R
world_rot('upper_arm.L', (0, 1, 0), -28); world_rot('upper_arm.R', (0, 1, 0), 28)
world_rot('forearm.L', (0, 1, 0), -8); world_rot('forearm.R', (0, 1, 0), 8)
bpy.context.view_layer.update()
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Tiger_')]
for o in meshes:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='Armature')
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw; o.vertex_groups.clear()
for o in list(bpy.data.objects):
    if o not in meshes: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.ops.export_scene.fbx(filepath=out, use_selection=True, object_types={'MESH'}, apply_unit_scale=True,
    apply_scale_options='FBX_SCALE_ALL', bake_anim=False, path_mode='COPY', embed_textures=True, mesh_smooth_type='FACE')
print('DONE', [o.name for o in meshes])
