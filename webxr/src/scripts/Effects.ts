import { Behaviour, registerType, serializable } from "@needle-tools/engine";
import {
    AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshBasicMaterial,
    Object3D, Points, PointsMaterial, Quaternion, RingGeometry, DoubleSide, Vector3
} from "three";

/**
 * 가벼운 절차적 이펙트 모음 (모바일 웹 대응, 외부 에셋 없음).
 * - burst: 빛 파티클이 터지며 위로 흩어짐 (유품 터치/단서 획득)
 * - ring: 바닥에서 퍼지는 빛 고리 (마스코트 등장)
 * - confetti: 엔딩 축하 꽃가루
 */
let _dotTex: CanvasTexture | null = null;
function dotTexture() {
    if (_dotTex) return _dotTex;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.35, "rgba(255,255,255,.8)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    _dotTex = new CanvasTexture(c);
    return _dotTex;
}

interface Running { obj: Object3D; t: number; dur: number; step: (k: number, dt: number) => void; }

@registerType
export class Effects extends Behaviour {

    static instance: Effects | null = null;

    /** 전체 이펙트 크기 배율 (AR에서 너무 크면 줄이기) */
    @serializable()
    scale: number = 1;

    private running: Running[] = [];

    awake() { Effects.instance = this; }
    onDestroy() { if (Effects.instance === this) Effects.instance = null; }

    static burst(parent: Object3D, color: string | number = "#ffd34d", count = 70, radius = 0.6) {
        this.instance?._burst(parent, color, count, radius);
    }
    static ring(parent: Object3D, color: string | number = "#8fb0ff") { this.instance?._ring(parent, color); }
    static confetti(parent: Object3D, seconds = 4) { this.instance?._confetti(parent, seconds); }

    private _burst(parent: Object3D, color: string | number, count: number, radius: number) {
        const s = this.scale;
        const pos = new Float32Array(count * 3);
        const vel: Vector3[] = [];
        for (let i = 0; i < count; i++) {
            const v = new Vector3(Math.random() - .5, Math.random() * .9 + .2, Math.random() - .5).normalize()
                .multiplyScalar((0.4 + Math.random() * 0.8) * radius * s);
            vel.push(v);
        }
        const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3));
        const mat = new PointsMaterial({ map: dotTexture(), color: new Color(color as any), size: 0.07 * s, transparent: true, depthWrite: false, blending: AdditiveBlending });
        const pts = new Points(geo, mat);
        pts.position.set(0, 0.5 * s, 0);
        parent.add(pts);
        this.running.push({
            obj: pts, t: 0, dur: 1.4,
            step: (k, dt) => {
                for (let i = 0; i < count; i++) {
                    vel[i].y -= 0.35 * dt * s;
                    pos[i * 3] += vel[i].x * dt * 1.6; pos[i * 3 + 1] += vel[i].y * dt * 1.6; pos[i * 3 + 2] += vel[i].z * dt * 1.6;
                }
                geo.attributes.position.needsUpdate = true;
                mat.opacity = 1 - k * k;
            }
        });
    }

    private _ring(parent: Object3D, color: string | number) {
        const s = this.scale;
        const mat = new MeshBasicMaterial({ color: new Color(color as any), transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending });
        const ring = new Mesh(new RingGeometry(0.42, 0.5, 48), mat);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
        parent.add(ring);
        this.running.push({
            obj: ring, t: 0, dur: 1.2,
            step: (k) => { const r = (0.2 + k * 1.6) * s; ring.scale.set(r, r, r); mat.opacity = 1 - k; }
        });
    }

    private _confetti(parent: Object3D, seconds: number) {
        const s = this.scale;
        const count = 160;
        const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
        const vel: Vector3[] = [];
        const palette = ["#ffd34d", "#2e57c9", "#8f8fd6", "#ff7aa2", "#ffffff", "#5b4fc4"].map(c => new Color(c));
        for (let i = 0; i < count; i++) {
            pos[i * 3] = (Math.random() - .5) * 2.4 * s; pos[i * 3 + 1] = (1.6 + Math.random() * 1.2) * s; pos[i * 3 + 2] = (Math.random() - .5) * 1.6 * s;
            vel.push(new Vector3((Math.random() - .5) * .2, -(0.25 + Math.random() * .35), (Math.random() - .5) * .2).multiplyScalar(s));
            const c = palette[i % palette.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        }
        const geo = new BufferGeometry();
        geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("color", new BufferAttribute(col, 3));
        const mat = new PointsMaterial({ map: dotTexture(), vertexColors: true, size: 0.06 * s, transparent: true, depthWrite: false });
        const pts = new Points(geo, mat);
        parent.add(pts);
        let time = 0;
        this.running.push({
            obj: pts, t: 0, dur: seconds,
            step: (k, dt) => {
                time += dt;
                for (let i = 0; i < count; i++) {
                    pos[i * 3] += (vel[i].x + Math.sin(time * 3 + i) * .08) * dt;
                    pos[i * 3 + 1] += vel[i].y * dt;
                    pos[i * 3 + 2] += vel[i].z * dt;
                    if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 2.4 * s;
                }
                geo.attributes.position.needsUpdate = true;
                mat.opacity = k > .8 ? (1 - k) * 5 : 1;
            }
        });
    }

    update() {
        const dt = Math.min(this.context.time.deltaTime, 0.05);
        for (let i = this.running.length - 1; i >= 0; i--) {
            const r = this.running[i];
            r.t += dt;
            const k = Math.min(1, r.t / r.dur);
            r.step(k, dt);
            if (k >= 1) {
                r.obj.removeFromParent();
                const any = r.obj as any;
                any.geometry?.dispose?.(); any.material?.dispose?.();
                this.running.splice(i, 1);
            }
        }
    }
}

