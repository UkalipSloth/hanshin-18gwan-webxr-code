import bpy, sys, math
from mathutils import Vector, Quaternion
blend, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=blend)
rig = bpy.data.objects['Bear_Rig']; body = bpy.data.objects['Bear_Mesh']
rig.animation_data.action = None
for p in rig.pose.bones:
    p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
    for c in p.constraints: c.influence = 0
def world_rot(bn, axis, deg):
    pb = rig.pose.bones[bn]; R = pb.bone.matrix_local.to_quaternion()
    pb.rotation_quaternion = R.inverted() @ Quaternion(Vector(axis), math.radians(deg)) @ R
# lift arms away from the body (A-pose, ~60 deg from vertical) so Mixamo can see them
world_rot('upper_arm.L', (0, 1, 0), -28); world_rot('upper_arm.R', (0, 1, 0), 28)
world_rot('forearm.L', (0, 1, 0), -8);   world_rot('forearm.R', (0, 1, 0), 8)
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active = body
for o in bpy.context.selected_objects: o.select_set(False)
body.select_set(True)
bpy.ops.object.modifier_apply(modifier='Armature')
mw = body.matrix_world.copy(); body.parent = None; body.matrix_world = mw
body.vertex_groups.clear()
for o in list(bpy.data.objects):
    if o != body: bpy.data.objects.remove(o)
body.name = 'Bear'
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True)
bpy.ops.export_scene.fbx(filepath=out, use_selection=True, object_types={'MESH'},
    apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL', bake_anim=False,
    path_mode='COPY', embed_textures=True, mesh_smooth_type='FACE')
# front preview
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.color_type = 'TEXTURE'; sc.render.resolution_x = sc.render.resolution_y = 500
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.15
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (0, -3, 0.5); co.rotation_euler = (math.radians(90), 0, 0)
sc.render.filepath = out.replace('.fbx', '_front.png'); bpy.ops.render.render(write_still=True)
print('DONE')
