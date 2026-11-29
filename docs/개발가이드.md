# 한신대 장준하통일관 WebXR 역사 추리 — 개발 가이드

Unity 6 (URP) + Needle Engine 5.1 (EDU 라이선스) · DB 없음 (localStorage + URL `?qr=`)

## 1. 스테이지 구조 (메인 → 메인 → 메인, 메인마다 선택 서브 브랜치 2개)

| QR | 스테이지 | 장소 | 씬 | 등장 | 미션 | 획득 | 다음 메인 힌트 |
|---|---|---|---|---|---|---|---|
| `?qr=1` | STAGE 1 | 18관 1층 입구 | Scene1_1F_Hangomi | 한고미(제자리 설명) | 유품 『사상계』·두루마기 + 추리 2개 | 단서 A **민주주의** | 이양선 교수님 「앰비언트컴퓨팅기획」 |
| `?qr=2` | STAGE 2 | 18207 | Scene2_2F_Hankku | 한꾸(돌아다님) | 간판 2개(60주년기념관→장준하통일관) + 추리 2개 | 단서 B **기억** | 최현범 교수님 「인지감성 AI에이전트」 |
| `?qr=3` | STAGE 3 | 18314 | Scene3_3F_Kuo | 쿠오(돌아다님) | Buen Camino 현판·GPU 서버 + 추리 2개 | 단서 C **좋은 길** | 임익수 교수님 연구실 |
| `?qr=4` | STAGE 4 (조커) | 18414 | Scene4_4F_Photo | 마스코트 없음 | 교수님 포토카드 짝 맞추기 (4쌍) | 포토카드 4장 | 류승택 교수님 「AISW캡스톤디자인1」 |
| `?qr=5` | STAGE 5 | 18308 | Scene5_5F_Ending | 3마스코트(돌아다님) + 유품 | 모은 것 보기 → 최종 추리 | 18관 탐험가 카드 | – |

- 스테이지를 마치면 마스코트가 **메인 힌트**를 말함 → AR을 멈추고 2D 화면에 **[서브 힌트 보기] [XR 종료]**.
- **가짜 QR (서브 힌트, 선택)**: 2·3·5단계에 2개씩 (QR 값은 짐작할 수 없는 6자리 코드, scenario.json 의 qr). 4단계는 없음.
  - `a` = 강의실 번호 (예: 18207 → 18관 2층 07호), `b` = 진짜 QR 위치 사진 (`include/hints/2F.jpg` 등, 작성자 촬영)
  - 찍으면: 마스코트 놀리기 → **함정 배지** → **10초 미니게임**(마스코트 5번 잡기, 성공해야 힌트 공개) → **18관 TMI 카드**
  - 함정 배지 n/6 은 5단계 엔딩에서 보여 줌
- 순서 잠금 없음 (어떤 QR이든 바로 열림) → 5단계 QR은 컴퓨터 뒤·책상 밑처럼 잘 안 보이는 곳에 붙일 것.
- QR 인쇄: `node tools/make-qr.mjs <주소>` → 카드에는 진짜/가짜 구분 없음. 아래 빨간 관리용 코드를 잘라 내고 붙이기. `설치목록.csv`에 설치 위치 기록.

## 2. 상태 관리 (DB 없음)

- 저장 키: `localStorage["hanshin_18gwan_xr_v2"]` → `{ visited, clues, badges, hints, profCards }` (같은 기기·브라우저 범위)
- 진입: QR마다 다른 주소 `https://<배포주소>/?qr=<6자리 코드>` (숫자 주소로는 열리지 않음)
- 테스트용 초기화: `?reset=1`
- 씬 전환: Main 씬의 `SceneSwitcher` (scenes 순서 = scenario.json `sceneIndex`, 마지막 5번 = 가짜 QR 공용 씬 Scene6_Fake)
- 사진: 교수님 `include/professors/{lee,choi,lim,ryu}.jpg`, 서브 힌트 `include/hints/{2F,3F,5F}.jpg` (없으면 빈칸 표시)

## 3. 파일 위치

| 무엇 | 경로 |
|---|---|
| **대사·문제·정답 (여기만 고치면 됨)** | `My project/Needle/HanshinWebXR/src/data/scenario.json` |
| 게임 로직 (TypeScript) | `My project/Needle/HanshinWebXR/src/scripts/` — `HanshinGame`(라우팅) · `FloorRoute`(층 흐름) · `GameState`(저장) · `HanshinUI`(2D 화면) · `MascotActor` · `RelicTap` · `Effects` |
| Unity 씬 | `My project/Assets/Hanshin/Scenes/` (Main + Scene0~5) |
| 씬 자동 생성 도구 | Unity 메뉴 **Hanshin > Build All Scenes** (`Assets/Hanshin/Editor/HanshinSceneBuilder.cs`) — ⚠ 다시 실행하면 씬을 새로 만들어 수동 배치가 덮어써짐 |
| 모델 | `My project/Assets/Hanshin/Models/` (Kuo, Hankku, Hangomi, Relic_Book=사상계, Relic_Robe=두루마기) |

