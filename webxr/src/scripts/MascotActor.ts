import { Animator, Behaviour, BoxCollider, CapsuleCollider, Collider, PointerEventData, registerType, serializable, SphereCollider } from "@needle-tools/engine";
import { Object3D, Vector3 } from "three";
import { Effects } from "./Effects.js";
import { GameState } from "./GameState.js";
import { HanshinGame } from "./HanshinGame.js";

/**
 * 마스코트(쿠오/한꾸/한고미) 연출.
 * - Animator가 있으면 Idle/Talk/Wave/Walk 상태 재생 (한꾸·한고미 FBX에 포함된 클립)
 * - 클립이 없는 모델(쿠오)은 절차적 숨쉬기/점프/말하기 흔들림으로 대체
 * - 춤: Dance_Silly / Dance_Bboy / Dance_Swing (Hanshin > Bake Dances 로 각 스켈레톤에 리타겟)
 *   마스코트를 터치하면 대표 춤(danceState)을 춤
 * - 쉬지 않고 움직이기: 가만히 있을 때 몇 초마다 재미 동작(funStates: 박수/점프/두리번 등, Mixamo)을 무작위로 재생
 * - 돌아다니기(wander): 이동 춤(moveStates, Mixamo 이동 모션)을 추면서 무대 위 임의 지점으로 걸어감.
 *   말할 때는 멈춰서 사용자 쪽을 봄. 1단계(설명 담당 한고미)는 wander = false
 * - 충돌: Unity에서 붙인 콜라이더(마스코트=CapsuleCollider, 소품=BoxCollider, isTrigger)를 읽어
 *   다른 마스코트·소품 자리로는 걸어가지 않고, 가는 길이 막히면 멈춤. 겹쳐 있으면 서로 살짝 밀어냄
 * - 빅 이벤트(유품 터치·문제 출제·정답 등): react()/hold() 로 걷기를 멈추고 다른 동작으로 부드럽게 전환(크로스페이드)
 *   Event_Point = 가리키며 설명, Event_Think = 고민 중
 */
@registerType
export class MascotActor extends Behaviour {

    @serializable() mascotName: string = "";
    @serializable() color: string = "#2e57c9";
    /** 씬 시작 시 바로 보이지 않고 appear() 호출 때 등장 */
    @serializable() hiddenOnStart: boolean = true;
    /** 카메라(사용자) 쪽을 바라보게 */
    @serializable() faceCamera: boolean = true;
    /** 모델 정면 보정 (도) - 등을 보이면 180 */
    @serializable() yawOffset: number = 0;

    @serializable(Object3D) visual: Object3D | null = null;

    /** 대표 춤 상태 이름 (Animator 상태) */
    @serializable() danceState: string = "Dance_Silly";
    /** Idle 클립이 정지 자세인 모델(쿠오)은 코드로 숨쉬기/말하기 흔들림 유지 */
    @serializable() proceduralIdle: boolean = false;
    /** 터치하면 춤추기 */
    @serializable() danceOnTap: boolean = true;

    /** 가만히 있을 때 무작위로 재생할 재미 동작 상태들 (Animator 상태 이름) */
    @serializable() funStates: string[] = [];
    /** funStates 각각의 길이(초) */
    @serializable() funSeconds: number[] = [];
    /** 재미 동작 사이 대기 시간 범위(초) */
    @serializable() funMinGap: number = 2.5;
    @serializable() funMaxGap: number = 6;

    /** 무대 위를 돌아다님 */
    @serializable() wander: boolean = false;
    /** 처음 위치에서 돌아다닐 반경 (부모 기준 로컬 단위) */
    @serializable() wanderRadius: number = 0.35;
    /** 이동 속도 (로컬 단위/초) */
    @serializable() moveSpeed: number = 0.22;
    /** 이동하면서 재생할 Animator 상태들 (Move_*) */
    @serializable() moveStates: string[] = [];

    private animator: Animator | null = null;
    private baseScale = 1;
    private t = Math.random() * 5;
    private talking = false;
    private hop = 0;          // 0..1 점프 진행
    private appearT = -1;     // 등장 애니 진행(초)
    private danceUntil = 0;   // 춤 끝나는 시각(초)
    private busyUntil = 0;    // 재미 동작/손 흔들기 끝나는 시각(초)
    private nextFunAt = 3 + Math.random() * 3;
    private lastFun = -1;
    private idleAt = 0;       // 이 시각이 되면 Idle로 복귀 (반복 클립용)
    private home = new Vector3();
    private moveTarget: Vector3 | null = null;
    private yaw = 0;
    private holding = false;  // hold(true) 동안 돌아다니기·재미 동작 정지
    private tmpW = new Vector3();

