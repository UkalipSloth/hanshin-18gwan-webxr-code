import bpy, sys, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2]); out=sys.argv[-1]
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='FLAT'; sc.display.shading.color_type='TEXTURE'
sc.render.resolution_x=sc.render.resolution_y=600
for o in bpy.data.objects:
    if o.type=='ARMATURE': o.hide_render=True
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=0.66
co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
for k,p in {'front':(0,-3,0.69),'sideL':(-3,0,0.69),'back':(0,3,0.69)}.items():
    co.location=p; co.rotation_euler=(Vector((0,0,0.69))-Vector(p)).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{out}_{k}.png'; bpy.ops.render.render(write_still=True)
