import { Behaviour, OrbitControls, registerType, serializable } from "@needle-tools/engine";
import { Object3D } from "three";
import { Effects } from "./Effects.js";
import { FloorData, GameState } from "./GameState.js";
import { HanshinGame } from "./HanshinGame.js";
import { MascotActor } from "./MascotActor.js";
import { RelicTap } from "./RelicTap.js";
import type { Card, Question } from "./HanshinUI.js";

/**
 * 스테이지(씬) 하나의 진행 흐름. 각 씬의 루트에 1개 배치.
 * floorId = scenario.json floors[].id (1F~5F) 또는 "fake" (가짜 QR 공용 씬)
 *
 * 진짜 QR:  마스코트 소개 → 소품 터치 → 2단계 추리 → 단서 카드 → 메인 힌트 대사
 *           → (XR 일시정지) [서브 힌트 보기 / XR 종료]
 * 가짜 QR:  마스코트 놀리기 → 함정 배지 → 10초 미니게임 → 서브 힌트(강의실 번호 or 위치 사진) → 18관 TMI 카드
 * 4단계:    교수님 포토카드 짝 맞추기 (마스코트·가짜 QR 없음)
 * 5단계:    세 마스코트 + 모은 카드·유품 → 최종 추리 → 탐험가 카드
 */
@registerType
export class FloorRoute extends Behaviour {

    @serializable() floorId: string = "1F";
    @serializable(MascotActor) mascots: MascotActor[] = [];
    /** 이펙트가 터질 기준 위치 (비우면 이 오브젝트) */
    @serializable(Object3D) effectAnchor: Object3D | null = null;

    private get game() { return HanshinGame.instance!; }
    private get ui() { return this.game.ui; }
    private get anchor() { return this.effectAnchor ?? this.gameObject; }
    private set focus(o: Object3D | null) { if (HanshinGame.instance && this.alive()) HanshinGame.instance.focus = o; }

    start() {
        if (!HanshinGame.instance) { console.error("[FloorRoute] HanshinGame not found (Main 씬에서 실행하세요)"); return; }
        this.run().catch(e => console.error(e));
    }

    /** await 이후 씬이 바뀌었으면 흐름 중단 */
    private alive() { return !this.destroyed; }

    private async run() {
        await this.wait(400);
        if (this.floorId === "fake") return this.runFake();
        const floor = GameState.floorById(this.floorId);
        if (!floor) { console.error("[FloorRoute] unknown floor", this.floorId); return; }
        this.ui.setFloor(floor.floor, floor.label);
        GameState.markVisited(this.floorId);
        if (floor.type === "cards") return this.runCards(floor);
        if (floor.type === "finale") return this.runFinale(floor);
        return this.runStage(floor);
    }

    // ---------------- 1~3단계: 유품/18관 역사 ----------------
    private async runStage(floor: FloorData) {
        const ui = this.ui;
        const mascot = this.mascots[0];
        const color = floor.color ?? mascot?.color ?? "#2e57c9";
        const name = floor.mascot ?? "";
        this.focus = mascot?.gameObject ?? null;
        mascot?.appear();
        await this.wait(700);
        if (!this.alive()) return;

        // 1단계 첫 방문: 학습 목표 제시 → 사전 퀴즈 (Gagné ②③)
        if (this.floorId === "1F" && !GameState.data.pre) {
            await this.ui.objectives(GameState.scenario.objectives);
            if (!this.alive()) return;
            const pre = await this.ui.quiz("탐험 전 퀴즈", "지금 아는 만큼만 골라 봐! 정답은 탐험 끝에 공개돼.", GameState.scenario.quiz as any, false);
            if (!this.alive()) return;
            GameState.setPre(pre);
        }
        GameState.stageStart(this.floorId);

        if (GameState.floorCleared(this.floorId)) {
            await this.sayAs(mascot, name, [`다시 왔구나! 여기 단서는 이미 찾았어. 메인 힌트를 한 번 더 알려 줄게.`], color);
            if (!this.alive()) return;
            return this.nextHint(floor, mascot, name, color);
        }

        await this.sayAs(mascot, name, floor.intro, color, floor.introSource);
        if (!this.alive()) return;

        const relics = this.gameObject.getComponentsInChildren(RelicTap);
        const relicData: any[] = floor.relics ?? [];
        if (relics.length && relicData.length) {
            await this.investigate(relics, relicData, name, color, mascot);
            if (!this.alive()) return;
        }

        for (const q of (floor.questions ?? []) as Question[]) {
            mascot?.hold(true);                 // 빅 이벤트: 문제 출제 → 걷기 멈추고 '고민' 동작
            GameState.addWrong(this.floorId, await ui.ask(q));
            if (!this.alive()) return;
            mascot?.hold(false);
            Effects.burst(this.anchor, color, 50, 0.5);
            mascot?.react("Fun_Cheer", 2.2);    // 정답 → 환호
            await this.wait(700);
        }

        const clue: Card = floor.clue;
        GameState.stageEnd(this.floorId);
        if (clue) {
            GameState.addClue(clue.id!);
            Effects.burst(this.anchor, "#ffd34d", 120, 0.9);
            Effects.ring(this.anchor, "#ffd34d");
            mascot?.dance();
            await ui.showCard(clue);
            if (!this.alive()) return;
        }
        ui.refreshHeader();
        await this.nextHint(floor, mascot, name, color);
    }

