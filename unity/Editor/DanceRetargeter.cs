// 쿠오 리그(Mixamo 출력) 춤 애니메이션 → 각 마스코트 스켈레톤으로 리타겟 + 베이크
// 메뉴: Hanshin > Bake Dances
// - 원본: Assets/Hanshin/Animation/Dances/Dance_*.fbx  (애니메이션 전용, 쿠오 본 이름)
// - 결과: Assets/Hanshin/Animation/Dances/Baked/{Kuo|Hankku|Hangomi}_Dance_{Silly|Bboy|Swing}.anim (+ Kuo_Idle.anim)
// - 추가 모션: Assets/Hanshin/Animation/Mixamo/{상태이름}.fbx  (예: Fun_Clap.fbx, Idle.fbx, Talk.fbx)
//   Fun_* = 가만히 있을 때 무작위 재미 동작(모든 마스코트), Move_* = 돌아다닐 때 추는 이동 춤(루프), Idle/Talk/Wave = 쿠오 전용(한꾸·한고미는 자체 클립 사용)
// 본 매칭: 이름 정규화(소문자, . _ 공백 제거)  예) UpperArm.L == upper_arm.L, Tail_01 == tail.01
// 회전: 몸통/머리/꼬리/손발 = 월드 회전 변화량 복사, 팔·다리 = 뼈 방향 맞추기(휴지 자세가 T/A로 달라도 대응)
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

public static class DanceRetargeter
{
    const string DanceDir = "Assets/Hanshin/Animation/Dances";
    const string OutDir = DanceDir + "/Baked";
    const string MixamoDir = "Assets/Hanshin/Animation/Mixamo";
    static readonly string[] KuoOnly = { "Idle", "Talk", "Wave" };
    static readonly string[] LoopStates = { "Idle", "Talk", "Event_Think" };
    const string SourceRestModel = "Assets/Hanshin/Models/Kuo/Kuo.fbx";
    const float Fps = 30f;

    static readonly (string file, string state)[] Dances =
    {
        ("Dance_SillyDancing", "Dance_Silly"),
        ("Dance_BboyHipHop", "Dance_Bboy"),
        ("Dance_SwingDancing", "Dance_Swing"),
    };

    static readonly string[] Models = { "Kuo", "Hankku", "Hangomi" };
    static readonly string[] DirectionBones = { "upperarm", "forearm", "thigh", "shin" };

    [MenuItem("Hanshin/Bake Dances")]
    public static void BakeAll()
    {
        if (!AssetDatabase.IsValidFolder(OutDir)) AssetDatabase.CreateFolder(DanceDir, "Baked");
        foreach (var model in Models)
        {
            foreach (var (file, state) in Dances)
                Bake(model, $"{DanceDir}/{file}.fbx", state, exactCopy: model == "Kuo");
            bool hasMixamoIdle = false;
            foreach (var path in MixamoClips())
            {
                var state = System.IO.Path.GetFileNameWithoutExtension(path);
                if (KuoOnly.Contains(state) && model == "Hankku") continue; // 한꾸만 자체 Idle/Talk/Wave 클립 사용 (쿠오·한고미v2는 클립 없음)
                Bake(model, path, state, exactCopy: model == "Kuo", loop: LoopStates.Contains(state));
                if (state == "Idle") hasMixamoIdle = true;
            }
            if (model == "Kuo" && !hasMixamoIdle) BakeRestIdle(model);
        }
        AssetDatabase.SaveAssets();
        Debug.Log("[Hanshin] 춤 베이크 완료 → " + OutDir);
    }

    static IEnumerable<string> MixamoClips() =>
        AssetDatabase.IsValidFolder(MixamoDir)
            ? System.IO.Directory.GetFiles(MixamoDir, "*.fbx").Select(p => p.Replace("\\", "/")).OrderBy(p => p)
            : Enumerable.Empty<string>();

    static string Norm(string n) => n.ToLowerInvariant().Replace(".", "").Replace("_", "").Replace(" ", "");

    static Dictionary<string, Transform> BoneMap(GameObject root)
    {
        var d = new Dictionary<string, Transform>();
        foreach (var t in root.GetComponentsInChildren<Transform>(true))
        {
            if (t == root.transform || t.GetComponent<Renderer>() != null) continue;
            var k = Norm(t.name);
            if (!d.ContainsKey(k)) d[k] = t;
        }
        return d;
    }

    static Transform RigRoot(GameObject model) =>
        model.GetComponentsInChildren<Transform>(true).First(t => t.Cast<Transform>().Any(c => Norm(c.name) == "root"));

    static GameObject Spawn(string path)
    {
        var go = (GameObject)Object.Instantiate(AssetDatabase.LoadAssetAtPath<GameObject>(path));
        go.hideFlags = HideFlags.HideAndDontSave;
        // 루트 트랜스폼은 FBX 그대로 둠 (춤 FBX는 루트 노드에 축 변환 회전/스케일이 들어 있을 수 있음)
        return go;
    }