    /** 바닥 기준 충돌 원 (월드 x,z + 반지름). 씬의 콜라이더에서 1초마다 갱신 */
    private static obstacles: { x: number; z: number; r: number; owner: MascotActor | null; col: Collider }[] = [];
    private static obstaclesAt = -1;

    /** 이 마스코트의 바닥 충돌 반지름(월드) */
    get footRadius(): number {
        const cap = this.gameObject.getComponent(CapsuleCollider);
        const s = this.gameObject.getWorldScale(this.tmpW);
        return cap ? cap.radius * Math.max(s.x, s.z) : 0.12;
    }

    private collectObstacles() {
        const now = this.now;
        if (MascotActor.obstaclesAt >= 0 && now - MascotActor.obstaclesAt < 1) return MascotActor.obstacles;
        const list: typeof MascotActor.obstacles = [];
        const v = new Vector3(), ws = new Vector3();
        this.context.scene.traverse(o => {
            for (const c of ((o as any).userData?.components ?? []) as any[]) {
                if (!(c instanceof Collider) || !o.visible) continue;
                o.getWorldScale(ws);
                let r = 0;
                if (c instanceof BoxCollider) { v.copy(c.center ?? v.set(0, 0, 0)); r = 0.5 * Math.max(c.size.x * ws.x, c.size.z * ws.z); }
                else if (c instanceof SphereCollider) { v.copy(c.center ?? v.set(0, 0, 0)); r = c.radius * Math.max(ws.x, ws.z); }
                else if (c instanceof CapsuleCollider) { v.copy(c.center ?? v.set(0, 0, 0)); r = c.radius * Math.max(ws.x, ws.z); }
                else continue;
                const w = o.localToWorld(v.clone());
                const owner = o.userData?.components?.find((x: any) => x instanceof MascotActor) ?? null;
                list.push({ x: w.x, z: w.z, r, owner, col: c });
            }
        });
        MascotActor.obstacles = list; MascotActor.obstaclesAt = now;
        return list;
    }

    /** 월드 좌표 (x,z) 가 다른 마스코트·소품과 겹치면 true */
    private blockedAt(x: number, z: number, margin = 0.03): boolean {
        const me = this.footRadius;
        for (const ob of this.collectObstacles()) {
            if (ob.owner === this) continue;
            let ox = ob.x, oz = ob.z;
            if (ob.owner) {                       // 움직이는 마스코트는 현재 위치 기준
                if (!ob.owner.isVisible) continue;
                const p = ob.owner.gameObject.getWorldPosition(this.tmpW); ox = p.x; oz = p.z;
            }
            if (Math.hypot(x - ox, z - oz) < me + ob.r + margin) return true;
        }
        return false;
    }

    private localToWorldXZ(p: Vector3) {
        const parent = this.gameObject.parent;
        return parent ? parent.localToWorld(p.clone()) : p.clone();
    }