    private investigate(relics: RelicTap[], data: any[], name: string, color: string, mascot?: MascotActor) {
        const ui = this.ui;
        const total = relics.filter(r => data.some(d => d.id === r.relicId)).length;
        let found = 0, busy = false;
        ui.hint(`✨ 빛나는 것을 눌러 보세요 (0/${total})`);
        const nextTarget = () => { this.focus = relics.find(r => r.interactable && !r.found)?.gameObject ?? mascot?.gameObject ?? null; };
        return new Promise<void>(resolve => {
            for (const r of relics) {
                const d = data.find(x => x.id === r.relicId);
                if (!d) { r.interactable = false; continue; }
                r.interactable = true; r.found = false;
                r.setLabel(d.name);
                r.onTapped = async (tapped) => {
                    if (busy || !this.alive()) return;
                    busy = true;
                    ui.hint(null);
                    // 빅 이벤트: 유품 터치 → 마스코트가 가리키고, 유품은 화면 가운데로 날아와 커지며 천천히 돎
                    mascot?.react("Event_Point", 1.6);
                    const orbit = this.context.mainCamera?.getComponent(OrbitControls);
                    if (orbit) orbit.enabled = false;           // 3D 화면: 드래그를 카메라 대신 유품 돌리기에 씀
                    this.focus = tapped.gameObject;
                    ui.inspectMode(true, d.name);
                    await tapped.inspect();
                    if (!this.alive()) return;
                    await this.sayAs(mascot, `${name} · ${d.name}`, [d.text], color, d.source);
                    if (!this.alive()) return;
                    ui.inspectMode(false);
                    await tapped.close();
                    if (orbit) orbit.enabled = true;
                    if (!this.alive()) return;
                    if (!tapped.found) { tapped.found = true; found++; }
                    busy = false;
                    nextTarget();
                    if (found >= total) {
                        relics.forEach(x => x.interactable = false);
                        ui.hint(null);
                        this.focus = mascot?.gameObject ?? null;
                        resolve();
                    }
                    else ui.hint(`✨ 빛나는 것을 눌러 보세요 (${found}/${total})`);
                };
            }
            nextTarget();
        });
    }

