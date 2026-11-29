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
body.name = 'Tiger_Mesh'
body.data.name = 'Tiger_Mesh'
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
    ('root',        (0, 0, 0),              (0, 0.12, 0),            None,          False),
    ('pelvis',      (0, -0.01, 0.19),       (0, -0.01, 0.28),        'root',        True),
    ('spine',       (0, -0.01, 0.28),       (0, -0.01, 0.37),        'pelvis',      True),
    ('chest',       (0, -0.01, 0.37),       (0, -0.01, 0.46),        'spine',       True),
    ('neck',        (0, -0.01, 0.46),       (0, -0.02, 0.54),        'chest',       True),
    ('head',        (0, -0.02, 0.54),       (0, -0.02, 0.94),        'neck',        True),
    ('jaw',         (0, -0.19, 0.660),      (0, -0.292, 0.622),      'head',        True),
    ('ear.L',       (0.150, 0.01, 0.84),    (0.215, 0.02, 0.975),    'head',        True),
    ('ear.R',       (-0.150, 0.01, 0.84),   (-0.215, 0.02, 0.975),   'head',        True),
    ('upper_arm.L', (0.142, -0.029, 0.460), (0.186, -0.028, 0.345),  'chest',       True),
    ('forearm.L',   (0.186, -0.028, 0.345), (0.215, -0.028, 0.255),  'upper_arm.L', True),
    ('hand.L',      (0.215, -0.028, 0.255), (0.219, -0.028, 0.180),  'forearm.L',   True),
    ('upper_arm.R', (-0.142, -0.029, 0.460),(-0.186, -0.028, 0.345), 'chest',       True),
    ('forearm.R',   (-0.186, -0.028, 0.345),(-0.215, -0.028, 0.255), 'upper_arm.R', True),
    ('hand.R',      (-0.215, -0.028, 0.255),(-0.219, -0.028, 0.180), 'forearm.R',   True),
    ('thigh.L',     (0.085, -0.02, 0.235),  (0.090, -0.03, 0.120),   'pelvis',      True),
    ('shin.L',      (0.090, -0.03, 0.120),  (0.095, -0.035, 0.045),  'thigh.L',     True),
    ('foot.L',      (0.095, -0.035, 0.045), (0.100, -0.110, 0.018),  'shin.L',      True),
    ('thigh.R',     (-0.085, -0.02, 0.235), (-0.090, -0.03, 0.120),  'pelvis',      True),
    ('shin.R',      (-0.090, -0.03, 0.120), (-0.095, -0.035, 0.045), 'thigh.R',     True),
    ('foot.R',      (-0.095, -0.035, 0.045),(-0.100, -0.110, 0.018), 'shin.R',      True),
    ('tail.01',     (0, 0.120, 0.170),      (0, 0.185, 0.290),       'pelvis',      True),
    ('tail.02',     (0, 0.185, 0.290),      (0, 0.225, 0.400),       'tail.01',     True),
    ('tail.03',     (0, 0.225, 0.400),      (0, 0.268, 0.560),       'tail.02',     True),
]
arm_data = bpy.data.armatures.new('Tiger_Rig')
arm_data.display_type = 'OCTAHEDRAL'
rig = bpy.data.objects.new('Tiger_Rig', arm_data)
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
    ctrl(f'CTRL_hand_IK.{s}', (sx * 0.215, -0.028, 0.255), (sx * 0.215, -0.088, 0.255))
    ctrl(f'CTRL_elbow_pole.{s}', (sx * 0.19, 0.20, 0.345), (sx * 0.19, 0.24, 0.345))
    ctrl(f'CTRL_foot_IK.{s}', (sx * 0.095, -0.02, 0.0), (sx * 0.095, -0.10, 0.0))
    ctrl(f'CTRL_knee_pole.{s}', (sx * 0.09, -0.25, 0.12), (sx * 0.09, -0.29, 0.12))
    eb[f'CTRL_hand_IK.{s}'].parent = eb['root']
ctrl('CTRL_look', (0, -0.65, 0.72), (0, -0.69, 0.72))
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
m = (vpart == 3) & (co[:, 1] > 0.128) & (co[:, 2] > 0.12)
print('TAIL verts', int(m.sum()))
W[m] = analytic(m, {'pelvis': .1, 'tail.01': 1, 'tail.02': 1, 'tail.03': 1})
m = W.sum(1) == 0
if m.any():
    W[m] = analytic(m, {n: 1 for n in deform_names if n != 'jaw'})
