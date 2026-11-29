import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix, Quaternion

SRC, OUTDIR = sys.argv[-2], sys.argv[-1]
TEX_RES = 2048

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
scene = bpy.context.scene
scene.render.fps = 30

# ------------------------------------------------------------------ 1. join parts
PART_NAMES = {0: 'head', 1: 'arm_R', 2: 'arm_L', 3: 'body', 4: 'leg_L', 5: 'leg_R', 6: 'ear_L', 7: 'ear_R',
              8: 'tail', 9: 'nose', 10: 'muzzle', 11: 'eye_L', 12: 'eye_R', 13: 'inner', 14: 'nose_top'}
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    idx = int(o.name.split('_')[-1])
    me = o.data
    me.transform(o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
    a = me.attributes.new('part', 'INT', 'FACE')
    a.data.foreach_set('value', [idx] * len(me.polygons))
for o in list(bpy.data.objects):
    if o.type == 'EMPTY':
        bpy.data.objects.remove(o)

bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = 'Bear_Mesh'
body.data.name = 'Bear_Mesh'
for p in body.data.polygons:
    p.use_smooth = True
bm = bmesh.new(); bm.from_mesh(body.data)
nb = len(bm.verts)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
print('WELDED', nb - len(bm.verts))
bm.to_mesh(body.data); bm.free()

me = body.data
nV = len(me.vertices)
co = np.empty(nV * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
fpart = np.empty(len(me.polygons), dtype=np.int32); me.attributes['part'].data.foreach_get('value', fpart)
vpart = np.full(nV, -1, dtype=np.int32)
for p in me.polygons:
    for vi in p.vertices:
        vpart[vi] = fpart[p.index]

# ------------------------------------------------------------------ 2. armature
# Character faces -Y, Z up, height 1.0 m.  (name, head, tail, parent, deform)
B = [
    ('root',        (0, 0, 0),            (0, 0.12, 0),          None,          False),
    ('pelvis',      (0, 0.02, 0.18),      (0, 0.02, 0.26),       'root',        True),
    ('spine',       (0, 0.02, 0.26),      (0, 0.02, 0.36),       'pelvis',      True),
    ('chest',       (0, 0.02, 0.36),      (0, 0.02, 0.45),       'spine',       True),
    ('neck',        (0, 0.02, 0.45),      (0, 0.0, 0.53),        'chest',       True),
    ('head',        (0, 0.0, 0.53),       (0, 0.0, 0.95),        'neck',        True),
    ('jaw',         (0, -0.165, 0.590),   (0, -0.262, 0.548),    'head',        True),
    ('ear.L',       (0.205, 0.04, 0.83),  (0.265, 0.05, 0.94),   'head',        True),
    ('ear.R',       (-0.205, 0.04, 0.83), (-0.265, 0.05, 0.94),  'head',        True),
    ('upper_arm.L', (0.150, 0.024, 0.45), (0.216, 0.024, 0.360), 'chest',       True),
    ('forearm.L',   (0.216, 0.024, 0.36), (0.238, 0.024, 0.292), 'upper_arm.L', True),
    ('hand.L',      (0.238, 0.024, 0.292),(0.232, 0.024, 0.226), 'forearm.L',   True),
    ('upper_arm.R', (-0.150, 0.024, 0.45),(-0.216, 0.024, 0.360),'chest',       True),
    ('forearm.R',   (-0.216, 0.024, 0.36),(-0.238, 0.024, 0.292),'upper_arm.R', True),
    ('hand.R',      (-0.238, 0.024, 0.292),(-0.232, 0.024, 0.226),'forearm.R',  True),
    ('thigh.L',     (0.088, 0.025, 0.19), (0.088, 0.020, 0.105), 'pelvis',      True),
    ('shin.L',      (0.088, 0.020, 0.105),(0.088, 0.012, 0.042), 'thigh.L',     True),
    ('foot.L',      (0.088, 0.012, 0.042),(0.088, -0.075, 0.020),'shin.L',      True),
    ('thigh.R',     (-0.088, 0.025, 0.19),(-0.088, 0.020, 0.105),'pelvis',      True),
    ('shin.R',      (-0.088, 0.020, 0.105),(-0.088, 0.012, 0.042),'thigh.R',    True),
    ('foot.R',      (-0.088, 0.012, 0.042),(-0.088, -0.075, 0.020),'shin.R',    True),
    ('tail.01',     (0, 0.150, 0.256),    (0, 0.200, 0.258),     'pelvis',      True),
    ('tail.02',     (0, 0.200, 0.258),    (0, 0.252, 0.258),     'tail.01',     True),
]
arm_data = bpy.data.armatures.new('Bear_Rig')
arm_data.display_type = 'OCTAHEDRAL'
rig = bpy.data.objects.new('Bear_Rig', arm_data)
scene.collection.objects.link(rig)
rig.show_in_front = True
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
for name, h, t, par, deform in B:
    b = eb.new(name)
    b.head, b.tail = Vector(h), Vector(t)
    b.use_deform = deform
    if par:
        b.parent = eb[par]
        b.use_connect = (Vector(h) - eb[par].tail).length < 1e-6 and name not in ('neck', 'jaw')
# consistent rolls: bend axis = local X pointing to character's left (+X)
for b in eb:
    b.align_roll(Vector((0, -1, 0)) if abs(b.vector.normalized().z) > 0.6 else Vector((0, 0, 1)))

# ---- IK controllers (control-only bones, not deformed / not exported to FBX)
def ctrl(name, h, t, par='root'):
    b = eb.new(name); b.head, b.tail = Vector(h), Vector(t); b.use_deform = False
    b.parent = eb[par]
    return b
for s, sx in (('L', 1), ('R', -1)):
    ctrl(f'CTRL_hand_IK.{s}', (sx * 0.238, 0.024, 0.292), (sx * 0.238, 0.024 - 0.06, 0.292))
    ctrl(f'CTRL_elbow_pole.{s}', (sx * 0.22, 0.20, 0.36), (sx * 0.22, 0.24, 0.36))
    ctrl(f'CTRL_foot_IK.{s}', (sx * 0.088, 0.03, 0.0), (sx * 0.088, -0.05, 0.0))
    ctrl(f'CTRL_knee_pole.{s}', (sx * 0.088, -0.20, 0.105), (sx * 0.088, -0.24, 0.105))
    eb[f'CTRL_hand_IK.{s}'].parent = eb['root']
ctrl('CTRL_look', (0, -0.6, 0.66), (0, -0.64, 0.66))
bpy.ops.object.mode_set(mode='OBJECT')

# constraints for the Blender file (FBX gets plain FK bones + baked takes)
pb = rig.pose.bones
for s in ('L', 'R'):
    c = pb[f'forearm.{s}'].constraints.new('IK'); c.name = 'IK_arm'
    c.target, c.subtarget = rig, f'CTRL_hand_IK.{s}'
    c.pole_target, c.pole_subtarget = rig, f'CTRL_elbow_pole.{s}'
    c.pole_angle = math.radians(-90); c.chain_count = 2; c.influence = 0.0
    c = pb[f'shin.{s}'].constraints.new('IK'); c.name = 'IK_leg'
    c.target, c.subtarget = rig, f'CTRL_foot_IK.{s}'
    c.pole_target, c.pole_subtarget = rig, f'CTRL_knee_pole.{s}'
    c.pole_angle = math.radians(-90); c.chain_count = 2; c.influence = 0.0
for p in pb:
    p.rotation_mode = 'QUATERNION'

# ------------------------------------------------------------------ 3. skin weights
deform_names = [n for n, h, t, _, d in B if d]
bone_geo = {n: (h, t) for n, h, t, _, d in B if d}
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
W = np.zeros((nV, len(deform_names)))
gidx = {g.index: g.name for g in body.vertex_groups}
for v in me.vertices:
    for g in v.groups:
        n = gidx[g.group]
        if n in deform_names:
            W[v.index, deform_names.index(n)] = g.weight
print('HEAT empty verts:', int((W.sum(1) == 0).sum()))

def seg_dist(P, a, b):
    a, b = np.array(a), np.array(b); ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
def analytic(mask, bones):
    P = co[mask]; out = np.zeros((mask.sum(), len(deform_names)))
    for bn, fac in bones.items():
        h, t = bone_geo[bn]
        out[:, deform_names.index(bn)] = fac / np.maximum(seg_dist(P, h, t), 0.006) ** 5
    return out / out.sum(1, keepdims=True)
# rigid facial features follow the head; tail gets its own chain; fill any empty verts
m = np.isin(vpart, [9, 11, 12, 13, 14]); W[m] = 0; W[m, deform_names.index('head')] = 1
m = vpart == 8; W[m] = analytic(m, {'pelvis': .15, 'tail.01': 1, 'tail.02': 1})
m = W.sum(1) == 0
if m.any():
    W[m] = analytic(m, {n: 1 for n in deform_names if n != 'jaw'})
# ears never influence the face, jaw only via explicit rule
W[:, deform_names.index('jaw')] = 0
W /= W.sum(1, keepdims=True)
x, y, z = co.T
def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
face_parts = np.isin(vpart, [0, 10])
jaw_w = smooth(0.600, 0.570, z) * smooth(-0.13, -0.19, y) * smooth(0.11, 0.07, np.abs(x)) * face_parts
W *= (1 - jaw_w)[:, None]
W[:, deform_names.index('jaw')] += jaw_w
W[W < 0.015] = 0
order = np.argsort(-W, 1)
mask = np.zeros_like(W, bool)
np.put_along_axis(mask, order[:, :4], True, 1)
W *= mask
W /= W.sum(1, keepdims=True)
for g in list(body.vertex_groups):
    body.vertex_groups.remove(g)
for j, bn in enumerate(deform_names):
    vg = body.vertex_groups.new(name=bn)
    for vi in np.nonzero(W[:, j])[0]:
        vg.add([int(vi)], float(W[vi, j]), 'REPLACE')

# ------------------------------------------------------------------ 4. UVs
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True); bpy.context.view_layer.objects.active = body
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')

# ------------------------------------------------------------------ 5. paint texture
WHITE = np.array([252, 251, 255]); LAV = np.array([216, 210, 240]); LINE = np.array([86, 78, 158])
BLACK = np.array([28, 24, 40]); BLUSH_LINE = np.array([150, 140, 205])

me.calc_loop_triangles()
nT = len(me.loop_triangles)
tri_v = np.empty(nT * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri_v); tri_v = tri_v.reshape(-1, 3)
tri_l = np.empty(nT * 3, np.int32); me.loop_triangles.foreach_get('loops', tri_l); tri_l = tri_l.reshape(-1, 3)
tri_p = np.empty(nT, np.int32); me.loop_triangles.foreach_get('polygon_index', tri_p)
uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
vn = np.empty(nV * 3); me.vertices.foreach_get('normal', vn); vn = vn.reshape(-1, 3)

S_pos, S_n, S_part, S_px = [], [], [], []
R = TEX_RES
for ti in range(nT):
    U = uv[tri_l[ti]] * R - 0.5
    x0, y0 = np.floor(U.min(0)).astype(int); x1, y1 = np.ceil(U.max(0)).astype(int)
    x0, y0 = max(x0 - 1, 0), max(y0 - 1, 0); x1, y1 = min(x1 + 1, R - 1), min(y1 + 1, R - 1)
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    Pp = np.stack([gx.ravel(), gy.ravel()], 1).astype(float)
    a, b, c = U
    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(den) < 1e-12:
        continue
    l1 = ((b[1] - c[1]) * (Pp[:, 0] - c[0]) + (c[0] - b[0]) * (Pp[:, 1] - c[1])) / den
    l2 = ((c[1] - a[1]) * (Pp[:, 0] - c[0]) + (a[0] - c[0]) * (Pp[:, 1] - c[1])) / den
    l3 = 1 - l1 - l2
    eps = -0.6 / max(np.linalg.norm(b - a), np.linalg.norm(c - a), 1)  # small conservative padding
    ins = (l1 >= eps) & (l2 >= eps) & (l3 >= eps)
    if not ins.any():
        continue
    L = np.clip(np.stack([l1, l2, l3], 1)[ins], 0, 1); L /= L.sum(1, keepdims=True)
    S_pos.append(L @ co[tri_v[ti]]); S_n.append(L @ vn[tri_v[ti]])
    S_part.append(np.full(len(L), fpart[tri_p[ti]])); S_px.append(Pp[ins].astype(int))
pos = np.concatenate(S_pos); nrm = np.concatenate(S_n); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
part = np.concatenate(S_part); px = np.concatenate(S_px)
X, Y, Z = pos.T
col = np.tile(WHITE, (len(pos), 1)).astype(float)

def seg_d2(px_, pz_, a, b):
    a, b = np.array(a, float), np.array(b, float); ab = b - a
    P = np.stack([px_, pz_], 1)
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)