    // ---------------- 메인 힌트 → XR 일시정지 화면 ----------------
    private async nextHint(floor: FloorData, mascot: MascotActor | undefined, name: string, color: string) {
        const nh = floor.nextHint;
        if (!nh) return;
        const next = GameState.floorById(nh.to);
        await this.sayAs(mascot, name, nh.lines, color);
        if (!this.alive()) return;
        // XR(카메라) 화면을 잠시 멈추고 2D 화면에서 선택
        const wasXR = this.context.isInAR;
        this.game.exitXR();
        const stage = next?.floor ?? "다음";
        for (; ;) {
            const pick = await this.ui.pauseHint(stage, nh.main, wasXR);
            if (!this.alive()) return;
            if (pick === "exit") {
                this.game.exitXR();
                this.ui.pauseIdle(nh.main, () => this.game.goTo(this.game.currentQr));
                return;
            }
            const hasFakes = GameState.fakes.some(f => f.for === nh.to);
            this.ui.hidePause();
            await this.ui.infoCard(c => {
                c.innerHTML = `<div class="tag">SUB HINT</div><div class="nm" style="margin-top:8px">${hasFakes ? "서브 힌트 QR 2개가 숨어 있어요" : "서브 힌트가 없는 스테이지예요"}</div>`;
                const tx = document.createElement("div"); tx.className = "tx"; c.appendChild(tx);
                tx.textContent = hasFakes
                    ? `QR 하나는 다음 강의실 번호(18○○○)를, 다른 하나는 진짜 QR 위치 사진을 알려 줘요. 단, 찍으면 마스코트가 놀리러 나와요! (함정 배지 획득)\n\n📍 ${nh.subSpots}`
                    : nh.subSpots;
                tx.style.whiteSpace = "pre-line";
            });
            if (!this.alive()) return;
        }
    }

    // ---------------- 4단계: 교수님 포토카드 (조커) ----------------
    private async runCards(floor: FloorData) {
        const ui = this.ui;
        this.focus = this.gameObject.children.find(c => c.name.startsWith("PhotoCard")) ?? null;
        GameState.stageStart(this.floorId);
        if (!GameState.floorCleared(this.floorId)) {
            await ui.say("안내", floor.intro, "#e0a420");
            if (!this.alive()) return;
            const tries = await ui.memoryGame(GameState.professors, id => {
                GameState.addProfCard(id);
                Effects.burst(this.anchor, "#ffd34d", 60, 0.6);
            });
            if (!this.alive()) return;
            Effects.confetti(this.anchor, 4);
            ui.toast(`🎉 ${tries}번 만에 모두 맞혔어요!`, 2400);
            GameState.addClue(floor.clue.id);
            GameState.stageEnd(this.floorId);
            await ui.showCard(floor.clue, "포토카드 4장 수집 완료!");
            if (!this.alive()) return;
        }
        ui.refreshHeader();
        await this.nextHint(floor, undefined, "안내", "#e0a420");
    }

