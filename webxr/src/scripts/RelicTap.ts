import { Behaviour, PointerEventData, registerType, serializable } from "@needle-tools/engine";
import { AdditiveBlending, Box3, CanvasTexture, Color, MathUtils, PerspectiveCamera, Quaternion, Sphere, Sprite, SpriteMaterial, Vector3 } from "three";
import { Effects } from "./Effects.js";

/**
 * 터치 가능한 유품/기억 조각. relicId는 scenario.json 의 floors[].relics[].id 와 일치해야 함.
 * FloorRoute가 enabled 상태(interactable)를 제어함.
 * - 아직 안 누른 유품: 뒤에서 빛나는 후광 + 맥박 + 이름표
 * - inspect(): 눌렀을 때 화면 가운데로 날아와 커지고 천천히 돌아감 (드래그로 직접 돌려 보기). close()로 제자리 복귀
 *   AR에서도 동작하도록 엔진 update 루프에서 움직임 (window rAF는 AR 세션 중 멈출 수 있음)
 */
type InspectPhase = "none" | "in" | "hold" | "out";
@registerType
export class RelicTap extends Behaviour {

    @serializable() relicId: string = "";
    @serializable() glowColor: string = "#ffd34d";

    // @nonSerialized
    interactable = false;
    // @nonSerialized
    found = false;
    // @nonSerialized
    onTapped: ((r: RelicTap) => void) | null = null;

    private t = Math.random() * 3;
    private baseScale = new Vector3(1, 1, 1);
    private halo: Sprite | null = null;
    private label: Sprite | null = null;
    private top = 0.3;

    // ---- 자세히 보기(inspect) 상태 ----
    // @nonSerialized
    inspecting = false;
    private phase: InspectPhase = "none";
    private phaseT = 0;
    private savedPos = new Vector3(); private savedQuat = new Quaternion(); private savedScale = new Vector3();
    private fromPos = new Vector3(); private fromQuat = new Quaternion(); private fromScale = new Vector3();
    private baseQuatW = new Quaternion();
    private targetScaleW = 1;
    private startScaleW = new Vector3();
    private distance = 0.8;
    private centerLocal = new Vector3();      // 모델 중심(경계 구)의 로컬 좌표 — 기준점이 아래에 있어도 중심이 화면 가운데로
    private spin = 0; private yawDrag = 0; private pitchDrag = 0;
    private dragging = false; private lastX = 0; private lastY = 0;
    private phaseDone: (() => void) | null = null;
    /** 지금 화면 가운데에 띄워 둔 유품 수 (다른 유품 이름표를 잠시 숨김) */
    static inspectingCount = 0;
    private static readonly InTime = 0.7;
    private static readonly OutTime = 0.5;

    start() {
        this.baseScale.copy(this.gameObject.scale);
        // 모델 높이(로컬) → 이름표 위치
        const box = new Box3().setFromObject(this.gameObject);
        const ws = this.gameObject.getWorldScale(new Vector3());
        const h = box.isEmpty() ? 0.3 : (box.max.y - this.gameObject.getWorldPosition(new Vector3()).y);
        this.top = h / Math.max(1e-4, ws.y);
        this.createHalo(box, ws);
    }

    onDestroy() {
        this.attachDrag(false);
        for (const s of [this.halo, this.label]) { s?.removeFromParent(); s?.material.map?.dispose(); s?.material.dispose(); }
    }

    private createHalo(box: Box3, ws: Vector3) {
        const c = document.createElement("canvas"); c.width = c.height = 128;
        const g = c.getContext("2d")!;
        const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grd.addColorStop(0, "rgba(255,255,255,.95)"); grd.addColorStop(.4, "rgba(255,255,255,.45)"); grd.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
        const mat = new SpriteMaterial({ map: new CanvasTexture(c), color: new Color(this.glowColor), transparent: true, depthWrite: false, blending: AdditiveBlending });
        const s = new Sprite(mat);
        const size = box.isEmpty() ? 0.4 : Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 1.7;
        s.scale.set(size / ws.x, size / ws.y, 1);
        s.position.y = this.top * 0.5;
        s.renderOrder = -1;
        s.raycast = () => { }; // 터치 판정에서 제외
        this.gameObject.add(s);
        this.halo = s;
    }

