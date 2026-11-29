import scenario from "../data/scenario.json";

/**
 * DB 없는 진행 상태 저장소 (같은 기기·브라우저 = localStorage).
 * 진입 지점: URL ?qr=1..5 (진짜 QR) / ?qr=2a,2b,3a,3b,5a,5b (가짜 QR = 서브 힌트)
 * 순서 잠금 없음: 어느 QR이든 바로 열림 (QR을 숨겨서 순서를 유도)
 */
// 시나리오 JSON은 층마다 필드가 달라 느슨한 타입으로 다룸
export type FloorData = { [k: string]: any; id: string; qr: string; floor: string; label: string; sceneIndex: number; type: string };
export type FakeData = (typeof scenario.fakes)[number];
export type Professor = (typeof scenario.professors)[number];

export interface SaveData {
    version: number;
    visited: string[];   // 방문한 QR id (1F, 2F, ..., 2a ...)
    clues: string[];     // 단서/카드 id (clue_1F ... card_complete)
    badges: string[];    // 함정 배지 id
    hints: string[];     // 공개한 서브 힌트 (fake id)
    profCards: string[]; // 모은 교수님 포토카드 id
    firstVisit: number;
    // ---- 학습 기록 (이 기기에만 저장, 설문 때 복사해 붙여 넣기) ----
    pre: boolean[] | null;   // 사전 퀴즈 정오
    post: boolean[] | null;  // 사후 퀴즈 정오
    wrong: Record<string, number>;               // 단계별 추리 오답 수
    times: Record<string, { s: number; e?: number }>; // 단계별 시작·완료 시각(ms)
    reflection: string;      // 성찰 한 문장
}

const STORAGE_KEY = "hanshin_18gwan_xr_v2";
const VERSION = 2;

const blank = (): SaveData => ({ version: VERSION, visited: [], clues: [], badges: [], hints: [], profCards: [], firstVisit: Date.now(), pre: null, post: null, wrong: {}, times: {}, reflection: "" });

export class GameState {

    static readonly scenario = scenario;
    private static _data: SaveData | null = null;

    static get data(): SaveData {
        if (!this._data) this._data = this.load();
        return this._data;
    }

    private static load(): SaveData {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const p = JSON.parse(raw) as SaveData;
                if (p.version === VERSION) return { ...blank(), ...p };
            }
        }
        catch (e) { console.warn("[GameState] load failed", e); }
        return blank();
    }

    static save() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); }
        catch (e) { console.warn("[GameState] save failed (private mode?)", e); }
    }

    static reset() { this._data = blank(); this.save(); }

    // ---------- floors / fakes ----------
    static get floors(): FloorData[] { return scenario.floors as unknown as FloorData[]; }
    static get fakes(): FakeData[] { return scenario.fakes; }
    static get professors(): Professor[] { return scenario.professors; }

    static floorById(id: string): FloorData | undefined { return this.floors.find(f => f.id === id); }
    static fakeById(id: string): FakeData | undefined { return this.fakes.find(f => f.id === id); }
    static fakeByQr(qr: string): FakeData | undefined { return this.fakes.find(f => (f as any).qr === qr); }

    /** QR 값 → 진짜 층(floor) 또는 가짜 QR(fake) */
    static resolveQr(qr: string): { floor?: FloorData; fake?: FakeData } {
        const q = qr.trim().toLowerCase();
        // 숫자·층 이름(1, 5F, 2a)으로는 열리지 않음 → QR을 직접 찾아야 함
        const floor = this.floors.find(f => f.qr === q);
        if (floor) return { floor };
        const fake = this.fakes.find(f => (f as any).qr === q);
        return fake ? { fake } : {};
    }

    static markVisited(id: string) { this.pushUnique(this.data.visited, id); }

    private static pushUnique(list: string[], id: string): boolean {
        if (list.includes(id)) return false;
        list.push(id); this.save(); return true;
    }

    // ---------- clues / cards / badges ----------
    static hasClue(id: string) { return this.data.clues.includes(id); }
    static addClue(id: string) { return this.pushUnique(this.data.clues, id); }
    static get requiredClues(): string[] { return scenario.requiredClues; }

    static floorCleared(floorId: string): boolean {
        const f = this.floorById(floorId);
        return !!f?.clue && this.hasClue(f.clue.id);
    }

    static addBadge(id: string) { return this.pushUnique(this.data.badges, id); }
    static addHint(id: string) { return this.pushUnique(this.data.hints, id); }
    static addProfCard(id: string) { return this.pushUnique(this.data.profCards, id); }

    // ---------- 학습 기록 ----------
    static stageStart(id: string) { if (!this.data.times[id]) { this.data.times[id] = { s: Date.now() }; this.save(); } }
    static stageEnd(id: string) { const t = this.data.times[id]; if (t && !t.e) { t.e = Date.now(); this.save(); } }
    static addWrong(id: string, n: number) { if (n > 0) { this.data.wrong[id] = (this.data.wrong[id] ?? 0) + n; this.save(); } }
    static setPre(r: boolean[]) { this.data.pre = r; this.save(); }
    static setPost(r: boolean[]) { this.data.post = r; this.save(); }
    static setReflection(t: string) { this.data.reflection = t; this.save(); }
    static score(r: boolean[] | null) { return r ? r.filter(Boolean).length : null; }

    /** 설문에 붙여 넣을 요약 (개인정보 없음) */
    static summaryText(): string {
        const d = this.data, q = this.scenario.quiz.length;
        const mins = Math.round((Date.now() - d.firstVisit) / 60000);
        const wrong = Object.values(d.wrong).reduce((a, b) => a + b, 0);
        return [`사전 ${this.score(d.pre) ?? "-"}/${q}`, `사후 ${this.score(d.post) ?? "-"}/${q}`, `오답 ${wrong}`, `배지 ${d.badges.length}/${this.fakes.length}`,
            `포토카드 ${d.profCards.length}/${this.professors.length}`, `소요 ${mins}분`, `성찰: ${d.reflection || "-"}`].join(" | ");
    }

    // ---------- URL ----------
    static readQrParam(): string | null {
        const v = new URLSearchParams(window.location.search).get("qr");
        return v ? v : null;
    }

    static writeQrParam(qr: string) {
        const url = new URL(window.location.href);
        url.searchParams.set("qr", qr);
        window.history.replaceState(null, "", url.toString());
    }

    /** 디버그용: ?reset=1 이면 진행 초기화 */
    static handleResetParam() {
        const p = new URLSearchParams(window.location.search);
        if (p.get("reset") === "1") {
            this.reset();
            const url = new URL(window.location.href);
            url.searchParams.delete("reset");
            window.history.replaceState(null, "", url.toString());
        }
    }
}