    // ---------------- 5단계: 엔딩 ----------------
    private async runFinale(floor: FloorData) {
        const ui = this.ui;
        this.focus = this.mascots[1]?.gameObject ?? null;
        for (const m of this.mascots) { m.appear(); await this.wait(450); }
        if (!this.alive()) return;
        GameState.stageStart(this.floorId);
        await this.sayWithTalk(floor.intro, true, floor.introSource);
        if (!this.alive()) return;

        // 지금까지 모은 것 한눈에
        const d = GameState.data;
        const stageClues = GameState.floors.filter(f => f.clue);
        await ui.gallery("지금까지 모은 것들", [
            { name: "단서 카드", items: stageClues.map(f => ({ label: `${f.clue.keyword}`, on: GameState.hasClue(f.clue.id) })) },
            { name: "교수님 포토카드", items: GameState.professors.map(p => ({ label: p.name, on: d.profCards.includes(p.id) })) },
            { name: "함정 배지", items: GameState.fakes.map(f => ({ label: `${f.badge.emoji} ${f.badge.name.replace("함정 배지 · ", "")}`, on: d.badges.includes(f.badge.id) })) },
            { name: "장준하 선생 유품", items: [{ label: "『사상계』", on: d.visited.includes("1F") }, { label: "두루마기", on: d.visited.includes("1F") }] },
        ], "최종 추리 하러 가기");
        if (!this.alive()) return;

        this.mascots.forEach(m => m.hold(true));
        GameState.addWrong(this.floorId, await ui.ask(floor.finalQuestion as Question));
        if (!this.alive()) return;
        this.mascots.forEach(m => m.hold(false));
        GameState.stageEnd(this.floorId);

        Effects.confetti(this.anchor, 6);
        this.mascots.forEach((m, i) => setTimeout(() => { m.dance(); Effects.burst(m.gameObject, m.color, 80, 0.7); }, i * 250));
        await this.wait(900);
        await ui.say("", floor.outro, "#1b2a6b");
        if (!this.alive()) return;

        // 성찰 → 사후 퀴즈 → 결과 (Gagné ⑧ 평가 · ⑨ 전이)
        const sc = GameState.scenario;
        const ref = await ui.reflect(sc.reflection.prompt, sc.reflection.placeholder, sc.reflection.maxLength);
        if (!this.alive()) return;
        if (ref) GameState.setReflection(ref);
        const post = await ui.quiz("탐험 후 퀴즈", "처음에 풀었던 문제, 이번엔 어떨까?", sc.quiz as any, true);
        if (!this.alive()) return;
        GameState.setPost(post);
        const d0 = GameState.data, total = sc.quiz.length;
        GameState.markCompleted();
        const mins = GameState.elapsedMinutes();
        const wrongSum = Object.values(d0.wrong).reduce((a, b) => a + b, 0);
        await ui.result(GameState.score(d0.pre), GameState.score(post)!, total, [
            ["추리 문제 오답", `${wrongSum}번`],
            ["함정 배지", `${d0.badges.length} / ${GameState.fakes.length}`],
            ["교수님 포토카드", `${d0.profCards.length} / ${GameState.professors.length}`],
            ["최대 콤보", `${d0.maxCombo}연속`],
            ["탐험 시간", `약 ${mins}분`],
        ], sc.surveyUrl || undefined, GameState.summaryText());
        if (!this.alive()) return;

        const first = GameState.addClue(floor.reward.id);
        Effects.burst(this.anchor, "#ffd34d", 160, 1.1);
        const badges = d.badges.length;
        const myWay = GameState.data.reflection ? `\n\n✍️ 나의 좋은 길: “${GameState.data.reflection}”` : "";
        await ui.showCard({ ...floor.reward, keyword: "부엔 까미노!", text: `${floor.reward.text}${myWay}\n\n🏅 함정 배지 ${badges}/${GameState.fakes.length} · 🃏 포토카드 ${d.profCards.length}/${GameState.professors.length}` },
            first ? "탐험 완료!" : "탐험 완료 (이미 받은 카드)", "#ff8af0");
        if (!this.alive()) return;
        // 완주 보상: 등급별 쿠폰 (시연용 — '운영할 때는 이렇게 하겠다'를 보여 주는 화면)
        Effects.confetti(this.anchor, 4);
        await ui.coupon();
        if (!this.alive()) return;
        const survey = GameState.scenario.surveyUrl;
        ui.actions([
            ...(survey ? [{ label: "📝 설문", primary: true, onClick: () => { navigator.clipboard?.writeText(GameState.summaryText()).catch(() => { }); window.open(survey, "_blank", "noopener"); } }] : []),
            { label: "🃏 카드북", onClick: () => ui.cardBook() },
            { label: "탐험 기록", onClick: () => ui.showMap(this.floorId) },
            { label: "처음부터 다시", onClick: () => { GameState.reset(); ui.refreshHeader(); this.game.goTo(GameState.floors[0].qr); } },
        ]);
    }