def smooth0(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
# head shell moves rigidly with head; neck only blends at the very bottom; ears = ear+head only
hi_, ni_ = deform_names.index('head'), deform_names.index('neck')
m = np.isin(vpart, [0, 12])
nk = 0.5 * smooth0(0.53, 0.44, co[:, 2])
W[m] = 0; W[m, hi_] = 1 - nk[m]; W[m, ni_] = nk[m]
for pid, en in ((6, 'ear.L'), (8, 'ear.R')):
    m = vpart == pid
    W[m] = analytic(m, {en: 1, 'head': .7})
# ears never influence the face, jaw only via explicit rule
W[:, deform_names.index('jaw')] = 0
W /= W.sum(1, keepdims=True)
x, y, z = co.T
def smooth(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
face_parts = np.isin(vpart, [0])
jaw_w = smooth(0.652, 0.630, z) * smooth(-0.20, -0.255, y) * smooth(0.10, 0.065, np.abs(x)) * face_parts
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

S_pos, S_n, S_part, S_px, S_strict = [], [], [], [], []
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
    S_strict.append(((l1 >= 0) & (l2 >= 0) & (l3 >= 0))[ins])
    L = np.clip(np.stack([l1, l2, l3], 1)[ins], 0, 1); L /= L.sum(1, keepdims=True)
    S_pos.append(L @ co[tri_v[ti]]); S_n.append(L @ vn[tri_v[ti]])
    S_part.append(np.full(len(L), fpart[tri_p[ti]])); S_px.append(Pp[ins].astype(int))
pos = np.concatenate(S_pos); nrm = np.concatenate(S_n); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
part = np.concatenate(S_part); px = np.concatenate(S_px); strict = np.concatenate(S_strict)
X, Y, Z = pos.T
PURPLE = np.array([124, 92, 224]); NAVY = np.array([30, 28, 82]); INK = np.array([42, 32, 104])
col = np.tile(WHITE, (len(pos), 1)).astype(float)
def seg_d2(px_, pz_, a, b):
    a, b = np.array(a, float), np.array(b, float); ab = b - a
    P = np.stack([px_, pz_], 1)
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
def polyline(pts, w):
    m = np.zeros(len(X), bool)
    for p0, p1 in zip(pts[:-1], pts[1:]):
        m |= seg_d2(X, Z, p0, p1) < w
    return m
def spiral(cx, cz, rmax, turns=1.6, w=0.0034, flip=1):
    th = np.linspace(0, turns * 2 * np.pi, 90)
    r = rmax * th / th[-1]
    return polyline([(cx + flip * r_ * np.cos(t_), cz + r_ * np.sin(t_)) for r_, t_ in zip(r, th)], w)
def smooth1(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

front = nrm[:, 1] < -0.15
is_tail = (part == 3) & (Y > 0.128) & (Z > 0.12)
def leg_axis_d(sx):
    return np.hypot(X - sx * 0.09, Y + 0.03)
legs = np.isin(part, [3, 4]) & ~is_tail & ((Z < 0.138) | ((Z < 0.26) & (np.minimum(leg_axis_d(1), leg_axis_d(-1)) < 0.072)))
torso = np.isin(part, [3, 4, 5, 7, 9, 10, 11]) & ~is_tail & ~legs
arms = np.isin(part, [1, 2])
head_ell = (X / 0.276) ** 2 + ((Y + 0.035) / 0.26) ** 2 + ((Z - 0.677) / 0.255) ** 2
head = np.isin(part, [0, 12]) | (np.isin(part, [6, 8]) & (head_ell < 1.12))

# ---------------- head: projected from the reference sheet, front/side/back views blended by angle
from PIL import Image as _PI, ImageFilter as _PF
_ref = _PI.open('/mnt/user-data/uploads/f6f24985-image.png').convert('RGB')
SC = 4
_big = np.asarray(_ref.resize((_ref.width * SC, _ref.height * SC), _PI.LANCZOS)).astype(int)
_R, _G, _B = _big[..., 0], _big[..., 1], _big[..., 2]
ref_purple = (_B > 170) & (_R > 70) & (_R < 175) & (_G < 150) & (_B - _G > 70)
ref_ink = (_R < 95) & (_G < 75) & (_B < 165)
PURPLE = np.round(np.median(_big[ref_purple], 0)).astype(int)
INK = np.round(np.median(_big[ref_ink], 0)).astype(int)
soft_purple = np.asarray(_PI.fromarray((ref_purple * 255).astype(np.uint8)).filter(_PF.GaussianBlur(2.5 * SC))) / 255.0
def sample(mask, cx, cy, rx, ry, A, Bv, rmax=0.94):
    r = np.hypot(A, Bv); k = np.where(r > rmax, rmax / np.maximum(r, 1e-9), 1.0)
    u = np.clip(np.round((cx + A * k * rx) * SC).astype(int), 0, mask.shape[1] - 1)
    v = np.clip(np.round((cy - Bv * k * ry) * SC).astype(int), 0, mask.shape[0] - 1)
    return mask[v, u], r
bz = (Z - 0.677) / 0.255
# side view (character's right side, front to the right) is the single source for the H + S cheek/side pattern.
# ear drawing removed from it so its purple never lands on the head.
side_src = ref_purple.copy()
side_src[int(540 * SC):int(612 * SC), int(192 * SC):int(229 * SC)] = False
soft_side = np.asarray(_PI.fromarray((side_src * 255).astype(np.uint8)).filter(_PF.GaussianBlur(2.0 * SC))) / 255.0
phi_r = np.arctan2(np.abs(X) / 0.276, -(Y + 0.035) / 0.259)          # 0 front .. pi back
pd = np.degrees(phi_r)
# angle -> side-view column, calibrated to the front view (eye 13deg, S bulge 17deg, H/S tips 30deg, H notch 50deg)
u_s = np.interp(pd, [0, 13, 17, 30, 58, 88, 122, 178, 180], [330, 292.7, 285, 261, 227, 190, 150, 105, 104])
v_s = 663 - bz * 98.3
uu = np.clip(np.round(u_s * SC).astype(int), 0, soft_side.shape[1] - 1)
vv = np.clip(np.round(v_s * SC).astype(int), 0, soft_side.shape[0] - 1)
ms = soft_side[vv, uu]
mb, _ = sample(soft_purple, 559.5, 182.4, 124.1, 104.8, -X / 0.276, bz)
wb = smooth1(115, 135, pd)
blend = (1 - wb) * ms + wb * mb
pat = blend > 0.5
for sx in (1, -1):   # clean ring around the ear bases so ears never merge with the pattern
    pat &= np.sqrt((X - sx * 0.178) ** 2 + (Y - 0.015) ** 2 + (Z - 0.868) ** 2) > 0.095
col[head & pat] = PURPLE
inkf, rf2 = sample(ref_ink, 215.7, 182.0, 124.2, 105.4, X / 0.276, bz, rmax=5)
face = head & (nrm[:, 1] < -0.3) & (Y < -0.10) & (rf2 < 0.86)
col[face & inkf] = INK

# ---------------- ears: purple inner ear on the ear flap
for pid, sx in ((6, 1), (8, -1)):
    m = (part == pid) & ~head
    d = np.hypot(X - sx * 0.195, Z - 0.895)
    col[m & (nrm[:, 1] < -0.25) & (d < 0.058)] = PURPLE

# ---------------- varsity jacket
col[torso] = NAVY
tv = np.isin(vpart, [3, 4, 5, 7, 9, 10, 11]) & (co[:, 2] >= 0.13)
bins = np.full((200, 200), 9.0)
gx_ = np.clip(np.round(co[tv, 0] / 0.012).astype(int) + 100, 0, 199); gz_ = np.clip(np.round(co[tv, 2] / 0.012).astype(int) + 100, 0, 199)
np.minimum.at(bins, (gx_, gz_), co[tv, 1])
b2 = bins.copy()
for dx in (-1, 0, 1):
    for dz in (-1, 0, 1):
        b2 = np.minimum(b2, np.roll(np.roll(bins, dx, 0), dz, 1))
env = b2[np.clip(np.round(X / 0.012).astype(int) + 100, 0, 199), np.clip(np.round(Z / 0.012).astype(int) + 100, 0, 199)]
inner = torso & (nrm[:, 1] < -0.5) & (np.abs(X) < 0.06) & (Y > env + 0.016)
col[inner] = PURPLE                                    # purple shirt under the jacket
def ribbing(mask, z0, z1, lines):
    col[mask & (Z >= z0) & (Z < z1)] = WHITE
    for lz in lines:
        col[mask & (np.abs(Z - lz) < 0.0028)] = NAVY
ribbing(torso & ~inner, 0.136, 0.172, (0.149, 0.160))  # hem
ribbing(torso & ~inner, 0.462, 0.56, (0.474, 0.485))   # collar
# snaps down the left front edge
for bz in (0.43, 0.385, 0.34, 0.295, 0.25, 0.205):
    d = np.hypot(X - 0.030, Z - bz)
    col[torso & front & ~inner & (d < 0.0075)] = WHITE
# letter "H" (white, navy-edged) on the left chest
hx, hz = 0.095, 0.395
u, v = X - hx, Z - hz
def box(x0, x1, z0, z1, pad=0.0):
    return (u > x0 - pad) & (u < x1 + pad) & (v > z0 - pad) & (v < z1 + pad)
H = lambda p: box(-0.022, -0.011, -0.026, 0.026, p) | box(0.011, 0.022, -0.026, 0.026, p) | box(-0.011, 0.011, -0.005, 0.005, p) \
    | box(-0.027, -0.006, 0.020, 0.026, p) | box(0.006, 0.027, 0.020, 0.026, p) \
    | box(-0.027, -0.006, -0.026, -0.020, p) | box(0.006, 0.027, -0.026, -0.020, p)
hm = torso & front & ~inner & (X > 0.04)
col[hm & H(0.0035)] = INK
col[hm & H(0.0)] = WHITE
col[np.isin(part, [9, 11]) & ~inner] = NAVY
# sleeves (white) with striped cuffs, paws white with toe lines
for sx in (1, -1):
    m = arms & (np.sign(X) == sx)
    col[m] = WHITE
    for lz in (0.262, 0.274):
        col[m & (np.abs(Z - lz) < 0.0028)] = NAVY
    col[m & (Z > 0.282) & (Z < 0.285)] = INK
    for dx in (-0.010, 0.010):
        col[m & (nrm[:, 1] < -0.3) & (Z < 0.205) & (Z > 0.185) & (np.abs(X - sx * 0.219 - dx) < 0.0022)] = INK

# ---------------- legs: purple spots on the outer side, toe lines
for sx in (1, -1):
    m = legs & (np.sign(X) == sx)
    outer = (X - sx * 0.09) * sx
    spot = (((Z - 0.090 - 0.006 * np.sin(Y * 90)) / 0.026) ** 2 + ((Y + 0.03) / 0.055) ** 2 < 1) & (outer > 0.025)
    col[m & spot] = PURPLE
    for dx in (-0.018, 0.0, 0.018):
        col[m & (nrm[:, 1] < -0.4) & (Z < 0.026) & (Z > 0.006) & (np.abs(X - sx * 0.100 - dx) < 0.0022)] = INK

# ---------------- tail: purple rings, white tip
col[is_tail] = WHITE
ring = np.sin(2 * np.pi * (Z - 0.17) / 0.052) > 0.15
col[is_tail & ring & (Z < 0.53) & (Z > 0.19)] = PURPLE
img_arr = np.zeros((R, R, 4), np.float32)
filled = np.zeros((R, R), bool)
_o = np.argsort(strict, kind='stable'); px = px[_o]; col = col[_o]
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
img = bpy.data.images.new('Tiger_BaseColor', R, R, alpha=False)
img.pixels.foreach_set(img_arr.ravel())
img.filepath_raw = f'{OUTDIR}/Tiger_BaseColor.png'; img.file_format = 'PNG'; img.save()

mat = bpy.data.materials.new('Tiger_Mat'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.location = (-350, 250)
nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.75
me.materials.append(mat)

np.save(f'{OUTDIR}/_weights_check.npy', W)
print('VERTS', nV, 'TRIS', nT, 'TEXELS', len(pos))
bpy.ops.wm.save_as_mainfile(filepath=f'{OUTDIR}/_stage1.blend')
exec(open('anim_export3.py').read())