front = nrm[:, 1] < -0.15
# eyes + highlight
m = np.isin(part, [11, 12]); col[m] = BLACK
for sx in (1, -1):
    hl = m & (np.hypot(X - sx * 0.107 + 0.008 * sx * 0 - (-0.009), Z - 0.681) < 0.0065) & (np.sign(X) == sx)
    col[hl] = WHITE
# nose (black) and nose top
col[np.isin(part, [9, 14])] = BLACK
# muzzle: lavender, dark rim, Y-shaped mouth
m = part == 10
col[m] = LAV
col[m & (nrm[:, 1] > -0.55)] = LINE
mouth = (seg_d2(X, Z, (0, 0.603), (0, 0.574)) < 0.0035) | (seg_d2(X, Z, (0, 0.574), (0.022, 0.556)) < 0.0035) | \
        (seg_d2(X, Z, (0, 0.574), (-0.022, 0.556)) < 0.0035)
col[m & mouth & (nrm[:, 1] < -0.72)] = BLACK
# cheeks with blush strokes
m = (part == 0) & front & (Y < -0.08)
for sx in (1, -1):
    e = ((X - sx * 0.158) / 0.048) ** 2 + ((Z - 0.598) / 0.036) ** 2
    ck = m & (e < 1); col[ck] = LAV
    for k in (-0.012, 0.012):
        st = seg_d2(X, Z, (sx * 0.142, 0.600 + k), (sx * 0.172, 0.590 + k)) < 0.0028
        col[ck & st] = BLUSH_LINE