    /** 유품 위에 뜨는 이름표 (항상 카메라를 봄) */
    setLabel(text: string) {
        if (this.label) { this.label.removeFromParent(); this.label.material.map?.dispose(); this.label.material.dispose(); }
        const c = document.createElement("canvas");
        const g = c.getContext("2d")!;
        const font = "800 44px Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        g.font = font;
        const w = Math.ceil(g.measureText(text).width) + 56;
        c.width = w; c.height = 84;
        g.font = font;
        g.fillStyle = "rgba(27,42,107,.88)";
        const r = 40; g.beginPath(); g.roundRect(2, 2, w - 4, 80, r); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, 44);
        const mat = new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthTest: false });
        const s = new Sprite(mat);
        const ws = this.gameObject.getWorldScale(new Vector3());
        const hWorld = 0.11;
        s.scale.set(hWorld * (w / 84) / ws.x, hWorld / ws.y, 1);
        s.position.y = this.top + 0.06 / ws.y;
        s.renderOrder = 10;
        s.raycast = () => { };
        this.gameObject.add(s);
        this.label = s;
    }


    /** 화면 가운데로 가져와 크게 보여 줌. 날아오는 연출이 끝나면 resolve */
    inspect(): Promise<void> {
        const cam = this.context.mainCamera as PerspectiveCamera | null;
        if (!cam || this.phase !== "none") return Promise.resolve();
        const o = this.gameObject;
        this.savedPos.copy(o.position); this.savedQuat.copy(o.quaternion); this.savedScale.copy(this.baseScale);
        o.scale.copy(this.baseScale);
        o.updateMatrixWorld(true);
        o.getWorldPosition(this.fromPos); o.getWorldQuaternion(this.fromQuat); o.getWorldScale(this.fromScale);
        this.startScaleW.copy(this.fromScale);
        this.baseQuatW.copy(this.fromQuat);
        // 크기: 화면 세로의 약 42%를 차지하도록 (모델 경계 구 기준)
        const camPos = cam.getWorldPosition(new Vector3());
        const camDist = camPos.distanceTo(this.fromPos);
        this.distance = MathUtils.clamp(camDist * 0.45, 0.32, 1.1);
        // 후광·이름표는 크기 계산에서 빼야 함 (빼지 않으면 모델이 오히려 작아짐)
        const extras = [this.halo, this.label].filter(Boolean) as Sprite[];
        extras.forEach(x => x.removeFromParent());
        const sphere = new Box3().setFromObject(o).getBoundingSphere(new Sphere());
        extras.forEach(x => o.add(x));
        this.centerLocal.copy(o.worldToLocal(sphere.center.clone()));
        const fov = MathUtils.degToRad(cam.fov || 60);
        const viewH = 2 * this.distance * Math.tan(fov / 2);
        const want = viewH * 0.55;
        this.targetScaleW = sphere.radius > 1e-4 ? want / (sphere.radius * 2) : 1;
        this.spin = 0; this.yawDrag = 0; this.pitchDrag = 0;
        this.inspecting = true;
        o.userData.hxInspecting = true;
        RelicTap.inspectingCount++;
        this.phase = "in"; this.phaseT = 0;
        this.attachDrag(true);
        return new Promise(res => this.phaseDone = res);
    }

    /** 제자리로 돌려보냄. 돌아가는 연출이 끝나면 resolve */
    close(): Promise<void> {
        if (this.phase === "none") return Promise.resolve();
        const o = this.gameObject;
        o.getWorldPosition(this.fromPos); o.getWorldQuaternion(this.fromQuat); o.getWorldScale(this.fromScale);
        this.phase = "out"; this.phaseT = 0;
        this.attachDrag(false);
        return new Promise(res => this.phaseDone = res);
    }

    /** 카메라 앞 목표 자세 (화면 가운데보다 조금 위: 아래쪽은 대화창 자리) */
    private targetPose(outPos: Vector3, outQuat: Quaternion) {
        const cam = this.context.mainCamera!;
        const cp = cam.getWorldPosition(new Vector3());
        const cq = cam.getWorldQuaternion(new Quaternion());
        const fwd = new Vector3(0, 0, -1).applyQuaternion(cq);
        const up = new Vector3(0, 1, 0).applyQuaternion(cq);
        const fov = MathUtils.degToRad((cam as PerspectiveCamera).fov || 60);
        const viewH = 2 * this.distance * Math.tan(fov / 2);
        outPos.copy(cp).addScaledVector(fwd, this.distance).addScaledVector(up, viewH * 0.14);
        const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.spin + this.yawDrag);
        const pitchAxis = new Vector3(1, 0, 0).applyQuaternion(cq);
        const pitch = new Quaternion().setFromAxisAngle(pitchAxis, this.pitchDrag);
        outQuat.copy(pitch).multiply(yaw).multiply(this.baseQuatW);
    }

    /** 월드 기준 자세를 부모 기준(local)으로 바꿔 적용 */
    private applyWorld(pos: Vector3, quat: Quaternion, scaleW: Vector3) {
        const o = this.gameObject, p = o.parent;
        if (!p) { o.position.copy(pos); o.quaternion.copy(quat); o.scale.copy(scaleW); return; }
        p.updateMatrixWorld(true);
        o.position.copy(p.worldToLocal(pos.clone()));
        const pq = p.getWorldQuaternion(new Quaternion()).invert();
        o.quaternion.copy(pq.multiply(quat));
        const ps = p.getWorldScale(new Vector3());
        o.scale.set(scaleW.x / ps.x, scaleW.y / ps.y, scaleW.z / ps.z);
    }

    /** 모델 중심이 목표 지점에 오도록 기준점 위치를 보정 */
    private pivotFor(center: Vector3, quat: Quaternion, scaleW: Vector3) {
        return center.clone().sub(this.centerLocal.clone().multiply(scaleW).applyQuaternion(quat));
    }

    private stepInspect(dt: number) {
        const ease = (k: number) => 1 - Math.pow(1 - k, 3);
        const tp = new Vector3(), tq = new Quaternion();
        if (this.phase === "in") {
            this.phaseT += dt / RelicTap.InTime;
            const k = ease(Math.min(1, this.phaseT));
            this.spin += dt * 0.6;
            this.targetPose(tp, tq);
            const full = this.startScaleW.clone().multiplyScalar(this.targetScaleW);
            const pivot = this.pivotFor(tp, tq, full);
            const sw = this.startScaleW.clone().multiplyScalar(MathUtils.lerp(1, this.targetScaleW, k));
            this.applyWorld(this.fromPos.clone().lerp(pivot, k), this.fromQuat.clone().slerp(tq, k), sw);
            if (this.phaseT >= 1) { this.phase = "hold"; const d = this.phaseDone; this.phaseDone = null; d?.(); }
        }
        else if (this.phase === "hold") {
            if (!this.dragging) this.spin += dt * (Math.PI * 2 / 9); // 9초에 한 바퀴
            this.targetPose(tp, tq);
            const full = this.startScaleW.clone().multiplyScalar(this.targetScaleW);
            this.applyWorld(this.pivotFor(tp, tq, full), tq, full);
        }
        else if (this.phase === "out") {
            this.phaseT += dt / RelicTap.OutTime;
            const k = ease(Math.min(1, this.phaseT));
            const o = this.gameObject, p = o.parent;
            const homePos = p ? p.localToWorld(this.savedPos.clone()) : this.savedPos.clone();
            const homeQuat = p ? p.getWorldQuaternion(new Quaternion()).multiply(this.savedQuat) : this.savedQuat.clone();
            const homeScale = p ? p.getWorldScale(new Vector3()).multiply(this.savedScale) : this.savedScale.clone();
            this.applyWorld(this.fromPos.clone().lerp(homePos, k), this.fromQuat.clone().slerp(homeQuat, k), this.fromScale.clone().lerp(homeScale, k));
            if (this.phaseT >= 1) {
                o.position.copy(this.savedPos); o.quaternion.copy(this.savedQuat); o.scale.copy(this.savedScale);
                this.phase = "none"; this.inspecting = false;
                o.userData.hxInspecting = false;
                RelicTap.inspectingCount = Math.max(0, RelicTap.inspectingCount - 1);
                const d = this.phaseDone; this.phaseDone = null; d?.();
            }
        }
    }

    // ---- 드래그로 돌려 보기 (대화창·버튼 위 터치는 UI가 전파를 막으므로 여기로 오지 않음) ----
    private onDown = (e: PointerEvent) => { this.dragging = true; this.lastX = e.clientX; this.lastY = e.clientY; };
    private onMove = (e: PointerEvent) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
        this.lastX = e.clientX; this.lastY = e.clientY;
        this.yawDrag += dx * 0.012;
        this.pitchDrag = MathUtils.clamp(this.pitchDrag + dy * 0.008, -0.9, 0.9);
    };
    private onUp = () => { this.dragging = false; };
    private attachDrag(on: boolean) {
        if (on) {
            window.addEventListener("pointerdown", this.onDown);
            window.addEventListener("pointermove", this.onMove);
            window.addEventListener("pointerup", this.onUp);
            window.addEventListener("pointercancel", this.onUp);
        } else {
            window.removeEventListener("pointerdown", this.onDown);
            window.removeEventListener("pointermove", this.onMove);
            window.removeEventListener("pointerup", this.onUp);
            window.removeEventListener("pointercancel", this.onUp);
            this.dragging = false;
        }
    }

    onPointerClick(_args: PointerEventData) {
        if (!this.interactable || this.inspecting) return;
        Effects.burst(this.gameObject, this.glowColor, 60, 0.5);
        this.onTapped?.(this);
    }

    onPointerEnter() { if (this.interactable) this.context.domElement.style.cursor = "pointer"; }
    onPointerExit() { this.context.domElement.style.cursor = "auto"; }

    update() {
        // 아직 안 누른 유품은 후광이 빛나고 맥박처럼 커졌다 작아짐 → "눌러 보세요" 신호
        this.t += this.context.time.deltaTime;
        if (this.phase !== "none") {
            this.stepInspect(Math.min(0.05, this.context.time.deltaTime));
            if (this.halo) this.halo.visible = false;
            if (this.label) this.label.visible = false;
            return;
        }
        const waiting = this.interactable && !this.found;
        const pulse = waiting ? 1 + Math.sin(this.t * 4) * 0.05 : 1;
        this.gameObject.scale.copy(this.baseScale).multiplyScalar(pulse);
        if (this.halo) {
            this.halo.visible = waiting;
            this.halo.material.opacity = 0.55 + Math.sin(this.t * 4) * 0.3;
        }
        if (this.label) this.label.visible = (this.interactable || this.found) && RelicTap.inspectingCount === 0;
    }
}
