import { Behaviour, PointerEventData, registerType, serializable } from "@needle-tools/engine";
import { AdditiveBlending, Box3, CanvasTexture, Color, Sprite, SpriteMaterial, Vector3 } from "three";
import { Effects } from "./Effects.js";

/**
 * 터치 가능한 유품/기억 조각. relicId는 scenario.json 의 floors[].relics[].id 와 일치해야 함.
 * FloorRoute가 enabled 상태(interactable)를 제어함.
 * - 아직 안 누른 유품: 뒤에서 빛나는 후광 + 맥박 + 이름표
 */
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

    onPointerClick(_args: PointerEventData) {
        if (!this.interactable) return;
        Effects.burst(this.gameObject, this.glowColor, 60, 0.5);
        this.onTapped?.(this);
    }

    onPointerEnter() { if (this.interactable) this.context.domElement.style.cursor = "pointer"; }
    onPointerExit() { this.context.domElement.style.cursor = "auto"; }

    update() {
        // 아직 안 누른 유품은 후광이 빛나고 맥박처럼 커졌다 작아짐 → "눌러 보세요" 신호
        this.t += this.context.time.deltaTime;
        const waiting = this.interactable && !this.found;
        const pulse = waiting ? 1 + Math.sin(this.t * 4) * 0.05 : 1;
        this.gameObject.scale.copy(this.baseScale).multiplyScalar(pulse);
        if (this.halo) {
            this.halo.visible = waiting;
            this.halo.material.opacity = 0.55 + Math.sin(this.t * 4) * 0.3;
        }
        if (this.label) this.label.visible = this.interactable || this.found;
    }
}