    // ---------------- 가짜 QR (서브 힌트) ----------------
    private async runFake() {
        const ui = this.ui;
        const fake = GameState.fakeByQr(this.game.currentQr);
        if (!fake) { console.error("[FloorRoute] unknown fake QR", this.game.currentQr); return; }
        const target = GameState.floorById(fake.for)!;
        ui.setFloor("??? QR", `${target.floor} 서브 힌트`);
        GameState.markVisited(fake.id);

        // 이 QR의 마스코트만 등장
        const m = this.mascots.find(x => x.mascotName === fake.mascot) ?? this.mascots[0];
        const color = m?.color ?? "#5b4fc4";
        this.focus = m?.gameObject ?? null;
        m?.appear();
        await this.wait(600);
        if (!this.alive()) return;
        m?.dance("Fun_Victory", 3);
        await this.sayAs(m, "", fake.tease, color);
        if (!this.alive()) return;

        // 함정 배지
        const newBadge = GameState.addBadge(fake.badge.id);
        ui.refreshHeader();
        Effects.burst(this.anchor, "#ffd34d", 80, 0.7);
        await ui.infoCard(c => {
            c.innerHTML = `<div class="tag">${newBadge ? "함정 배지 획득!" : "이미 받은 배지"}</div><div class="hx-badge">${fake.badge.emoji}</div><div class="nm">${fake.badge.name}</div><div class="tx">함정 배지 ${GameState.data.badges.length} / ${GameState.fakes.length} — 5단계 엔딩에서 모은 배지를 보여 줘요.</div>`;
        }, [{ label: "미니게임 도전!", primary: true }]);
        if (!this.alive()) return;

        // 10초 미니게임 (이미 푼 힌트면 생략)
        if (!GameState.data.hints.includes(fake.id)) {
            const mg = GameState.scenario.minigame;
            for (; ;) {
                m?.react("Fun_Excited", mg.seconds);   // 빅 이벤트: 미니게임 동안 신나서 들썩
                const ok = await ui.minigame(fake.mascot, color, mg.seconds, mg.taps);
                if (!this.alive()) return;
                if (ok) break;
                m?.dance("Fun_Cheer", 2);
                const again = await ui.infoCard(c => { c.innerHTML = `<div class="tag">아깝다!</div><div class="nm">${fake.mascot}가 너무 빨랐어요</div><div class="tx">10초 안에 ${mg.taps}번 잡으면 서브 힌트가 열려요.</div>`; },
                    [{ label: "다시 도전", primary: true }]);
                if (!this.alive() || again !== 0) return;
            }
            GameState.addHint(fake.id);
        }
        Effects.confetti(this.anchor, 3);
        m?.celebrate();

        // 서브 힌트 공개
        const sh = target.subHints ?? {};
        await ui.infoCard(c => {
            c.innerHTML = `<div class="tag">SUB HINT · ${target.floor}</div>`;
            if (fake.kind === "code") {
                const code = document.createElement("div"); code.className = "hx-code"; c.appendChild(code);
                const cd = String(sh.code ?? "18???");
                code.innerHTML = `${cd}<small>18관 ${cd.charAt(2)}층 ${cd.slice(3)}호실</small>`;
            } else {
                const nm = document.createElement("div"); nm.className = "nm"; nm.style.marginTop = "8px"; nm.textContent = "진짜 QR은 바로 여기!"; c.appendChild(nm);
                ui.photo(c, sh.photo, sh.photoCaption ?? "사진 준비 중");
            }
            const f = document.createElement("div"); f.className = "hx-fact"; c.appendChild(f);
            f.innerHTML = `<b>💡 ${fake.fact.title}</b>`;
            f.appendChild(document.createTextNode(fake.fact.text));
            const src = (fake.fact as any).source;
            if (src) {
                const sb = document.createElement("button"); sb.className = "hx-src"; sb.style.display = "inline-block"; sb.textContent = "📖 출처";
                sb.onclick = (e) => { e.stopPropagation(); if (src.url) window.open(src.url, "_blank", "noopener"); };
                sb.title = src.label; f.appendChild(document.createElement("br")); f.appendChild(sb);
            }
        }, [{ label: "진짜 QR 찾으러 가기", primary: true }]);
        if (!this.alive()) return;
        this.game.exitXR();
        this.ui.pauseIdle(`${target.floor} 진짜 QR을 찾아라!`, () => this.game.goTo(this.game.currentQr));
    }

    // ---------------- 공통 ----------------
    /** 한 마스코트의 대사 (말하는 동안 멈추고 사용자 쪽을 봄) */
    private async sayAs(m: MascotActor | undefined, speaker: string, lines: string[], color: string, source?: any) {
        m?.talk(true);
        await this.ui.say(speaker, lines, color, undefined, source);
        m?.talk(false);
    }

    /** "이름: 대사" 줄마다 그 마스코트가 말하는 동작 + 반짝 */
    private async sayWithTalk(lines: string[], burst = false, source?: any) {
        const byName = (line: string) => this.mascots.find(m => line.startsWith(m.mascotName + ":"));
        await this.ui.say("", lines, "#1b2a6b", i => {
            this.mascots.forEach(m => m.talk(false));
            const m = byName(lines[i]);
            if (m) { m.talk(true); if (burst) Effects.burst(m.gameObject, m.color, 40, 0.4); }
        }, source);
        this.mascots.forEach(m => m.talk(false));
    }

    private wait(ms: number) { return new Promise<void>(r => setTimeout(r, ms)); }
}