## 3-1. 마스코트 춤

- 원본: `Assets/Hanshin/Animation/Dances/Dance_*.fbx` (Mixamo, 쿠오 리그 기준 애니메이션 전용)
- **Hanshin > Bake Dances** → 3개 춤을 쿠오·한꾸·한고미 각 스켈레톤으로 리타겟해 `Dances/Baked/*.anim` 생성 (총 9개 + 쿠오 Idle)
- 그다음 **Hanshin > Build All Scenes** 를 실행해야 Animator에 `Dance_Silly / Dance_Bboy / Dance_Swing` 상태가 들어감
- 대표 춤: 쿠오 = Silly Dancing, 한꾸 = B-boy Hip Hop, 한고미 = Swing Dancing (`MascotActor.danceState`에서 변경 가능)
- 춤추는 때: 로비 인사가 끝났을 때 / 5층 정답을 맞혔을 때 / 마스코트를 터치했을 때
- 새 춤 추가: 같은 방식(쿠오 리그로 Mixamo 다운로드, Without Skin)으로 FBX를 `Dances/`에 넣고 `DanceRetargeter.cs`의 `Dances` 목록에 한 줄 추가
- **쉬지 않고 움직이기(재미 동작)**: `Assets/Hanshin/Animation/Mixamo/` 에 `Fun_이름.fbx`(예: `Fun_Clap.fbx`, `Fun_Jump.fbx`)를 넣고 Bake Dances → Build All Scenes. 마스코트가 가만히 있을 때 2.5~6초마다 무작위로 재생 (`MascotActor.funStates`)
  - 같은 폴더의 `Idle.fbx` / `Talk.fbx` / `Wave.fbx` 는 쿠오 전용 대기·말하기·인사 동작으로 쓰임 (쿠오 T자 자세 해결)

## 3-0. 한고미 v2 모델 (2026-11-23)

- 원본: `한신대 마스코트/한고미v2/output/Hangomi_v2_Restored_Unrigged.fbx` (리깅 없는 7파트 T포즈)
- Blender 3.3로 뼈대 생성(기존 한고미와 같은 뼈 이름: pelvis·spine·chest·neck·head·upper_arm·forearm·hand·thigh·shin·foot·tail) + 파트별 웨이트
  → `한신대 마스코트/한고미v2/rigged/Hangomi.fbx` (+ `Hangomi_v2_Rigged.blend`) → `Assets/Hanshin/Models/Hangomi/Hangomi.fbx`
- 이전 모델은 `Assets/Hanshin/Models/Hangomi_v1/` 에 보관
- v2에는 자체 애니메이션이 없어서 Idle/Talk/Wave 포함 모든 동작을 쿠오 리그 Mixamo 동작에서 리타겟(Bake Dances)

## 3-1-1. 돌아다니기 · 빅 이벤트 동작 (Mixamo, 쿠오 리그)

- 이동: `Move_HappyWalk`, `Move_Strut` (Mixamo In Place로 받고, 실제 이동은 `MascotActor`가 무대 위 임의 지점으로 이동). 2·3·5단계·가짜 QR 마스코트만 `wander = true`, **1단계 한고미는 제자리**.
- 빅 이벤트 시 걷기를 멈추고 크로스페이드로 전환:
  - 유품/소품 터치 → `Event_Point`(가리키기) → 설명(`Talk`)
  - 추리 문제 출제 → `Event_Think`(고민, 문제 푸는 동안 유지) → 정답 → `Fun_Cheer`
  - 단서 카드 → 대표 춤 / 엔딩 최종 추리 → 셋 다 고민 → 정답 → 춤
  - 가짜 QR 미니게임 → `Fun_Excited`
- 새 동작 추가: `Assets/Hanshin/Animation/Mixamo/` 에 `Move_*.fbx`(In Place 체크), `Event_*.fbx`, `Fun_*.fbx` → Bake Dances → Build All Scenes

## 3-2. 휴대폰 사용성 개선 (2026-11-14 실기기 영상 분석 반영)

