import { Behaviour, registerType, serializable } from "@needle-tools/engine";
import { CylinderGeometry, Material, Mesh } from "three";

/**
 * 바닥 원판(무대).
 * - Unity 기본 실린더(20각)를 매끈한 64각으로 교체 → 각진 테두리 제거
 * - AR에서는 반투명하게 만들어 실제 바닥을 덜 가림
 */
@registerType
export class Stage extends Behaviour {

    /** AR 중 불투명도 (0~1) */
    @serializable() arOpacity: number = 0.35;

    private mats: Material[] = [];
    private wasAR: boolean | null = null;

    awake() {
        this.gameObject.traverse(o => {
            const m = o as Mesh;
            if (!m.isMesh) return;
            m.geometry?.dispose();
            m.geometry = new CylinderGeometry(0.5, 0.5, 2, 64);
            const mat = (Array.isArray(m.material) ? m.material[0] : m.material).clone();
            m.material = mat;
            this.mats.push(mat);
            m.receiveShadow = true;
        });
    }

    update() {
        const ar = this.context.isInAR;
        if (ar === this.wasAR) return;
        this.wasAR = ar;
        for (const m of this.mats) {
            m.transparent = ar;
            m.opacity = ar ? this.arOpacity : 1;
            m.depthWrite = !ar;
            m.needsUpdate = true;
        }
    }
}
