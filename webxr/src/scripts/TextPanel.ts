import { Behaviour, registerType, serializable } from "@needle-tools/engine";
import { CanvasTexture, DoubleSide, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";

/**
 * 글자가 적힌 판 (간판·현판·이름표). 외부 이미지 없이 캔버스로 그림.
 * text 는 '\n' 으로 줄바꿈, subText 는 아래 작은 글씨.
 */
@registerType
export class TextPanel extends Behaviour {

    @serializable() text: string = "TEXT";
    @serializable() subText: string = "";
    @serializable() background: string = "#1b2a6b";
    @serializable() foreground: string = "#ffffff";
    @serializable() accent: string = "#ffd34d";
    /** 판 크기 (로컬 단위) */
    @serializable() width: number = 0.6;
    @serializable() height: number = 0.3;
    @serializable() doubleSided: boolean = true;

    private mesh: Mesh | null = null;

    awake() {
        const px = 512, ratio = this.height / Math.max(0.01, this.width);
        const c = document.createElement("canvas");
        c.width = px; c.height = Math.max(64, Math.round(px * ratio));
        const g = c.getContext("2d")!;
        const r = Math.min(c.width, c.height) * 0.12;
        g.fillStyle = this.background;
        g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.fill();
        g.strokeStyle = this.accent; g.lineWidth = Math.max(4, c.height * 0.04);
        g.beginPath(); g.roundRect(g.lineWidth, g.lineWidth, c.width - g.lineWidth * 2, c.height - g.lineWidth * 2, r * 0.8); g.stroke();

        const lines = this.text.split("\\n").join("\n").split("\n");
        const subH = this.subText ? c.height * 0.2 : 0;
        // 실제 글자 폭을 재서 판 안에 들어가는 크기로 (한글은 글자당 폭이 넓음)
        const family = "Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
        let fs = (c.height - subH) * 0.72 / lines.length;
        g.font = `900 ${fs}px ${family}`;
        const widest = Math.max(...lines.map(l => g.measureText(l).width), 1);
        fs = Math.min(fs, fs * (c.width * 0.84) / widest);
        g.fillStyle = this.foreground; g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `900 ${fs}px ${family}`;
        const top = (c.height - subH - fs * lines.length * 1.15) / 2 + fs * 0.6;
        lines.forEach((l, i) => g.fillText(l, c.width / 2, top + i * fs * 1.15));
        if (this.subText) {
            g.fillStyle = this.accent;
            let ss = subH * 0.55;
            g.font = `700 ${ss}px ${family}`;
            ss = Math.min(ss, ss * (c.width * 0.84) / Math.max(1, g.measureText(this.subText).width));
            g.font = `700 ${ss}px ${family}`;
            g.fillText(this.subText, c.width / 2, c.height - subH * 0.75);
        }
        const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
        const mat = new MeshStandardMaterial({ map: tex, roughness: 0.6, side: this.doubleSided ? DoubleSide : undefined });
        this.mesh = new Mesh(new PlaneGeometry(this.width, this.height), mat);
        this.gameObject.add(this.mesh);
    }

    onDestroy() {
        const m = this.mesh; if (!m) return;
        m.removeFromParent(); m.geometry.dispose();
        const mat = m.material as MeshStandardMaterial; mat.map?.dispose(); mat.dispose();
    }
}
