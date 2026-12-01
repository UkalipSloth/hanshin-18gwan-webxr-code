import { Behaviour, NeedleXRSession, OrbitControls, registerType, SceneSwitcher, serializable, WebARSessionRoot, WebXR } from "@needle-tools/engine";
import { Object3D, Vector3 } from "three";
import { GameState } from "./GameState.js";
import { HanshinUI } from "./HanshinUI.js";

/**
 * Main 씬 루트 컨트롤러.
 * - QR 주소의 ?qr=N 을 읽어 SceneSwitcher의 N번째 씬(층)을 로드
 *   (SceneSwitcher.scenes 순서 = scenario.json floors[].qr 순서: 0 로비, 1 1F ... 5 5F)
 * - 2D UI(HanshinUI)를 생성하고 층 씬(FloorRoute)들이 공유
 *
 * QR 예시:  https://<배포주소>/?qr=1   → 1층 유품전시실
 * 진행 초기화(테스트용): ?reset=1
 */
@registerType
export class HanshinGame extends Behaviour {

    static instance: HanshinGame | null = null;

    // @type Needle.Engine.Components.SceneSwitcher
    @serializable(SceneSwitcher) switcher: SceneSwitcher | null = null;

    // @nonSerialized
    ui!: HanshinUI;
    private loading = false;

    /** 지금 사용자가 봐야 할 대상 (FloorRoute가 지정). 화면 밖이면 가장자리에 화살표 표시 */
    // @nonSerialized
    focus: Object3D | null = null;
    private tmp = new Vector3();
    private wasInAR = false;
    /** AR 진입 후 바닥 안내를 보여 줄 시각 (5초) */
    private arGuideUntil = 0;
    static readonly ArGuideSeconds = 5;

    awake() {
        HanshinGame.instance = this;
        GameState.handleResetParam();
        this.ui = new HanshinUI(this.context.arOverlayElement ?? this.context.domElement);
        this.ui.onNewRun = () => this.goTo(GameState.floors[0].qr, true);
    }

    onDestroy() {
        window.removeEventListener("resize", this.onResize);
        this.ui?.dispose();
        if (HanshinGame.instance === this) HanshinGame.instance = null;
    }

    start() {
        if (!this.switcher) this.switcher = this.gameObject.getComponent(SceneSwitcher);
        // QR 주소 ?qr=1..5 (진짜) / 2a·2b… (가짜). 없으면 1단계(입구)
        this.goTo(GameState.readQrParam() ?? GameState.floors[0].qr);
        this.fitCamera();
        window.addEventListener("resize", this.onResize);
        this.setupAR();
        this.checkInAppBrowser();
    }

