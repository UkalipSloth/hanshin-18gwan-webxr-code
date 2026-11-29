import bpy, bmesh, sys, numpy as np
from mathutils import Vector
SRC, OUTDIR = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=SRC)
rig = bpy.data.objects['Tiger_Rig']
src = bpy.data.objects['Tiger_Mesh']
me = src.data

# ---------------- classify faces into body parts
nF = len(me.polygons)
part = np.empty(nF, np.int32); me.attributes['part'].data.foreach_get('value', part)
cen = np.empty(nF * 3); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)
X, Y, Z = cen.T
is_tail = (part == 3) & (Y > 0.128) & (Z > 0.12)
def leg_d(sx): return np.hypot(X - sx * 0.09, Y + 0.03)
legish = np.isin(part, [3, 4]) & ~is_tail
leg_L = legish & (X > 0) & ((Z < 0.138) | ((Z < 0.26) & (leg_d(1) < 0.072)))
leg_R = legish & (X <= 0) & ((Z < 0.138) | ((Z < 0.26) & (leg_d(-1) < 0.072)))
group = np.full(nF, 'Body', dtype=object)
group[np.isin(part, [0, 12, 6, 8])] = 'Head'
group[part == 1] = 'Arm_L'
group[part == 2] = 'Arm_R'
group[leg_L] = 'Leg_L'
group[leg_R] = 'Leg_R'
group[is_tail] = 'Tail'

ALLOWED = {
    'Head': ['head', 'jaw', 'ear.L', 'ear.R', 'neck'],
    'Body': ['pelvis', 'spine', 'chest', 'neck'],
    'Arm_L': ['upper_arm.L', 'forearm.L', 'hand.L'],
    'Arm_R': ['upper_arm.R', 'forearm.R', 'hand.R'],
    'Leg_L': ['thigh.L', 'shin.L', 'foot.L'],
    'Leg_R': ['thigh.R', 'shin.R', 'foot.R'],
    'Tail': ['tail.01', 'tail.02', 'tail.03'],
}
bone_seg = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in rig.data.bones}
def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)

# texel UVs of a solid navy and a solid white area of the texture, used to colour the caps
img = bpy.data.images['Tiger_BaseColor']
px = np.array(img.pixels[:]).reshape(img.size[1], img.size[0], 4)[..., :3]
def find_uv(target, tol=0.03):
    t = np.array(target)
    ok = np.all(np.abs(px - t) < tol, -1)
    # require a solid 9x9 neighbourhood
    from numpy.lib.stride_tricks import sliding_window_view
    win = sliding_window_view(ok, (9, 9)).all(axis=(-1, -2))
    ys, xs = np.nonzero(win)
    i = len(ys) // 2
    return ((xs[i] + 4.5) / img.size[0], (ys[i] + 4.5) / img.size[1])
NAVY_UV = find_uv((30 / 255, 28 / 255, 82 / 255))
WHITE_UV = find_uv((252 / 255, 251 / 255, 255 / 255))
print('cap uvs', NAVY_UV, WHITE_UV)
made = []
for gname, bones in ALLOWED.items():
    keep = group == gname
    if not keep.any():
        continue
    ob = src.copy(); ob.data = src.data.copy(); ob.name = f'Tiger_{gname}'; ob.data.name = ob.name
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    # cap every cut opening; cap takes the colour of the texture at its rim
    uvl = bm.loops.layers.uv.active
    bedges = [e for e in bm.edges if e.is_boundary]
    caps = []
    if bedges:
        res = bmesh.ops.holes_fill(bm, edges=bedges, sides=0)
        caps = res['faces']
        if caps:
            tri = bmesh.ops.triangulate(bm, faces=caps)
            caps = tri['faces']
        cap_uv = NAVY_UV if gname == 'Body' else WHITE_UV
        for f in caps:
            for l in f.loops:
                l[uvl].uv = cap_uv
            f.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data); bm.free()
    if 'custom_normal' in ob.data.attributes:
        ob.data.attributes.remove(ob.data.attributes['custom_normal'])
    # weights: only this part's own bones
    m = ob.data; nV = len(m.vertices)
    names = [g.name for g in ob.vertex_groups]
    Wd = {n: np.zeros(nV) for n in bones}
    for v in m.vertices:
        for g in v.groups:
            n = names[g.group]
            if n in Wd:
                Wd[n][v.index] = g.weight
    W = np.stack([Wd[n] for n in bones], 1)
    co = np.array([v.co for v in m.vertices])
    empty = W.sum(1) < 1e-4
    if empty.any():
        d = np.stack([seg_dist(co[empty], *bone_seg[n]) for n in bones], 1)
        W[empty] = 0; W[empty, d.argmin(1)] = 1
    W /= W.sum(1, keepdims=True)
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    for j, n in enumerate(bones):
        vg = ob.vertex_groups.new(name=n)
        for vi in np.nonzero(W[:, j] > 1e-4)[0]:
            vg.add([int(vi)], float(W[vi, j]), 'REPLACE')
    print(f'{ob.name}: faces {len(m.polygons)}, caps {len(caps)}')
    made.append(ob)

bpy.data.objects.remove(src)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=f'{OUTDIR}/Tiger_Rigged.blend')

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for ob in made: ob.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.fbx(
    filepath=f'{OUTDIR}/Tiger_Rigged.fbx', use_selection=True, object_types={'ARMATURE', 'MESH'},
    use_armature_deform_only=True, add_leaf_bones=False, primary_bone_axis='Y', secondary_bone_axis='X',
    apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL',
    bake_anim=True, bake_anim_use_all_actions=True, bake_anim_use_nla_strips=False,
    bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0,
    path_mode='COPY', embed_textures=True, mesh_smooth_type='FACE')
print('EXPORTED', [o.name for o in made])