    /** 겹쳐 서 있으면 서로 살짝 밀어냄 (등장 직후·춤 이후) */
    private separate(dt: number) {
        if (!this.wander || this.isMoving || !this.isVisible) return;
        const me = this.gameObject.getWorldPosition(new Vector3());
        const push = new Vector3();
        for (const ob of this.collectObstacles()) {
            if (ob.owner === this || (ob.owner && !ob.owner.isVisible)) continue;
            const p = ob.owner ? ob.owner.gameObject.getWorldPosition(this.tmpW) : this.tmpW.set(ob.x, 0, ob.z);
            const dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz), need = this.footRadius + ob.r;
            if (d > 1e-4 && d < need) push.x += dx / d * (need - d), push.z += dz / d * (need - d);
        }
        if (push.lengthSq() < 1e-8) return;
        const target = me.add(push.multiplyScalar(Math.min(1, dt * 3)));
        const parent = this.gameObject.parent;
        const local = parent ? parent.worldToLocal(target) : target;
        this.gameObject.position.x = local.x; this.gameObject.position.z = local.z;
    }

    awake() {
        if (!this.visual) this.visual = this.gameObject.children[0] ?? this.gameObject;
        this.animator = this.gameObject.getComponentInChildren(Animator);
        this.baseScale = this.visual.scale.x;
        if (this.hiddenOnStart) this.visual.scale.setScalar(0.0001);
    }

    start() {
        this.play("Idle");
        this.home.copy(this.gameObject.position);
        this.yaw = this.gameObject.rotation.y;
    }

    get isMoving() { return this.moveTarget !== null; }

    /**
     * 빅 이벤트 반응: 걷던 중이면 멈추고 state 로 부드럽게 전환, seconds 뒤 Idle.
     * (상태가 없는 모델이면 무시)
     */
    react(state: string, seconds = 2.5, fade = 0.4) {
        this.moveTarget = null;
        this.play(state, fade);
        this.busyUntil = this.now + seconds;
        this.idleAt = this.busyUntil;
        this.nextFunAt = Math.max(this.nextFunAt, this.busyUntil + 1.5);
    }

    /** 문제 풀이처럼 사용자가 집중해야 할 때: 제자리에 멈춰 state(기본: 고민) 유지. false 로 해제 */
    hold(on: boolean, state = "Event_Think") {
        this.holding = on;
        this.moveTarget = null;
        this.idleAt = 0;
        if (on) { if (!this.talking && !this.isDancing) this.play(state, 0.45); }
        else { this.nextFunAt = this.now + 2; if (!this.talking && !this.isDancing) this.play("Idle", 0.4); }
    }

    /** 이동 멈춤 (말하기·춤 시작 시) */
    private stopMoving() {
        if (!this.moveTarget) return;
        this.moveTarget = null;
        if (!this.isDancing && !this.talking) this.play("Idle");
    }

    /** 다음 행동: 돌아다니기 또는 재미 동작 */
    private startMove(now: number) {
        // 후보 몇 개 중 지금 위치에서 가장 먼 곳 → 한 번에 2~3초는 걸어서 걷기 동작이 보이게
        const p = this.gameObject.position;
        let best: Vector3 | null = null, bestD = -1;
        for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2, d = this.wanderRadius * (0.5 + Math.random() * 0.5);
            const c = new Vector3(this.home.x + Math.cos(a) * d, this.home.y, this.home.z + Math.sin(a) * d);
            const w = this.localToWorldXZ(c);
            if (this.blockedAt(w.x, w.z, 0.05)) continue;   // 다른 마스코트·소품 자리는 제외
            const dd = Math.hypot(c.x - p.x, c.z - p.z);
            if (dd > bestD) { bestD = dd; best = c; }
        }
        if (!best || bestD < 0.06) { this.nextFunAt = now + 1.5; return; } // 갈 곳이 없으면 이번엔 쉼
        this.moveTarget = best;
        const st = this.moveStates[Math.floor(Math.random() * this.moveStates.length)];
        this.play(st, 0.4);
        this.busyUntil = now + 8; // 도착하면 해제
    }

    /** 빛 고리 + 팝 등장 */
    appear() {
        this.appearT = 0;
        Effects.ring(this.gameObject, this.color);
        this.play("Wave");
        this.busyUntil = this.now + 2.2;
        setTimeout(() => !this.talking && !this.isDancing && this.play("Idle"), 2200);
    }

    private get now() { return this.context.time.time; }

    get isVisible() { return this.appearT >= 0 || !this.hiddenOnStart; }

    talk(on: boolean) {
        this.talking = on;
        this.idleAt = 0;
        if (on) { this.moveTarget = null; }
        if (this.isDancing) return; // 춤 도중엔 끊지 않음
        this.play(on ? "Talk" : "Idle");
    }

    celebrate() {
        this.hop = 0.0001;
        this.play("Wave");
        this.busyUntil = this.now + 2;
        this.idleAt = this.busyUntil;
    }

    get isDancing() { return this.context.time.time < this.danceUntil; }

    /** 춤 (state 생략 시 대표 춤). 애니메이터가 끝나면 Idle로 자동 복귀 */
    dance(state?: string, seconds = 4) {
        if (!this.animator) { this.celebrate(); return; }
        this.talking = false;
        this.moveTarget = null;
        this.danceUntil = this.context.time.time + seconds;
        Effects.burst(this.gameObject, this.color, 40, 0.5);
        this.play(state || this.danceState);
    }

    private taps: number[] = [];

    onPointerClick(_args: PointerEventData) {
        // 숨은 이스터에그: 2초 안에 5번 연속으로 누르면 비밀 춤 + 비밀 배지
        const now = this.context.time.time;
        this.taps = this.taps.filter(t => now - t < 2).concat(now);
        if (this.taps.length >= 5 && this.isVisible) {
            this.taps = [];
            this.secretDance();
            return;
        }
        if (!this.danceOnTap || !this.isVisible || this.talking || this.isDancing) return;
        this.dance();
    }

    private secretDance() {
        const name = this.mascotName || "마스코트";
        this.talking = false;
        this.dance(this.funStates.includes("Fun_Flair") ? "Fun_Flair" : this.danceState, 4);
        Effects.confetti(this.gameObject, 2);
        Effects.ring(this.gameObject, "#c79bff");
        const ui = HanshinGame.instance?.ui;
        if (!ui) return;
        const isNew = GameState.addSecret(name);
        ui.sfx("secret");
        ui.toast(isNew ? `✨ 비밀 발견! ${name}의 숨은 춤\n비밀 배지를 얻었어요 (카드북에서 확인)` : `✨ ${name}의 숨은 춤!`, 2600);
    }

    /** 상태 전환 (fade = 크로스페이드 초: 걷기→다른 동작도 끊기지 않게) */
    play(state: string, fade = 0.3) {
        if (!this.animator) return;
        try { this.animator.play(state, 0, 0, fade); } catch { /* 상태 없음 */ }
    }

    /** 가만히 있으면 몇 초마다 재미 동작 */
    /** 이동 중이면 목표 지점으로 걸어가며 그쪽을 바라봄 */
    private updateMove(dt: number) {
        if (!this.moveTarget) return false;
        const go = this.gameObject;
        const dx = this.moveTarget.x - go.position.x, dz = this.moveTarget.z - go.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.02 || this.now > this.busyUntil) {
            this.moveTarget = null;
            this.busyUntil = this.now;
            this.nextFunAt = this.now + this.funMinGap * 0.6 + Math.random() * 2;
            this.play("Idle", 0.4);
            return false;
        }
        const step = Math.min(dist, this.moveSpeed * dt);
        const nx = go.position.x + dx / dist * step, nz = go.position.z + dz / dist * step;
        const w = this.localToWorldXZ(new Vector3(nx, go.position.y, nz));
        if (this.blockedAt(w.x, w.z, 0.01)) {         // 가는 길이 막힘 → 부드럽게 멈추고 다음 행동
            this.moveTarget = null;
            this.busyUntil = this.now;
            this.nextFunAt = this.now + 0.8 + Math.random();
            this.play("Idle", 0.35);
            return false;
        }
        go.position.x = nx;
        go.position.z = nz;
        let target = Math.atan2(dx, dz), d = target - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 6);
        go.rotation.set(0, this.yaw, 0);
        return true;
    }

    private updateFun() {
        const now = this.now;
        if (this.isMoving) return;
        if (this.idleAt > 0 && now >= this.idleAt) {
            this.idleAt = 0;
            if (!this.talking && !this.isDancing) this.play("Idle");
        }
        if (!this.animator || !this.funStates.length || !this.isVisible || this.holding) return;
        if (this.talking || this.isDancing || now < this.busyUntil) { this.nextFunAt = Math.max(this.nextFunAt, now + 1.5); return; }
        if (now < this.nextFunAt) return;
        // 돌아다니는 마스코트는 행동의 절반 정도를 '이동 춤'으로
        if (this.wander && this.moveStates.length && Math.random() < 0.55) { this.startMove(now); return; }
        let i = Math.floor(Math.random() * this.funStates.length);
        if (this.funStates.length > 1 && i === this.lastFun) i = (i + 1) % this.funStates.length;
        this.lastFun = i;
        const len = this.funSeconds[i] ?? 3;
        this.play(this.funStates[i]);
        this.busyUntil = now + len;
        this.idleAt = this.busyUntil;
        this.nextFunAt = now + len + this.funMinGap + Math.random() * (this.funMaxGap - this.funMinGap);
    }

    update() {
        const v = this.visual!;
        const dt = this.context.time.deltaTime;
        this.t += dt;
        this.updateFun();

        // 등장 스케일 (탄성)
        let s = this.baseScale;
        if (this.hiddenOnStart) {
            if (this.appearT < 0) s = 0.0001;
            else {
                this.appearT += dt;
                const k = Math.min(1, this.appearT / 0.6);
                const ease = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
                s = this.baseScale * ease;
            }
        }

        // 절차적 연출 (애니메이터 없는 모델에서 특히 중요)
        const noAnim = (!this.animator || this.proceduralIdle) && !this.isDancing;
        const breathe = 1 + Math.sin(this.t * 2.2) * (noAnim ? 0.02 : 0.008);
        let y = 0, tilt = 0;
        if (this.talking && noAnim) { y += Math.abs(Math.sin(this.t * 9)) * 0.02; tilt = Math.sin(this.t * 4) * 0.06; }
        if (this.hop > 0) {
            this.hop += dt / 0.7;
            y += Math.sin(Math.min(1, this.hop) * Math.PI) * 0.25;
            if (this.hop >= 1) this.hop = 0;
        }
        v.scale.set(s * (2 - breathe), s * breathe, s * (2 - breathe));
        v.position.y = y;
        v.rotation.z = tilt;

        const moving = this.updateMove(dt);
        if (!moving) this.separate(dt);
        if (!moving && this.faceCamera && this.context.mainCamera) {
            const cam = this.context.mainCamera.worldPosition;
            const me = this.gameObject.worldPosition;
            const from = this.gameObject.quaternion.clone();
            this.gameObject.lookAt(cam.x, me.y, cam.z);
            this.gameObject.rotateY(this.yawOffset * Math.PI / 180);
            const to = this.gameObject.quaternion.clone();
            this.gameObject.quaternion.copy(from).slerp(to, Math.min(1, dt * 3));
            this.yaw = this.gameObject.rotation.y;
        }
    }
}
