import bpy, sys, math
from mathutils import Vector, Quaternion
blend, out, mode = sys.argv[-3], sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'FLAT' if mode == 'flat' else 'STUDIO'
sc.display.shading.color_type = 'TEXTURE'
sc.display.shading.show_object_outline = True
sc.render.resolution_x = sc.render.resolution_y = 600
sc.world = bpy.data.worlds.new('w') if not sc.world else sc.world
rig = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; [setattr(rig.animation_data, 'action', None) if rig.animation_data else None]
rig.hide_render = True
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 1.15
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co

def world_rot(bn, axis, deg):
    pb = rig.pose.bones[bn]
    R = pb.bone.matrix_local.to_quaternion()
    qw = Quaternion(Vector(axis), math.radians(deg))
    pb.rotation_quaternion = R.inverted() @ qw @ R @ pb.rotation_quaternion

if mode == 'jaw':
    world_rot('jaw', (1, 0, 0), 14)
if mode == 'neck':
    world_rot('neck', (0, 1, 0), 12); world_rot('head', (1, 0, 0), -8)
if mode == 'pose':
    world_rot('upper_arm.L', (0, 1, 0), -70)   # raise left arm sideways
    world_rot('forearm.L', (1, 0, 0), -60)     # bend elbow
    world_rot('hand.L', (0, 1, 0), 30)
    world_rot('upper_arm.R', (1, 0, 0), -40)
    world_rot('forearm.R', (1, 0, 0), -70)
    world_rot('thigh.L', (1, 0, 0), -45)       # lift left leg forward
    world_rot('shin.L', (1, 0, 0), 60)         # bend knee
    world_rot('foot.L', (1, 0, 0), -15)
    world_rot('jaw', (1, 0, 0), 14)            # open mouth
    world_rot('neck', (0, 1, 0), 12)
    world_rot('head', (1, 0, 0), -8)
    world_rot('ear.L', (0, 1, 0), -20)
    world_rot('tail.01', (0, 0, 1), 30); world_rot('tail.02', (0, 0, 1), 30)
    world_rot('pelvis', (0, 0, 1), 8)

views = {'face': (0, -3, 0.7), } if mode in ('jaw','neck') else {'front': (0, -3, 0.5), 'side': (3, 0, 0.5), 'back': (0, 3, 0.5), 'persp': (2, -2.5, 1.3)}
for k, p in views.items():
    co.location = p
    d = Vector((0, 0, 0.5)) - Vector(p)
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{out}_{k}.png'
    bpy.ops.render.render(write_still=True)