/** 유품 등에 붙여서 '눌러 보세요' 느낌으로 은은하게 위아래로 뜨고 회전.
 *  faceCamera 이면 계속 돌지 않고 사용자 쪽(앞면)을 보면서 좌우로 살짝 흔들림 (책 뒷면이 보이는 문제 방지) */
@registerType
export class FloatSpin extends Behaviour {
    @serializable() spinSpeed: number = 20;      // deg/sec
    @serializable() bobHeight: number = 0.03;
    @serializable() bobSpeed: number = 1.5;
    @serializable() faceCamera: boolean = false;
    @serializable() swayDegrees: number = 18;
    private baseY = 0; private t = Math.random() * 10;
    private baseQ = new Quaternion(); private yaw = 0; private tmp = new Vector3(); private q = new Quaternion();
    start() { this.baseY = this.gameObject.position.y; this.baseQ.copy(this.gameObject.quaternion); }
    update() {
        const dt = this.context.time.deltaTime; this.t += dt;
        const go = this.gameObject;
        if (go.userData.hxInspecting) return;   // 화면 가운데로 가져와 보는 중에는 둥둥 효과 멈춤
        if (this.faceCamera && this.context.mainCamera && go.parent) {
            const cam = go.parent.worldToLocal(this.context.mainCamera.getWorldPosition(this.tmp));
            const target = Math.atan2(cam.x - go.position.x, cam.z - go.position.z);
            let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
            this.yaw += d * Math.min(1, dt * 2.5);
            const sway = Math.sin(this.t * 0.8) * this.swayDegrees * Math.PI / 180;
            go.quaternion.copy(this.q.setFromAxisAngle(UP, this.yaw + sway)).multiply(this.baseQ);
        }
        else go.rotateY(this.spinSpeed * Math.PI / 180 * dt);
        go.position.y = this.baseY + Math.sin(this.t * this.bobSpeed) * this.bobHeight;
    }
}
const UP = new Vector3(0, 1, 0);