    static void Bake(string model, string dancePath, string state, bool exactCopy, bool loop = false)
    {
        var clip = AssetDatabase.LoadAllAssetsAtPath(dancePath).OfType<AnimationClip>().First(c => !c.name.StartsWith("__preview"));
        var src = Spawn(dancePath);                                  // 춤 재생용
        var srcRest = Spawn(SourceRestModel);                         // 쿠오 휴지 자세 (기준)
        var tgt = Spawn($"Assets/Hanshin/Models/{model}/{model}.fbx");
        try
        {
            var srcMap = BoneMap(src);
            var restMap = BoneMap(srcRest);
            var tgtMap = BoneMap(tgt);
            var tgtRig = RigRoot(tgt);

            // 휴지 자세 저장
            var srcRestRot = restMap.ToDictionary(kv => kv.Key, kv => kv.Value.rotation);
            var srcRestPos = restMap.ToDictionary(kv => kv.Key, kv => kv.Value.position);
            var tgtRestLocal = tgtMap.ToDictionary(kv => kv.Key, kv => kv.Value.localRotation);
            var tgtRestRot = tgtMap.ToDictionary(kv => kv.Key, kv => kv.Value.rotation);
            var tgtRestPos = tgtMap.ToDictionary(kv => kv.Key, kv => kv.Value.position);
            float heightRatio = tgtRestPos.TryGetValue("pelvis", out var tp) && srcRestPos.TryGetValue("pelvis", out var sp) && sp.y > 1e-4f ? tp.y / sp.y : 1f;

            // 부모 → 자식 순서
            var order = tgtRig.GetComponentsInChildren<Transform>(true).Where(t => t.GetComponent<Renderer>() == null).ToList();

            var rec = new GameObjectRecorder(tgt);
            rec.BindComponentsOfType<Transform>(tgtRig.gameObject, true);

            int frames = Mathf.Max(2, Mathf.RoundToInt(clip.length * Fps) + 1);
            for (int f = 0; f < frames; f++)
            {
                clip.SampleAnimation(src, Mathf.Min(clip.length, f / Fps));
                foreach (var bone in order)
                {
                    var key = Norm(bone.name);
                    if (!srcMap.TryGetValue(key, out var s) || !srcRestRot.ContainsKey(key)) continue;

                    bool useDirection = !exactCopy && DirectionBones.Any(p => key.StartsWith(p));
                    Transform tChild = null, sChild = null;
                    if (useDirection)
                    {
                        tChild = bone.Cast<Transform>().FirstOrDefault(c => srcMap.ContainsKey(Norm(c.name)));
                        if (tChild != null) sChild = srcMap[Norm(tChild.name)];
                    }

                    if (useDirection && tChild != null)
                    {
                        bone.localRotation = tgtRestLocal[key];
                        var cur = tChild.position - bone.position;
                        var want = sChild.position - s.position;
                        if (cur.sqrMagnitude > 1e-10f && want.sqrMagnitude > 1e-10f)
                            bone.rotation = Quaternion.FromToRotation(cur, want) * bone.rotation;
                    }
                    else
                    {
                        // 월드 회전 변화량: anim * inverse(rest) * targetRest
                        bone.rotation = s.rotation * Quaternion.Inverse(srcRestRot[key]) * tgtRestRot[key];
                    }

                    if (key == "root" || key == "pelvis")
                    {
                        var delta = (s.position - srcRestPos[key]) * heightRatio;
                        // 몸 전체가 옆으로 미끄러지면 옆 마스코트·소품을 파고듦 →
                        //  - 춤: 엉덩이 흔들림 정도(6cm)만 남김
                        //  - 이동·재미·이벤트 동작(백플립·옆돌기 등): 제자리 동작만 (실제 이동은 MascotActor)
                        if (state.StartsWith("Dance_"))
                        {
                            var h = new Vector2(delta.x, delta.z);
                            if (h.magnitude > 0.06f) { h = h.normalized * 0.06f; delta.x = h.x; delta.z = h.y; }
                        }
                        else if (key == "root" || state.StartsWith("Move_") || state.StartsWith("Fun_") || state.StartsWith("Event_")) { delta.x = 0; delta.z = 0; }
                        bone.position = tgtRestPos[key] + delta;
                    }
                }
                rec.TakeSnapshot(f == 0 ? 0f : 1f / Fps);
            }

            // 짧은 동작(박수·점프·손 흔들기)은 반복 재생 → MascotActor가 시간이 되면 Idle로 돌려놓음
            if (state == "Wave" || state.StartsWith("Move_") || (state.StartsWith("Fun_") && clip.length < 2.5f)) loop = true;
            Save(rec, $"{OutDir}/{model}_{state}.anim", $"{model}_{state}", loop: loop);
            rec.ResetRecording();
        }
        finally
        {
            Object.DestroyImmediate(src); Object.DestroyImmediate(srcRest); Object.DestroyImmediate(tgt);
        }
    }

    /// 쿠오 FBX에는 클립이 없어서 휴지 자세 Idle 클립을 만들어 둠 (춤이 끝나면 돌아갈 상태)
    static void BakeRestIdle(string model)
    {
        var tgt = Spawn($"Assets/Hanshin/Models/{model}/{model}.fbx");
        try
        {
            var rec = new GameObjectRecorder(tgt);
            rec.BindComponentsOfType<Transform>(RigRoot(tgt).gameObject, true);
            rec.TakeSnapshot(0f); rec.TakeSnapshot(1f);
            Save(rec, $"{OutDir}/{model}_Idle.anim", $"{model}_Idle", loop: true);
        }
        finally { Object.DestroyImmediate(tgt); }
    }

    static void Save(GameObjectRecorder rec, string path, string name, bool loop)
    {
        var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
        if (clip == null) { clip = new AnimationClip(); AssetDatabase.CreateAsset(clip, path); }
        clip.name = name;
        rec.SaveToClip(clip, Fps);
        var settings = AnimationUtility.GetAnimationClipSettings(clip);
        settings.loopTime = loop;
        AnimationUtility.SetAnimationClipSettings(clip, settings);
        EditorUtility.SetDirty(clip);
    }
}
