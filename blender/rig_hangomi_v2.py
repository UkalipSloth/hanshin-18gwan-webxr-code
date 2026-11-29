# 한고미 v2 (리깅 없는 7파트 T포즈 메시)에 뼈대를 만들고 파트별 웨이트를 넣어 FBX로 내보냄
# 뼈 이름은 기존 한고미 리그와 동일 (pelvis, spine, chest, neck, head, upper_arm.L ...) → 기존 리타겟 도구(DanceRetargeter)가 그대로 동작
import bpy, mathutils, math, os, sys
from mathutils import Vector

SRC = r"D:\UNITY-HANSHIN-PD\한신대 마스코트\한고미v2\output\Hangomi_v2_Restored\Hangomi_v2_Restored_Unrigged.fbx"
OUT_DIR = r"D:\UNITY-HANSHIN-PD\한신대 마스코트\한고미v2\rigged"
os.makedirs(OUT_DIR, exist_ok=True)
OUT = os.path.join(OUT_DIR, "Hangomi.fbx")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
parts = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
print("parts", list(parts))

def bb(o):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))

armL_mn, armL_mx = bb(parts["Hangomi_Arm_L"])
legL_mn, legL_mx = bb(parts["Hangomi_Leg_L"])
head_mn, head_mx = bb(parts["Hangomi_Head"])
body_mn, body_mx = bb(parts["Hangomi_Body"])
tail_mn, tail_mx = bb(parts["Hangomi_Tail"])
sh = parts["Hangomi_Arm_L"].matrix_world.translation.copy()   # 어깨 회전 중심
hip = parts["Hangomi_Leg_L"].matrix_world.translation.copy()  # 고관절 회전 중심
neckP = parts["Hangomi_Head"].matrix_world.translation.copy() # 목 회전 중심
tailP = parts["Hangomi_Tail"].matrix_world.translation.copy()
armEnd = armL_mx.x
armY, armZ = sh.y, sh.z
legX = hip.x

# ---------- 뼈대 ----------
arm_obj = bpy.data.objects.new("Hangomi_Rig", bpy.data.armatures.new("Hangomi_Rig"))
bpy.context.collection.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_obj.data.edit_bones
def bone(name, h, t, parent=None, connect=False):
    b = eb.new(name); b.head = Vector(h); b.tail = Vector(t)
    if parent: b.parent = eb[parent]; b.use_connect = connect
    return b

bone("root", (0, 0, 0), (0, 0.15, 0))
bone("pelvis", (0, 0.01, hip.z), (0, 0.01, hip.z + 0.09), "root")
bone("spine", (0, 0.01, hip.z + 0.09), (0, 0.01, hip.z + 0.19), "pelvis", True)
bone("chest", (0, 0.01, hip.z + 0.19), (0, 0.01, sh.z), "spine", True)
bone("neck", (0, 0.01, sh.z), (0, 0.012, neckP.z + 0.02), "chest", True)
bone("head", (0, 0.012, neckP.z + 0.02), (0, 0.012, head_mx.z - 0.05), "neck", True)
L = armEnd - sh.x
for s, sx in (("L", 1), ("R", -1)):
    x0 = sh.x * sx
    bone(f"upper_arm.{s}", (x0, armY, armZ), (x0 + sx * L * 0.45, armY, armZ), "chest")
    bone(f"forearm.{s}", (x0 + sx * L * 0.45, armY, armZ), (x0 + sx * L * 0.8, armY, armZ), f"upper_arm.{s}", True)
    bone(f"hand.{s}", (x0 + sx * L * 0.8, armY, armZ), (x0 + sx * L, armY, armZ), f"forearm.{s}", True)
    lx = legX * sx
    bone(f"thigh.{s}", (lx, hip.y, hip.z), (lx, hip.y, hip.z * 0.5), "pelvis")
    bone(f"shin.{s}", (lx, hip.y, hip.z * 0.5), (lx, hip.y, 0.04), f"thigh.{s}", True)
    bone(f"foot.{s}", (lx, hip.y, 0.04), (lx, legL_mn.y, 0.03), f"shin.{s}", True)
