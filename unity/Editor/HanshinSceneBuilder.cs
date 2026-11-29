// 한신대 장준하통일관 WebXR - 씬 자동 구성 도구
// 메뉴: Hanshin > Build All Scenes  (다시 실행하면 씬을 처음부터 재생성합니다. 수동 배치 수정은 덮어써지니 주의!)
using System.Collections.Generic;
using System.Linq;
using Needle.Typescript.GeneratedComponents;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class HanshinSceneBuilder
{
    const string Root = "Assets/Hanshin";
    const string SceneDir = Root + "/Scenes";
    const string MatDir = Root + "/Materials";
    const string AnimDir = Root + "/Animation";
    const string DanceBakedDir = Root + "/Animation/Dances/Baked";

    // SceneSwitcher 순서 = scenario.json floors[].sceneIndex (0~4) + 가짜 QR 공용 씬(5)
    static readonly string[] ContentScenes =
    {
        "Scene1_1F_Hangomi", "Scene2_2F_Hankku", "Scene3_3F_Kuo", "Scene4_4F_Photo", "Scene5_5F_Ending", "Scene6_Fake"
    };

    // 마스코트 색 (scenario.json 과 동일)
    const string ColHangomi = "#8f8fd6", ColHankku = "#5b4fc4", ColKuo = "#2e57c9";

    [MenuItem("Hanshin/Build All Scenes")]
    public static void BuildAll()
    {
        EnsureFolder(Root, "Materials"); EnsureFolder(Root, "Animation"); EnsureFolder(Root, "Scenes");

        AssetDatabase.DeleteAsset($"{SceneDir}/Scene0_Lobby.unity"); // 로비 없음: 1단계 QR = 건물 입구
        BuildFloor1();
        BuildFloor2();
        BuildFloor3();
        BuildFloor4();
        BuildFloor5();
        BuildFake();
        BuildMain();   // 마지막: 위 씬들을 SceneSwitcher에 연결
        Debug.Log("[Hanshin] 모든 씬 생성 완료. Main.unity 를 열고 Play 하세요.");
    }

    // ------------------------------------------------------------------ Main
    static void BuildMain()
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var exportGo = new GameObject("ExportInfo");
        var ei = exportGo.AddComponent<Needle.Engine.ExportInfo>();
        ei.DirectoryName = "Needle/HanshinWebXR";

        var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
        var cam = camGo.AddComponent<Camera>();
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = Hex("#dfe4f7");
        cam.nearClipPlane = 0.05f; cam.fieldOfView = 50;
        camGo.transform.position = new Vector3(0, 1.25f, 3.1f);
        camGo.transform.LookAt(new Vector3(0, 0.55f, 0));
        var orbit = camGo.AddComponent<Needle.Engine.Components.OrbitControls>();
        orbit.autoTarget = false; orbit.autoFit = false; orbit.enablePan = false;
        orbit.minZoom = 1.2f; orbit.maxZoom = 6f; orbit.enableDamping = true;
        orbit.minPolarAngle = 20 * Mathf.Deg2Rad; orbit.maxPolarAngle = 88 * Mathf.Deg2Rad; // three.js는 라디안
        orbit.clickBackgroundToFitScene = 0; orbit.doubleClickToFocus = false; orbit.middleClickToFocus = false;
        var lookAt = new GameObject("CameraTarget"); lookAt.transform.position = new Vector3(0, 0.55f, 0);
        orbit.lookAtTarget = lookAt.transform;

        var sun = new GameObject("Directional Light").AddComponent<Light>();
        sun.type = LightType.Directional; sun.intensity = 1.6f; sun.color = Hex("#fff6e8");
        sun.shadows = LightShadows.Soft;
        sun.transform.rotation = Quaternion.Euler(50, -30, 0);
        var fill = new GameObject("Fill Light").AddComponent<Light>();
        fill.type = LightType.Directional; fill.intensity = 0.7f; fill.color = Hex("#c9d4ff"); fill.shadows = LightShadows.None;
        fill.transform.rotation = Quaternion.Euler(20, 150, 0);
        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = Hex("#9aa3c7");

        // XR
        var xr = new GameObject("WebXR");
        var webxr = xr.AddComponent<Needle.Engine.WebXR>();
        webxr.createARButton = false; // 자체 'AR로 보기' 버튼 사용 (안내 후 시작, 대화창과 겹치지 않음) webxr.createVRButton = false; webxr.createQRCode = false;
        webxr.createSendToQuestButton = false; webxr.usePlacementReticle = true; webxr.usePlacementAdjustment = true;
        webxr.arScale = 2; // 값이 클수록 작게 보임: 실물 절반 크기 → 휴대폰 화면에 한눈에 들어옴 webxr.useQuicklookExport = false;

        // Game root: AR 배치 기준 + 씬 전환 + 게임 로직
        var game = new GameObject("Game");
        game.AddComponent<Needle.Engine.Components.WebARSessionRoot>();
        var sw = game.AddComponent<Needle.Engine.Components.SceneSwitcher>();
        sw.autoLoadFirstScene = false; sw.createMenuButtons = false; sw.queryParameterName = "";
        sw.useHistory = false; sw.useKeyboard = false; sw.useSwipe = false; sw.clamp = true;
        sw.useSceneLighting = false; sw.useSceneBackground = false; sw.preloadNext = 1; sw.preloadPrevious = 0;
        sw.scenes = new List<Needle.Engine.AssetReference>();
        foreach (var n in ContentScenes)
        {
            var asset = AssetDatabase.LoadAssetAtPath<SceneAsset>($"{SceneDir}/{n}.unity");
            sw.scenes.Add(new Needle.Engine.AssetReference { asset = asset });
        }
        var hg = game.AddComponent<HanshinGame>(); hg.@switcher = sw;
        game.AddComponent<Effects>().@scale = 1;

        EditorSceneManager.SaveScene(scene, $"{SceneDir}/Main.unity");
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene($"{SceneDir}/Main.unity", true) }
            .Concat(ContentScenes.Select(n => new EditorBuildSettingsScene($"{SceneDir}/{n}.unity", true))).ToArray();
    }

    // ------------------------------------------------------------------ Floors
    static void BuildFloor1()
    {
        var (scene, root, route) = NewContentScene("Scene1_1F_Hangomi", "1F");
        Pedestal(root.transform, Vector3.zero, 1.6f, "#d9dbf3");
        // 1단계: 한고미가 유품을 설명 → 제자리 (돌아다니지 않음)
        var m = Mascot(root.transform, "Hangomi", "한고미", ColHangomi, new Vector3(-0.5f, 0, 0.15f), 0.65f, wander: false);
        route.@mascots = new[] { m };
        // 유품 2종 (실제 FBX) - 앞면이 늘 사용자 쪽을 보게
        var book = Relic(root.transform, "Hanshin/Models/Relic_Book/Relic_Book", "magazine", new Vector3(0.15f, 0.22f, 0.15f), 0.5f, "#ffd34d");
        var robe = Relic(root.transform, "Hanshin/Models/Relic_Robe/Relic_Robe", "robe", new Vector3(0.62f, 0.22f, -0.05f), 0.6f, "#ffd34d");
        Pedestal(root.transform, new Vector3(0.15f, 0, 0.15f), 0.38f, "#8a7a63", 0.22f);
        Pedestal(root.transform, new Vector3(0.62f, 0, -0.05f), 0.45f, "#8a7a63", 0.22f);
        route.@effectAnchor = m.transform;
        Save(scene);
    }

    static void BuildFloor2()
    {
        // 2단계 18207: 한꾸 + '60주년기념관 → 장준하통일관' 간판 2개
        var (scene, root, route) = NewContentScene("Scene2_2F_Hankku", "2F");
        Pedestal(root.transform, Vector3.zero, 1.6f, "#d5d1f1");
        var m = Mascot(root.transform, "Hankku", "한꾸", ColHankku, new Vector3(-0.45f, 0, 0.15f), 0.7f, wander: true);
        m.@wanderRadius = 0.22f; // 간판과 겹치지 않게
        route.@mascots = new[] { m };
        var oldSign = Sign(root.transform, "Sign_Old", "60주년\n기념관", "OLD · ~2020", "#6b6257", "#f4ead8", "#c9b48f", new Vector3(0.2f, 0.42f, 0.2f), 0.46f, 0.3f);
        AddRelic(oldSign, "oldsign", "#ffd34d");
        var newSign = Sign(root.transform, "Sign_New", "장준하\n통일관", "NEW · 2020.11.17", "#1b2a6b", "#ffffff", "#ffd34d", new Vector3(0.62f, 0.52f, -0.05f), 0.5f, 0.32f);
        AddRelic(newSign, "newsign", "#ffd34d");
        route.@effectAnchor = m.transform;
        Save(scene);
    }

    static void BuildFloor3()
    {
        // 3단계 18314: 쿠오 + 1층 멀티 라운지 현판 'Buen Camino' + AI GPU 서버
        var (scene, root, route) = NewContentScene("Scene3_3F_Kuo", "3F");
        Pedestal(root.transform, Vector3.zero, 1.6f, "#cfdaf5");
        var m = Mascot(root.transform, "Kuo", "쿠오", ColKuo, new Vector3(-0.45f, 0, 0.15f), 0.6f, wander: true);
        m.@wanderRadius = 0.22f; // 현판·서버와 겹치지 않게
        route.@mascots = new[] { m };
        var plaque = Sign(root.transform, "Plaque_BuenCamino", "Buen\nCamino", "1F MULTI LOUNGE · 2025", "#fff6e0", "#1b2a6b", "#e0a420", new Vector3(0.2f, 0.45f, 0.2f), 0.5f, 0.3f);
        AddRelic(plaque, "lounge", "#ffd34d");
        Pedestal(root.transform, new Vector3(0.62f, 0, -0.05f), 0.36f, "#3a3f55", 0.06f);
        var gpu = Primitive(root.transform, PrimitiveType.Cube, "GPU_Server", new Vector3(0.62f, 0.27f, -0.05f), new Vector3(0.22f, 0.36f, 0.3f), "#22263a", "#3cf0ff", 0.25f);
        var led = Primitive(root.transform, PrimitiveType.Cube, "GPU_Led", Vector3.zero, new Vector3(0.9f, 0.06f, 1.02f), "#3cf0ff", "#3cf0ff", 2.5f);
        led.transform.SetParent(gpu.transform, false); led.transform.localPosition = new Vector3(0, 0.25f, 0);
        var led2 = Object.Instantiate(led, gpu.transform); led2.name = "GPU_Led2"; led2.transform.localPosition = new Vector3(0, -0.05f, 0);
        AddRelic(gpu, "gpu", "#3cf0ff");
        route.@effectAnchor = m.transform;
        Save(scene);
    }

    static void BuildFloor4()
    {
        // 4단계 18414: 조커 스테이지 - 마스코트 없음, 교수님 포토카드 4장이 떠 있음 (실제 게임은 화면 카드 맞추기)
        var (scene, root, route) = NewContentScene("Scene4_4F_Photo", "4F");
        Pedestal(root.transform, Vector3.zero, 1.6f, "#f1e7cf");
        string[] names = { "이양선\n교수님", "최현범\n교수님", "임익수\n교수님", "류승택\n교수님" };
        string[] cols = { "#5b4fc4", "#2e57c9", "#8f8fd6", "#e0a420" };
        for (int i = 0; i < 4; i++)
        {
            float a = (i - 1.5f) * 0.42f;
            var card = Sign(root.transform, "PhotoCard_" + i, names[i], "PHOTO CARD", cols[i], "#ffffff", "#ffd34d",
                new Vector3(Mathf.Sin(a) * 0.55f, 0.45f + (i % 2) * 0.12f, -Mathf.Cos(a) * 0.25f + 0.1f), 0.26f, 0.36f);
            var f = card.AddComponent<FloatSpin>(); f.@spinSpeed = 0; f.@faceCamera = true; f.@swayDegrees = 25; f.@bobHeight = 0.04f; f.@bobSpeed = 1.2f + i * 0.2f;
        }
        route.@mascots = new MascotActor[0];
        var anchor = new GameObject("EffectAnchor"); anchor.transform.SetParent(root.transform, false); anchor.transform.localPosition = new Vector3(0, 0.3f, 0);
        route.@effectAnchor = anchor.transform;
        Save(scene);
    }

    static void BuildFloor5()
    {
        // 5단계 18308: 엔딩 - 세 마스코트 돌아다님 + 유품 2종 + 단서 현판
        var (scene, root, route) = NewContentScene("Scene5_5F_Ending", "5F");
        Pedestal(root.transform, Vector3.zero, 1.7f, "#d6dcf6");
        var a = Mascot(root.transform, "Hangomi", "한고미", ColHangomi, new Vector3(-0.5f, 0, 0.25f), 0.6f, wander: true);
        var b = Mascot(root.transform, "Hankku", "한꾸", ColHankku, new Vector3(0, 0, 0.35f), 0.65f, wander: true);
        var c = Mascot(root.transform, "Kuo", "쿠오", ColKuo, new Vector3(0.5f, 0, 0.25f), 0.55f, wander: true);
        foreach (var x in new[] { a, b, c }) x.@wanderRadius = 0.22f;
        route.@mascots = new[] { a, b, c };
        Relic(root.transform, "Hanshin/Models/Relic_Book/Relic_Book", null, new Vector3(-0.45f, 0, -0.45f), 0.55f, null);
        Relic(root.transform, "Hanshin/Models/Relic_Robe/Relic_Robe", null, new Vector3(0.45f, 0, -0.45f), 0.75f, null);
        var board = Sign(root.transform, "Board_Clues", "민주주의 · 기억 · 좋은 길", "18관의 비밀", "#1b2a6b", "#ffffff", "#ffd34d", new Vector3(0, 0.75f, -0.55f), 0.8f, 0.22f);
        var bf = board.AddComponent<FloatSpin>(); bf.@spinSpeed = 0; bf.@faceCamera = true; bf.@swayDegrees = 6; bf.@bobHeight = 0.02f;
        var anchor = new GameObject("EffectAnchor"); anchor.transform.SetParent(root.transform, false);
        route.@effectAnchor = anchor.transform;
        Save(scene);
    }

    static void BuildFake()
    {
        // 가짜 QR 공용 씬: 해당 QR의 마스코트 하나만 등장해서 놀림 + 물음표 간판
        var (scene, root, route) = NewContentScene("Scene6_Fake", "fake");
        Pedestal(root.transform, Vector3.zero, 1.3f, "#efe3ff");
        var a = Mascot(root.transform, "Hangomi", "한고미", ColHangomi, new Vector3(0, 0, 0.15f), 0.65f, wander: true);
        var b = Mascot(root.transform, "Hankku", "한꾸", ColHankku, new Vector3(0, 0, 0.15f), 0.7f, wander: true);
        var c = Mascot(root.transform, "Kuo", "쿠오", ColKuo, new Vector3(0, 0, 0.15f), 0.6f, wander: true);
        foreach (var x in new[] { a, b, c }) x.@wanderRadius = 0.25f;
        route.@mascots = new[] { a, b, c };
        var sign = Sign(root.transform, "Sign_Fake", "메롱~\n가짜 QR!", "TRAP · SUB HINT", "#ff7aa2", "#ffffff", "#ffd34d", new Vector3(0.35f, 0.75f, -0.35f), 0.46f, 0.32f);
        var sf = sign.AddComponent<FloatSpin>(); sf.@spinSpeed = 0; sf.@faceCamera = true; sf.@swayDegrees = 20; sf.@bobHeight = 0.05f;
        var anchor = new GameObject("EffectAnchor"); anchor.transform.SetParent(root.transform, false);
        route.@effectAnchor = anchor.transform;
        Save(scene);
    }

    // ------------------------------------------------------------------ helpers
    static (UnityEngine.SceneManagement.Scene, GameObject, FloorRoute) NewContentScene(string name, string floorId)
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var root = new GameObject("Floor_" + floorId);
        var route = root.AddComponent<FloorRoute>();
        route.@floorId = floorId;
        return (scene, root, route);
    }

    static void Save(UnityEngine.SceneManagement.Scene scene)
    {
        var name = scene.GetRootGameObjects()[0].GetComponent<FloorRoute>().@floorId;
        var file = ContentScenes.First(n => name == "fake" ? n.EndsWith("_Fake") : n.Contains("_" + name + "_"));
        EditorSceneManager.SaveScene(scene, $"{SceneDir}/{file}.unity");
    }

    static MascotActor Mascot(Transform parent, string model, string displayName, string color, Vector3 pos, float scale, bool wander = false)
    {
        var holder = new GameObject("Mascot_" + model);
        holder.transform.SetParent(parent, false);
        holder.transform.localPosition = Mirror(pos);
        var prefab = AssetDatabase.LoadAssetAtPath<GameObject>($"{Root}/Models/{model}/{model}.fbx");
        var inst = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
        inst.transform.SetParent(holder.transform, false);
        inst.transform.localScale = Vector3.one * scale;

        var clips = AssetDatabase.LoadAllAssetsAtPath($"{Root}/Models/{model}/{model}.fbx").OfType<AnimationClip>()
            .Where(c => !c.name.StartsWith("__preview"))
            // Hanshin > Bake Dances 로 만든 춤(+쿠오 Idle) 클립: Baked/{model}_{State}.anim
            .Concat(AssetDatabase.FindAssets("t:AnimationClip", new[] { DanceBakedDir })
                .Select(AssetDatabase.GUIDToAssetPath)
                .Where(p => System.IO.Path.GetFileNameWithoutExtension(p).StartsWith(model + "_"))
                .Select(p => { var c = AssetDatabase.LoadAssetAtPath<AnimationClip>(p); c.name = System.IO.Path.GetFileNameWithoutExtension(p).Substring(model.Length + 1); return c; }))
            .ToArray();
        if (clips.Length > 0)
        {
            var anim = inst.GetComponent<Animator>();
            if (anim == null) anim = inst.AddComponent<Animator>();
            anim.runtimeAnimatorController = GetController(model, clips);
            anim.applyRootMotion = false;
        }

        // 충돌: 바닥 기준 캡슐 콜라이더 (Inspector에서 Radius 조절 가능). 실제 물리 대신 MascotActor가 읽어서 피해 다님
        var b = new Bounds(holder.transform.position, Vector3.zero);
        foreach (var rr in inst.GetComponentsInChildren<Renderer>()) b.Encapsulate(rr.bounds);
        var cap = holder.AddComponent<CapsuleCollider>();
        cap.isTrigger = true;
        cap.radius = Mathf.Max(0.06f, 0.42f * Mathf.Min(b.size.x, b.size.z));  // 몸통 기준 (큰 머리는 살짝 겹쳐도 OK)
        cap.height = Mathf.Max(cap.radius * 2, b.size.y);
        cap.center = new Vector3(0, b.size.y / 2f, 0);

        var actor = holder.AddComponent<MascotActor>();
        actor.@mascotName = displayName; actor.@color = color;
        actor.@hiddenOnStart = true; actor.@faceCamera = true; actor.@visual = inst.transform;
        // 대표 춤: 쿠오=Silly, 한꾸=B-boy, 한고미=Swing
        actor.@danceState = model == "Kuo" ? "Dance_Silly" : model == "Hankku" ? "Dance_Bboy" : "Dance_Swing";
        // 쿠오: Mixamo Idle(움직이는 대기 동작)이 있으면 그걸 쓰고, 없으면(정지 자세) 코드 숨쉬기
        var idleClip = clips.FirstOrDefault(c => c.name == "Idle");
        actor.@proceduralIdle = model == "Kuo" && (idleClip == null || idleClip.length < 1.1f);
        // 가만히 있을 때 무작위로 하는 재미 동작 (Hanshin > Bake Dances 로 만든 Fun_* 클립)
        var fun = clips.Where(c => c.name.StartsWith("Fun_")).OrderBy(c => c.name).ToArray();
        actor.@funStates = fun.Select(c => c.name).ToArray();
        // 반복(loop) 클립은 2.5초 이상이 되도록 여러 번 재생
        actor.@funSeconds = fun.Select(c => c.isLooping ? c.length * Mathf.Ceil(2.5f / Mathf.Max(0.1f, c.length)) : c.length).ToArray();
        // 돌아다니기: Mixamo 이동 춤(Move_*)을 추면서 무대 위를 걸어 다님 (1단계 한고미는 제자리)
        actor.@wander = wander;
        actor.@moveStates = clips.Where(c => c.name.StartsWith("Move_")).Select(c => c.name).Distinct().OrderBy(n => n).ToArray();
        actor.@wanderRadius = 0.3f; actor.@moveSpeed = 0.13f; // 소품(간판·서버)과 겹치지 않는 반경
        return actor;
    }

    static AnimatorController GetController(string model, AnimationClip[] clips)
    {
        var path = $"{AnimDir}/{model}.controller";
        AssetDatabase.DeleteAsset(path);
        var ctrl = AnimatorController.CreateAnimatorControllerAtPath(path);
        var sm = ctrl.layers[0].stateMachine;
        var names = new[] { "Idle", "Talk", "Wave", "Walk", "Dance_Silly", "Dance_Bboy", "Dance_Swing" }
            .Concat(clips.Select(c => c.name).Where(n => n.StartsWith("Fun_") || n.StartsWith("Move_") || n.StartsWith("Event_")).Distinct().OrderBy(n => n));
        foreach (var name in names)
        {
            var clip = clips.FirstOrDefault(c => c.name == name || c.name.EndsWith("|" + name));
            if (clip == null) continue;
            var st = sm.AddState(name);
            st.motion = clip;
            if (name == "Idle") sm.defaultState = st;
        }
        // Wave 후 자동으로 Idle 복귀
        var idle = sm.states.FirstOrDefault(s => s.state.name == "Idle").state;
        if (idle != null)
        {
            // Wave / 춤이 끝나면 자동으로 Idle 복귀
            foreach (var cs in sm.states.Where(s => (s.state.name == "Wave" || s.state.name.StartsWith("Dance_") || s.state.name.StartsWith("Fun_") || s.state.name.StartsWith("Event_"))
                                                    && !((s.state.motion as AnimationClip)?.isLooping ?? false)))
            {
                var tr = cs.state.AddTransition(idle); tr.hasExitTime = true; tr.exitTime = 0.97f; tr.duration = 0.25f;
            }
        }
        return ctrl;
    }

    static GameObject Relic(Transform parent, string modelPath, string relicId, Vector3 pos, float scale, string glow)
    {
        var prefab = AssetDatabase.LoadAssetAtPath<GameObject>($"Assets/{modelPath}.fbx");
        var inst = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
        inst.name = "Relic_" + (relicId ?? prefab.name);
        inst.transform.SetParent(parent, false);
        inst.transform.localPosition = Mirror(pos);
        inst.transform.localScale = Vector3.one * scale;
        if (relicId != null) AddRelic(inst, relicId, glow);
        else AddBlocker(inst);
        return inst;
    }

    /// 소품 충돌: 렌더러 크기에 맞춘 박스 콜라이더 (isTrigger — 물리 반응 없이 마스코트 길막용)
    static void AddBlocker(GameObject go, Vector3? sizeOverride = null)
    {
        if (go.GetComponent<Collider>() != null) return;
        var box = go.AddComponent<BoxCollider>();
        box.isTrigger = true;
        if (sizeOverride.HasValue) { box.size = sizeOverride.Value; box.center = Vector3.zero; return; }
        var rs = go.GetComponentsInChildren<Renderer>();
        if (rs.Length == 0) return;
        var b = rs[0].bounds; foreach (var r in rs) b.Encapsulate(r.bounds);
        var inv = go.transform.worldToLocalMatrix;
        var c = inv.MultiplyPoint3x4(b.center);
        var s = go.transform.lossyScale;
        box.center = c;
        box.size = new Vector3(b.size.x / Mathf.Max(1e-4f, Mathf.Abs(s.x)), b.size.y / Mathf.Max(1e-4f, Mathf.Abs(s.y)), b.size.z / Mathf.Max(1e-4f, Mathf.Abs(s.z)));
    }

    static void AddRelic(GameObject go, string id, string glow)
    {
        AddBlocker(go);
        var r = go.AddComponent<RelicTap>();
        r.@relicId = id; r.@glowColor = glow ?? "#ffd34d";
        var f = go.AddComponent<FloatSpin>(); f.@spinSpeed = 0; f.@bobHeight = 0.02f;
        f.@faceCamera = true; f.@swayDegrees = 15; // 계속 돌면 뒷면이 보임 → 사용자 쪽을 보며 살짝 흔들림
    }

    static GameObject Sign(Transform parent, string name, string text, string sub, string bg, string fg, string accent, Vector3 pos, float w, float h)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = Mirror(pos);
        var tp = go.AddComponent<TextPanel>();
        tp.@text = text; tp.@subText = sub; // 줄바꿈(\n) 그대로 저장 → TextPanel이 줄 단위로 그림
        tp.@background = bg; tp.@foreground = fg; tp.@accent = accent; tp.@width = w; tp.@height = h;
        AddBlocker(go, new Vector3(w, h, 0.12f)); // 간판 아래로 마스코트가 지나가지 않게
        return go;
    }

    static GameObject Pedestal(Transform parent, Vector3 pos, float diameter, string color, float height = 0.04f)
    {
        var go = Primitive(parent, PrimitiveType.Cylinder, "Pedestal", pos + Vector3.up * (height / 2f), new Vector3(diameter, height / 2f, diameter), color, null, 0);
        if (diameter > 1f) go.AddComponent<Needle.Typescript.GeneratedComponents.Stage>().@arOpacity = 0.35f; // 큰 무대: 매끈하게 + AR에서 반투명
        else AddBlocker(go, Vector3.one); // 작은 받침대는 길막 (실린더 로컬 크기 1)
        return go;
    }

    static GameObject Primitive(Transform parent, PrimitiveType type, string name, Vector3 pos, Vector3 scale, string color, string emission, float emissionIntensity)
    {
        var go = GameObject.CreatePrimitive(type);
        Object.DestroyImmediate(go.GetComponent<Collider>());
        go.name = name;
        go.transform.SetParent(parent, false);
        go.transform.localPosition = Mirror(pos); go.transform.localScale = scale;
        go.GetComponent<MeshRenderer>().sharedMaterial = Mat(name.Split('_')[0] + "_" + color.Trim('#') + (emission != null ? "_E" + emission.Trim('#') : ""), color, emission, emissionIntensity);
        return go;
    }

    static Material Mat(string key, string color, string emission, float intensity)
    {
        var path = $"{MatDir}/{key}.mat";
        var m = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (m == null) { m = new Material(Shader.Find("Universal Render Pipeline/Lit")); AssetDatabase.CreateAsset(m, path); }
        m.SetColor("_BaseColor", Hex(color));
        m.SetFloat("_Smoothness", 0.35f);
        if (emission != null)
        {
            m.EnableKeyword("_EMISSION");
            m.SetColor("_EmissionColor", Hex(emission) * intensity);
            m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
        }
        EditorUtility.SetDirty(m);
        return m;
    }

    // 카메라(+Z 쪽)에서 볼 때 좌표 X가 좌우 반대로 보이므로 배치 좌표를 반전
    static Vector3 Mirror(Vector3 p) => new Vector3(-p.x, p.y, p.z);

    static Color Hex(string hex) { ColorUtility.TryParseHtmlString(hex, out var c); return c; }

    static void EnsureFolder(string parent, string name)
    {
        if (!AssetDatabase.IsValidFolder($"{parent}/{name}")) AssetDatabase.CreateFolder(parent, name);
    }
}
