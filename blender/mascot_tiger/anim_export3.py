# executed at the end of build.py (shares its globals: rig, body, scene, OUTDIR, math, Vector, Quaternion, bpy)

# ---------------- controller shapes (Blender file only)
wcol = bpy.data.collections.new('WGT_shapes'); scene.collection.children.link(wcol)
def circle_widget(name, r=1.0, verts=24):
    me_ = bpy.data.meshes.new(name)
    pts = [(r * math.cos(2 * math.pi * i / verts), 0, r * math.sin(2 * math.pi * i / verts)) for i in range(verts)]
    me_.from_pydata(pts, [(i, (i + 1) % verts) for i in range(verts)], [])
    ob = bpy.data.objects.new(name, me_); wcol.objects.link(ob); return ob
wgt_c = circle_widget('WGT_circle')
wgt_sq = bpy.data.objects.new('WGT_square', bpy.data.meshes.new('WGT_square'))
wgt_sq.data.from_pydata([(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)], [(0, 1), (1, 2), (2, 3), (3, 0)], []); wcol.objects.link(wgt_sq)
wcol.hide_render = True; wcol.hide_viewport = True
for p in rig.pose.bones:
    if p.name.startswith('CTRL_') or p.name == 'root':
        p.custom_shape = wgt_sq if ('IK' in p.name or p.name == 'root') else wgt_c
        p.custom_shape_scale_xyz = (0.9, 0.9, 0.9) if p.name != 'root' else (3, 3, 3)
    elif p.bone.use_deform:
        p.custom_shape = wgt_c
        p.custom_shape_scale_xyz = (1.2, 1.2, 1.2)
coll_ctrl = rig.data.collections.new('Controls')
coll_def = rig.data.collections.new('Deform')
for b in rig.data.bones:
    (coll_ctrl if (b.name.startswith('CTRL_') or b.name == 'root') else coll_def).assign(b)
# 'look' control drives the head (damped track), off by default
c = rig.pose.bones['head'].constraints.new('DAMPED_TRACK'); c.name = 'Look_at'
c.target, c.subtarget = rig, 'CTRL_look'; c.track_axis = 'TRACK_NEGATIVE_Z'; c.influence = 0.0

# ---------------- demo animations (FK keys on deform bones)
def set_pose(spec, loc=None):
    for p in rig.pose.bones:
        p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
    for bn, rots in spec.items():
        pb_ = rig.pose.bones[bn]; R = pb_.bone.matrix_local.to_quaternion()
        q = Quaternion()
        for axis, deg in rots:
            q = Quaternion(Vector(axis), math.radians(deg)) @ q
        pb_.rotation_quaternion = R.inverted() @ q @ R
    for bn, v in (loc or {}).items():
        pb_ = rig.pose.bones[bn]; R = pb_.bone.matrix_local.to_3x3()
        pb_.location = R.inverted() @ Vector(v)

KEYED = [b.name for b in rig.data.bones if b.use_deform]
def make_action(name, length, fn, step=2):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    rig.animation_data_create(); rig.animation_data.action = act
    for f in list(range(0, length, step)) + [length]:
        spec, loc = fn(f / length)
        set_pose(spec, loc)
        for bn in KEYED:
            rig.pose.bones[bn].keyframe_insert('rotation_quaternion', frame=f, group=bn)
            rig.pose.bones[bn].keyframe_insert('location', frame=f, group=bn)
    act.frame_range = (0, length)
    return act

S = lambda t, ph=0.0: math.sin(2 * math.pi * (t + ph))
X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1)

def idle(t):
    return ({
        'spine': [(X_, 1.5 * S(t))], 'chest': [(X_, 1.5 * S(t, .1))],
        'neck': [(Y_, 2 * S(t, .25))], 'head': [(Y_, 4 * S(t, .3)), (X_, 2 * S(t * 2))],
        'ear.L': [(Y_, -8 * max(0, S(t * 2, .1)) ** 3)], 'ear.R': [(Y_, 8 * max(0, S(t * 2, .6)) ** 3)],
        'upper_arm.L': [(Y_, -4 - 2 * S(t))], 'upper_arm.R': [(Y_, 4 + 2 * S(t))],
        'forearm.L': [(X_, -6 - 3 * S(t, .15))], 'forearm.R': [(X_, -6 - 3 * S(t, .15))],
        'tail.01': [(Y_, 6 * S(t * 2))], 'tail.02': [(Y_, 10 * S(t * 2, -.1))], 'tail.03': [(Y_, 14 * S(t * 2, -.2))],
    }, {'pelvis': (0, 0, -0.004 * (1 - S(t * 2, .25)) / 2)})