bone("tail.01", (0, tailP.y, tailP.z), (0, (tailP.y + tail_mx.y) / 2, tailP.z), "pelvis")
bone("tail.02", (0, (tailP.y + tail_mx.y) / 2, tailP.z), (0, tail_mx.y, tailP.z), "tail.01", True)
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- 웨이트: 파트별로 해당 뼈 사슬에만 (축 방향 위치로 부드럽게 나눔) ----------
def chain_weights(obj, chain, axis_val, edges, blend=0.025):
    """chain: 뼈 이름들, axis_val(v)->스칼라, edges: 뼈 경계값 (len(chain)-1). 경계 근처는 blend 폭으로 섞음"""
    groups = {n: obj.vertex_groups.new(name=n) for n in chain}
    mw = obj.matrix_world
    for v in obj.data.vertices:
        a = axis_val(mw @ v.co)
        w = [0.0] * len(chain)
        idx = 0
        for i, e in enumerate(edges):
            if a > e: idx = i + 1
        w[idx] = 1.0
        # 경계 섞기
        for i, e in enumerate(edges):
            d = a - e
            if abs(d) < blend:
                t = 0.5 + d / (2 * blend)   # 0 → 앞 뼈, 1 → 뒤 뼈
                w = [0.0] * len(chain); w[i] = 1 - t; w[i + 1] = t
        for n, x in zip(chain, w):
            if x > 0: groups[n].add([v.index], x, 'REPLACE')

def rigid(obj, name):
    g = obj.vertex_groups.new(name=name)
    g.add([v.index for v in obj.data.vertices], 1.0, 'REPLACE')

rigid(parts["Hangomi_Head"], "head")
chain_weights(parts["Hangomi_Body"], ["pelvis", "spine", "chest"], lambda p: p.z, [hip.z + 0.09, hip.z + 0.19], 0.04)
for s, sx in (("L", 1), ("R", -1)):
    x0 = sh.x
    chain_weights(parts[f"Hangomi_Arm_{s}"], [f"upper_arm.{s}", f"forearm.{s}", f"hand.{s}"], lambda p, sx=sx: p.x * sx, [x0 + L * 0.45, x0 + L * 0.8], L * 0.2)
    # 다리는 위→아래: 값이 클수록 위쪽 → 음수로 뒤집어 사용
    chain_weights(parts[f"Hangomi_Leg_{s}"], [f"thigh.{s}", f"shin.{s}", f"foot.{s}"], lambda p: -p.z, [-hip.z * 0.5, -0.04], 0.04)
chain_weights(parts["Hangomi_Tail"], ["tail.01", "tail.02"], lambda p: p.y, [(tailP.y + tail_mx.y) / 2])

for o in parts.values():
    mw = o.matrix_world.copy()
    o.parent = arm_obj
    o.matrix_world = mw
    m = o.modifiers.new("Armature", 'ARMATURE'); m.object = arm_obj

# 간단 검증: 팔을 내리고 다리를 들어 변형이 되는지
pb = arm_obj.pose.bones
pb["upper_arm.L"].rotation_mode = 'XYZ'; pb["upper_arm.L"].rotation_euler = (0, 0, 0)
print("bones", [b.name for b in arm_obj.data.bones])
for o in parts.values():
    print("weights", o.name, [g.name for g in o.vertex_groups])

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "Hangomi_v2_Rigged.blend"))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.fbx(filepath=OUT, use_selection=True, apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL',
                         object_types={'ARMATURE', 'MESH'}, add_leaf_bones=False, bake_anim=False,
                         path_mode='COPY', embed_textures=True, axis_forward='-Z', axis_up='Y')
print("EXPORTED", OUT)