# ears: lavender inner ear on the front face
for pid, sx in ((6, 1), (7, -1)):
    m = part == pid
    cx, cz = 0.258 * sx, 0.880
    d = np.hypot(X - cx, Z - cz)
    col[m & (nrm[:, 1] < -0.25) & (d < 0.058)] = LAV
# bib with outline and laurel embroidery
m = (part == 3) & (Y < 0.0) & (nrm[:, 1] < -0.1)
r = np.sqrt((X / 0.125) ** 2 + ((Z - 0.485) / 0.105) ** 2)
col[m & (r < 1.0)] = LAV
col[m & (r >= 0.96) & (r < 1.0) & (Z < 0.47)] = LINE
leaf = np.zeros(len(pos), bool)
for sx in (1, -1):
    base = np.array([sx * 0.048, 0.400]); tip = np.array([sx * 0.080, 0.450])
    leaf |= seg_d2(X, Z, base, tip) < 0.0018
    dvec = (tip - base) / np.linalg.norm(tip - base); perp = np.array([-dvec[1], dvec[0]])
    for t in (0.25, 0.48, 0.71, 0.92):
        c0 = base + (tip - base) * t
        for side in (1, -1):
            lc = c0 + perp * side * 0.0065 + dvec * 0.003
            ang_dir = (dvec + perp * side * 0.9); ang_dir /= np.linalg.norm(ang_dir)
            q = np.stack([X - lc[0], Z - lc[1]], 1)
            u_ = q @ ang_dir; v_ = q @ np.array([-ang_dir[1], ang_dir[0]])
            leaf |= (u_ / 0.0068) ** 2 + (v_ / 0.0030) ** 2 < 1