    /** 카카오톡·네이버 등 앱 안 브라우저 → 기록이 끊기고 AR이 안 되므로 외부 브라우저 안내 (세션당 1번) */
    private checkInAppBrowser() {
        const ua = navigator.userAgent;
        const apps: [RegExp, string][] = [[/KAKAOTALK/i, "카카오톡"], [/NAVER\(inapp|NAVER/i, "네이버 앱"], [/Instagram/i, "인스타그램"],
            [/FBAN|FBAV/i, "페이스북"], [/Line\//i, "라인"], [/DaumApps/i, "다음 앱"], [/everytime/i, "에브리타임"], [/; wv\)/, "앱"]];
        const hit = apps.find(([re]) => re.test(ua));
        if (!hit) return;
        try { if (sessionStorage.getItem("hx_inapp_warned")) return; sessionStorage.setItem("hx_inapp_warned", "1"); } catch { /* 무시 */ }
        const android = /Android/i.test(ua);
        const url = location.href;
        this.ui.inAppWarning(hit[1], android, () => {
            if (/KAKAOTALK/i.test(ua)) location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(url);
            else location.href = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
        });
    }

    // ---------------- AR ----------------
    private async setupAR() {
        const xr = this.findWebXR();
        let ok = false;
        try { ok = await NeedleXRSession.isARSupported(); } catch { ok = false; }
        if (!ok || !xr) return; // iOS 등 AR 미지원: 3D 화면으로만 진행
        this.ui.setARButton(true, async () => {
            if (!(await this.ui.arIntro())) return;
            xr.enterAR();
        });
    }

    private findWebXR(): WebXR | null {
        let found: WebXR | null = null;
        this.context.scene.traverse(o => { if (!found) found = (o as any).getComponent?.(WebXR) ?? null; });
        return found;
    }

    update() {
        const inAR = this.context.isInAR;
        if (inAR !== this.wasInAR) {
            this.wasInAR = inAR;
            this.ui.setARButton(!inAR && !!this.findWebXR());
            if (inAR) {
                // AR 시작: 바닥 안내를 5초만 보여 주고, 그동안 대사는 멈춤 → 5초 뒤 마스코트가 말하기 시작
                this.arGuideUntil = performance.now() + HanshinGame.ArGuideSeconds * 1000;
                this.ui.holdDialogue(HanshinGame.ArGuideSeconds * 1000);
            }
        }
        // 배치 안내: AR 진입 후 5초 동안만 (배치를 먼저 끝내면 바로 사라짐)
        if (inAR && !WebARSessionRoot.hasPlaced && performance.now() < this.arGuideUntil)
            this.ui.guide(`<span class="ico">📱</span>바닥을 천천히 비춰 주세요<br>링이 보이면 화면을 <b>톡</b>!<br><small>잠시 후 마스코트가 말을 시작해요</small>`);
        else this.ui.guide(null);
        this.updateArrow(inAR && !WebARSessionRoot.hasPlaced);
    }

    /** 대상이 화면 밖에 있으면 화면 가장자리에 방향 화살표 */
    private updateArrow(hide: boolean) {
        const cam = this.context.mainCamera;
        const f = this.focus;
        if (hide || !cam || !f || this.loading) { this.ui.arrow(null); return; }
        const p = f.getWorldPosition(this.tmp);
        p.y += 0.15;
        p.project(cam);
        // 카메라 뒤쪽이면 좌표가 뒤집힘
        let x = p.x, y = p.y;
        const behind = p.z > 1;
        if (behind) { x = -x; y = -y; }
        const margin = 0.82;
        if (!behind && Math.abs(x) < margin && Math.abs(y) < margin) { this.ui.arrow(null); return; }
        const k = margin / Math.max(Math.abs(x), Math.abs(y), 1e-4);
        if (behind && Math.max(Math.abs(x), Math.abs(y)) < 1e-3) { x = 1; y = 0; }
        const ex = Math.max(-margin, Math.min(margin, x * (behind ? k : Math.min(1, k))));
        const ey = Math.max(-margin, Math.min(margin, y * (behind ? k : Math.min(1, k))));
        const w = this.context.domWidth, h = this.context.domHeight;
        const sx = (ex + 1) / 2 * w, sy = (1 - ey) / 2 * h;
        this.ui.arrow(sx, Math.max(110, Math.min(h * 0.62, sy)), Math.atan2(-y, x));
    }

    private onResize = () => this.fitCamera();

    /** 세로 화면(휴대폰)에서도 무대 전체가 보이도록 카메라 거리를 화면 비율에 맞춤 (AR 중엔 무시) */
    private fitCamera() {
        if (this.context.isInXR) return;
        const cam = this.context.mainCamera;
        const orbit = cam?.getComponent(OrbitControls);
        if (!cam || !orbit?.controls) return;
        const aspect = this.context.domWidth / Math.max(1, this.context.domHeight);
        const dist = 2.7 * Math.min(1.6, Math.max(1, 0.8 / aspect));
        const target = orbit.controls.target;
        const dir = new Vector3().subVectors(cam.worldPosition, target).normalize();
        orbit.maxZoom = Math.max(orbit.maxZoom, dist + 2);
        orbit.controls.maxDistance = orbit.maxZoom;
        orbit.setCameraTargetPosition(dir.multiplyScalar(dist).add(target), true);
    }

    /** 가짜 QR 씬 번호 (SceneSwitcher.scenes 마지막) */
    static readonly FakeSceneIndex = 5;

    /** 지금 열린 QR (FloorRoute가 읽음) */
    // @nonSerialized
    currentQr = "1";

    /** 이번 탭에서 '이어하기/새 탐험'을 이미 물어봤는지 */
    private runChecked = false;

    /**
     * 예전 기록이 남아 있을 때 묻기 (진행 기록은 이 휴대폰 브라우저에 기간 제한 없이 남음)
     * - 1단계 QR: 기록이 있으면 '이어서 하기 / 새로 시작'
     * - 어느 QR이든: 완주한 지 6시간이 지났으면 새 탐험을 먼저 권함
     */
    private async checkRun(isFirstStage: boolean): Promise<boolean> {
        if (this.runChecked) return false;
        this.runChecked = true;
        try { if (sessionStorage.getItem("hx_run_checked") === "1") return false; sessionStorage.setItem("hx_run_checked", "1"); } catch { /* 무시 */ }
        if (!GameState.hasProgress) return false;
        if (!isFirstStage && !GameState.staleRun) return false;
        const d = GameState.data;
        const cards = GameState.floors.filter(f => f.clue && GameState.hasClue(f.clue.id)).length;
        const done = GameState.completed;
        const pick = await this.ui.infoCard(c => {
            c.innerHTML = `<div class="tag">지난 탐험 기록이 있어요</div><div class="nm" style="margin-top:8px">${done ? "이 휴대폰으로 이미 완주한 기록이에요" : "이어서 할까요, 새로 시작할까요?"}</div>
                <div class="tx">단서 카드 ${cards}장 · 함정 배지 ${d.badges.length}개 · 포토카드 ${d.profCards.length}장${done ? " · 완주 ✅" : ""}\n\n다른 사람이 쓰던 휴대폰이거나 다시 도전하고 싶다면 <b>새로 시작</b>을 눌러 주세요.</div>`;
        }, done ? [{ label: "새로 시작", primary: true }, { label: "기록 이어 보기" }] : [{ label: "이어서 하기", primary: true }, { label: "새로 시작" }]);
        const fresh = done ? pick === 0 : pick === 1;
        if (fresh) { GameState.reset(); this.ui.refreshHeader(); }
        return fresh;
    }

    async goTo(qr: string, force = false) {
        const { floor, fake } = GameState.resolveQr(qr);
        if (!force && (floor || fake)) {
            const fresh = await this.checkRun(!!floor && floor.id === GameState.floors[0].id);
            // 새로 시작했는데 1단계가 아닌 QR이면 → 1단계부터 안내
            if (fresh && floor && floor.id !== GameState.floors[0].id) this.ui.toast("새 탐험을 시작했어요! 이 단계부터 이어서 해도 돼요", 2400);
        }
        if ((!floor && !fake) || !this.switcher || this.loading) {
            if (!floor && !fake) {
                // 주소를 직접 바꿔 들어오면 여기로 옴 → 숨은 QR을 찾도록 안내만 보여 줌
                this.ui.setFloor("18관 탐험", "QR을 찾아 주세요");
                this.ui.infoCard(c => {
                    c.innerHTML = `<div class="tag">QR을 확인해 주세요</div><div class="nm" style="margin-top:8px">이 주소로는 열 수 없어요</div><div class="tx">장준하통일관 곳곳에 숨은 QR을 휴대폰 <b>기본 카메라</b>로 찍어 주세요. 첫 QR은 18관 1층 입구에 있어요!</div>`;
                }, [{ label: "탐험 기록 보기", primary: true }]).then(() => this.ui.showMap());
            }
            return;
        }
        this.loading = true;
        this.focus = null;
        this.currentQr = floor ? floor.qr : (fake as any).qr;
        this.ui.clearBottom();
        this.ui.hint(null);
        this.ui.hidePause();
        const title = floor ? floor.floor : "??? QR";
        const label = floor ? floor.label : "무언가 숨어 있다…";
        this.ui.setFloor(title, "불러오는 중…");
        this.ui.loading(`${title} · ${label}<br>불러오는 중…`);
        try {
            const index = floor ? floor.sceneIndex : HanshinGame.FakeSceneIndex;
            const ok = await this.switcher.select(index);
            if (!ok) console.warn("[HanshinGame] scene load failed", qr);
            GameState.writeQrParam(this.currentQr);
        }
        finally { this.loading = false; this.ui.loading(null); this.fitCamera(); }
    }

    /** AR 중이면 세션 종료 (메인 힌트 후 '일시정지' 화면용) */
    exitXR() {
        try { NeedleXRSession.active?.end(); } catch (e) { console.warn(e); }
    }
}