- AR: 자체 "📷 AR로 보기" 버튼 → 권한 안내 → 바닥 비추기 안내. 실물 절반 크기(`arScale = 2`), 배치 범위 축소
- 화면 밖 대상(마스코트·안 누른 유품)은 가장자리 노란 화살표로 안내
- 유품: 계속 돌지 않고 앞면이 사용자를 향함 + 후광 + 이름표
- 층 이동 중 로딩 표시, 층 완료 후 "다음: N층 ○○ 만나기" 버튼, 잠긴 5층은 지도에서 못 들어감
- 대사 자동 넘김(읽는 시간 후), 글자 크기 키움, 큰 무대는 매끈한 원판 + AR에서 반투명

## 4. 실행

1. Unity에서 `Main.unity`를 열고 **Needle Engine > Export for Local Server** (Alt+B) 또는 Play
2. PC 미리보기: `My project/Needle/HanshinWebXR` 에서 `npm run dev:http` → http://localhost:3000/?qr=0
3. 휴대폰 AR 테스트: `npm run dev` (HTTPS) → 같은 Wi-Fi에서 `https://<PC IP>:3000/?qr=1` (인증서 경고는 "계속"으로 진행). Android Chrome은 AR 버튼이 뜸, iOS는 3D 화면으로 동작.
4. 배포: Needle Engine > Export and Build Dist (Production) → `dist` 폴더를 HTTPS 호스팅에 올리고 층별 QR 생성
5. QR 만들기: `My project/Needle/HanshinWebXR` 에서 `node tools/make-qr.mjs <기본주소>` → `D:\UNITY-HANSHIN-PD\QR\<주소>\` 에 층별 PNG + 인쇄용 `print.html` (A4, Ctrl+P)
   - 테스트용(현재): `node tools/make-qr.mjs https://192.168.0.6:3000/` — PC IP가 바뀌면 다시 생성
   - 배포 후: 실제 주소로 한 번 더 실행해서 인쇄

## 5. 남은 일 / 확인 필요

- [ ] **역사 내용 검수**: scenario.json 은 Claude 초안입니다. 통일관 학예 담당·지도교수 확인 필요 (특히 연도, 조선신학교 재학 사실, 인용문).
- [ ] 4층 교수님 포토카드: FBX 준비되면 Scene4에 배치하고 scenario.json 4F에 `relics`/`questions` 추가.
- [x] 쿠오 Idle/Talk/Wave: Mixamo 클립으로 해결 (Animation/Mixamo)
- [ ] 모바일 용량: 5층 16.4MB, 로비 10.5MB (비압축, 재미 동작 추가 후). Production 빌드 시 텍스처·메시 압축 적용 확인.
- [ ] 실제 현장 QR 위치 확정 및 인쇄.

## 6. 저장소 · 배포 (GitHub)

- 코드 백업(비공개): https://github.com/UkalipSloth/hanshin-18gwan-webxr  (`D:/UNITY-HANSHIN-PD` 전체, Library·node_modules·dist·QR 제외)
- 배포(공개, GitHub Pages): https://github.com/UkalipSloth/hanshin-18gwan-xr → **https://ukalipsloth.github.io/hanshin-18gwan-xr/**
- QR(배포 주소): `node tools/make-qr.mjs https://ukalipsloth.github.io/hanshin-18gwan-xr/` → `QR/ukalipsloth.github.io/`
- 다시 배포하는 법:
  1. Unity에서 Export(Alt+B) 후 `My project/Needle/HanshinWebXR` 에서 `npm run build:production`
  2. `git clone https://github.com/UkalipSloth/hanshin-18gwan-xr.git` 한 폴더에 `dist` 안의 내용을 덮어쓰기 (`.nojekyll` 파일은 지우지 말 것)
  3. `git add -A`, `git commit -m "업데이트"`, `git push` → 1~2분 뒤 반영
- 코드 백업: 프로젝트 폴더에서 `git add -A`, `git commit -m "메모"`, `git push`

## 7. 교수설계 · 과정 기록 문서

- [docs/교수설계_근거.md](docs/교수설계_근거.md) — 학습 목표, Gagné 9사태·ARCS 대응, 사전·사후 퀴즈, 효과 측정(설문) 계획
- [docs/개발과정_회고.md](docs/개발과정_회고.md) — 무엇에 집중했고 무엇을 실패했고 무엇을 얻었나
- [docs/생성형AI_활용기록.md](docs/생성형AI_활용기록.md) — AI가 만들고 사람이 검증한 기록 + 체크리스트
- 앱 안: 1단계 시작 시 학습 목표·탐험 전 퀴즈, 5단계 끝에 성찰·탐험 후 퀴즈·결과, 지도 → "🎓 이 탐험의 설계 보기", 설명마다 "📖 출처"
- 설문: `scenario.json → surveyUrl` 에 구글폼 주소를 넣으면 결과 화면에 설문 버튼이 생기고 결과 요약이 자동 복사됨