col[m & leaf] = BLACK
# paws: scalloped lavender
for pid, sx in ((2, 1), (1, -1)):
    m = part == pid
    th = np.arctan2(Y - 0.024, (X - sx * 0.236) * sx)
    zb = 0.288 + 0.012 * np.abs(np.sin(2.5 * th))
    col[m & (Z < zb)] = LAV
    col[m & (Z >= zb) & (Z < zb + 0.004)] = LINE
# feet: scalloped soles
for pid, sx in ((4, 1), (5, -1)):
    m = part == pid
    th = np.arctan2(Y - 0.0, (X - sx * 0.085) * sx)
    zb = 0.034 + 0.010 * np.abs(np.sin(3 * th))
    col[m & (Z < zb)] = LAV
    col[m & (Z >= zb) & (Z < zb + 0.004)] = LINE

img_arr = np.zeros((R, R, 4), np.float32)
filled = np.zeros((R, R), bool)
img_arr[px[:, 1], px[:, 0], :3] = col / 255.0
img_arr[px[:, 1], px[:, 0], 3] = 1
filled[px[:, 1], px[:, 0]] = True
# edge padding (dilate 12 px) to avoid seams
for _ in range(12):
    acc = np.zeros_like(img_arr); cnt = np.zeros((R, R))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        sh = np.roll(np.roll(img_arr, dy, 0), dx, 1); shf = np.roll(np.roll(filled, dy, 0), dx, 1)
        acc[shf] += sh[shf]; cnt[shf] += 1
    new = (~filled) & (cnt > 0)
    img_arr[new] = acc[new] / cnt[new][:, None]
    filled |= new
img_arr[~filled] = (*(WHITE / 255.0), 1)
img_arr[..., 3] = 1
# sRGB-encoded values written directly
img = bpy.data.images.new('Bear_BaseColor', R, R, alpha=False)
img.pixels.foreach_set(img_arr.ravel())
img.filepath_raw = f'{OUTDIR}/Bear_BaseColor.png'; img.file_format = 'PNG'; img.save()

mat = bpy.data.materials.new('Bear_Mat'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.location = (-350, 250)
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.75
me.materials.append(mat)

np.save(f'{OUTDIR}/_weights_check.npy', W)
print('VERTS', nV, 'TRIS', nT, 'TEXELS', len(pos))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUTDIR}/_stage1.blend')
exec(open(sys.argv[0].replace('build.py','anim_export.py')).read())