def wave(t):
    w = S(t * 3)
    return ({
        'upper_arm.R': [(X_, -70), (Z_, -30)], 'forearm.R': [(X_, -75), (Z_, 28 * w)], 'hand.R': [(Z_, 18 * S(t * 3, -.12))],
        'upper_arm.L': [(Y_, -6)], 'forearm.L': [(X_, -10)],
        'chest': [(Y_, -4)], 'neck': [(Y_, -3)], 'head': [(Y_, -8 + 3 * w)],
        'jaw': [(X_, 6 + 4 * max(0, S(t * 3)))],
        'ear.L': [(Y_, -6 * max(0, w))], 'ear.R': [(Y_, 6 * max(0, w))],
        'tail.01': [(Y_, 10 * S(t * 3))], 'tail.02': [(Y_, 14 * S(t * 3, -.1))], 'tail.03': [(Y_, 18 * S(t * 3, -.2))],
    }, None)

def walk(t):
    sL, sR = S(t), S(t, .5)
    kneeL = 35 * max(0, S(t, .25)) ; kneeR = 35 * max(0, S(t, .75))
    return ({
        'pelvis': [(Z_, 5 * sL), (Y_, 2 * S(t, .25))], 'spine': [(Z_, -3 * sL)], 'chest': [(Z_, -3 * sL)],
        'head': [(Z_, 2 * sL), (X_, 2 * S(t * 2))],
        'thigh.L': [(X_, -25 * sL - 5)], 'shin.L': [(X_, kneeL)], 'foot.L': [(X_, 10 * S(t, .1))],
        'thigh.R': [(X_, -25 * sR - 5)], 'shin.R': [(X_, kneeR)], 'foot.R': [(X_, 10 * S(t, .6))],
        'upper_arm.L': [(X_, 22 * sL), (Y_, -6)], 'forearm.L': [(X_, -12 - 8 * max(0, -sL))],
        'upper_arm.R': [(X_, 22 * sR), (Y_, 6)], 'forearm.R': [(X_, -12 - 8 * max(0, -sR))],
        'ear.L': [(Y_, -6 * S(t * 2, .2))], 'ear.R': [(Y_, 6 * S(t * 2, .2))],
        'tail.01': [(Y_, 8 * S(t, .3))], 'tail.02': [(Y_, 12 * S(t, .2))], 'tail.03': [(Y_, 16 * S(t, .1))],
    }, {'pelvis': (0, 0, 0.012 * abs(S(t)) - 0.006)})

def talk(t):
    o = [0, .9, .2, 1, .4, 0, .8, .3, 1, .1, 0]
    i = t * (len(o) - 1); k = int(min(i, len(o) - 2)); fr = i - k
    jaw = 12 * (o[k] * (1 - fr) + o[k + 1] * fr)
    return ({
        'jaw': [(X_, jaw)], 'head': [(X_, -3 * S(t * 2)), (Y_, 5 * S(t))], 'neck': [(Y_, 2 * S(t, .1))],
        'ear.L': [(Y_, -5 * S(t * 2))], 'ear.R': [(Y_, 5 * S(t * 2))],
        'upper_arm.L': [(Y_, -8), (X_, -10 * max(0, S(t)))], 'forearm.L': [(X_, -35 - 15 * max(0, S(t)))],
        'upper_arm.R': [(Y_, 8)], 'forearm.R': [(X_, -10)],
        'tail.01': [(Y_, 5 * S(t * 2))], 'tail.03': [(Y_, 10 * S(t * 2, -.2))],
    }, None)

acts = [make_action('Idle', 60, idle), make_action('Wave', 48, wave), make_action('Walk', 32, walk), make_action('Talk', 40, talk)]
for a in acts:
    for fc in (a.fcurves if hasattr(a, 'fcurves') else []):
        pass
rig.animation_data.action = acts[0]
scene.frame_start, scene.frame_end = 0, 60
scene.frame_set(0)
for p in rig.pose.bones:
    pass
bpy.ops.wm.save_as_mainfile(filepath=f'{OUTDIR}/Tiger_Rigged.blend')

# ---------------- FBX export (deform bones only, mesh + texture embedded, all actions as takes)
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True); body.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.fbx(
    filepath=f'{OUTDIR}/Tiger_Rigged.fbx', use_selection=True, object_types={'ARMATURE', 'MESH'},
    use_armature_deform_only=True, add_leaf_bones=False, primary_bone_axis='Y', secondary_bone_axis='X',
    apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL',
    bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False,
    bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0,
    path_mode='COPY', embed_textures=True, mesh_smooth_type='FACE')
print('EXPORTED')
