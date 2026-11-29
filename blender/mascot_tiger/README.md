# 한신대 호랑이 마스코트 3D 리깅·텍스처 작업 기록

> 한신대 WebXR 역사 추리 게임 기획용. Claude 채팅 세션(2026-11-14)에서 진행한 작업의 전체 기록입니다.
> 이 폴더를 게임 프로젝트에 넣고, 프로젝트 `CLAUDE.md`에 `CLAUDE_snippet.md` 내용을 붙여 넣으면 Claude Code가 이 맥락을 이어받습니다.

## 1. 최종 결과물 (`assets/`)

| 파일 | 용도 |
|---|---|
| `Tiger_Rigged.fbx` | **메인 에셋.** 뼈 24개 + 파츠 7개 + 동작 4개(Idle/Wave/Walk/Talk) + 텍스처 내장 |
| `Tiger_Rigged.blend` | Blender 원본. IK·시선 컨트롤러, 관절 제약, 컨트롤 셰이프 포함 |
| `Tiger_ForMixamo.fbx` | 뼈 없는 버전(A포즈). Mixamo 자동 리깅용 |
| `Tiger_BaseColor.png` | 2048×2048 베이스컬러 텍스처 |
| `Tiger_Preview.png` | 4방향 + 동작 미리보기 |
| `Tiger_vs_Reference.png` | 시안 vs 3D 머리 무늬 비교 |
| `Tiger_Split_PoseTest.png` | 파츠 분할 후 포즈 테스트 |
| `reference/tiger_turnaround.png` | 사용자가 준 공식 호랑이 시안(정면/뒷면/측면) |

### 뼈 구조 (Y-forward 반대, -Y가 정면, Z-up, 키 약 1m)
`root → pelvis → spine → chest → neck → head → jaw / ear.L / ear.R`
팔: `chest → upper_arm(어깨) → forearm(팔꿈치) → hand(손목)` 좌우
다리: `pelvis → thigh(골반) → shin(무릎) → foot(발목)` 좌우
꼬리: `pelvis → tail.01 → tail.02 → tail.03`

### 파츠 오브젝트 (v4, 각 파츠는 자기 뼈에만 웨이트)
| 오브젝트 | 뼈 |
|---|---|
| Tiger_Head (얼굴·귀) | head, jaw, ear.L/R, neck |
| Tiger_Body (재킷 몸판) | pelvis, spine, chest, neck |
| Tiger_Arm_L / R | upper_arm, forearm, hand |
| Tiger_Leg_L / R | thigh, shin, foot |
| Tiger_Tail | tail.01~03 |
잘린 단면은 막음(몸통=남색, 나머지=흰색). 팔을 크게 들면 어깨 단면이 보이는 것은 의도된 한계.

### 텍스처 사양 (시안에서 직접 추출한 색)
- 보라 `#7C56D8`, 남색(잉크) `#12114F`, 재킷 남색 `#1E1C52`, 흰색 `#FCFBFF`
- 머리: **정면~옆면 = H(위, 얼굴 쪽 두 갈래 빗 모양) + S(아래 물결)** → "HS"(한신) 의미. **뒷면 = 호랑이 줄무늬 5줄.**
- 얼굴: 이마 소용돌이(고리 포함), 턱 소용돌이, 눈썹 점 2, 세로 타원 눈, 작은 타원 코, 가운데가 솟은 물결 입
- 귀: 안쪽 보라, 귀 둘레는 무늬 없는 흰 띠(얼굴 무늬와 분리)
- 과잠: 남색 몸판, 흰 소매, 흰 바탕 남색 줄 시보리(칼라·소매·밑단), 왼쪽 가슴 흰 H 와펜, 흰 똑딱단추 6개, 안쪽 보라 티셔츠
- 다리 바깥 보라 반점, 손·발 발가락 선, 꼬리 흰/보라 줄무늬

## 2. 진행 과정 (시간순)

1. **곰 모델(첫 번째 zip)** — 손목·팔꿈치·골반·무릎·목·턱·꼬리 리깅, 참고 시안(흰 곰 + 연보라) 색칠, IK 컨트롤러, 샘플 동작 4개.
   - 문제: 15조각 메쉬라 관절이 찢어짐 → 경계 정점 용접(weld) 후 heat 웨이트로 해결.
2. **Mixamo 오류** "unable to map your existing skeleton" — 원인: 커스텀 뼈 이름 + 꼬리·턱·귀 뼈가 있는 FBX 업로드.
   해결: 뼈 없는 메쉬, 팔을 벌린 A포즈 버전(`*_ForMixamo.fbx`) 제공. Mixamo로 바꾸면 꼬리·턱·귀는 독립적으로 움직이지 않음.
3. **두 번째 모델(코트 입은 캐릭터, 두 번째 zip)** — 같은 방식으로 리깅. 꼬리는 3마디. 머리 전체를 강체처럼 묶어 주둥이 왜곡 해결. 임시 쥐 색상으로 칠함.
4. **호랑이로 확정** — 사용자가 시안을 주며 "한신대 마스코트 호랑이"라고 지정 → 과잠·줄무늬로 재채색(v1).
5. **피드백 1**: 얼굴 무늬는 임의가 아니라 *앞=HS 물결, 뒤=호랑이 물결*. 코 없음, 눈 작음, 귀와 얼굴 무늬가 이어짐.
   → 시안 그림을 3D 머리에 직접 투영하는 방식으로 변경, 코·눈·귀 분리 수정(v2).
6. **피드백 2**: 볼부터 옆면까지 이어지는 H(위)·S(아래)를 정확히. → 측면 그림 하나를 단일 소스로 쓰고 정면 시안 기준 각도로 보정, 뒷면은 뒷면 시안 사용(v3). 시안 대조 후 전달.
7. **피드백 3**: 몸과 팔이 붙어 있음 → 파츠 7개로 오브젝트 분할 + 단면 캡 + 파츠별 웨이트(v4, 최종).

## 3. 알려진 한계 / 다음 할 일 후보
- 측면 시안과 정면 시안의 비율 차이 때문에 정측면에서 S 아래 곡선이 시안보다 약간 앞쪽으로 휘어 보임.
- 큰 머리·짧은 팔 체형이라 Mixamo 사람 동작은 팔이 머리를 뚫을 수 있음 → 걷기·뛰기·춤 위주 권장.
- 툰 외곽선은 텍스처가 아닌 셰이더(WebXR에서는 three.js 아웃라인/인버티드 헐)로 처리 필요.
- 공식 브랜드 컬러 코드가 있으면 텍스처 색 교체 필요.
- WebXR 사용 시 GLB 변환 권장(three.js `GLTFLoader`, 애니메이션 4개는 `AnimationMixer`로 재생).

## 4. 재현 방법 (`scripts/`)
Blender Python 모듈(`pip install bpy`, Python 3.11)로 헤드리스 실행.
```
python3 -I scripts/build7.py <원본 tripo fbx> <출력폴더>      # 리깅+웨이트+UV+텍스처+동작+FBX (v3 텍스처)
python3 -I scripts/split.py <출력폴더>/Tiger_Rigged.blend <최종폴더>   # 파츠 7개 분할 (v4)
python3 -I scripts/mixamo_split.py <최종폴더>/Tiger_Rigged.blend <최종폴더>/Tiger_ForMixamo.fbx
python3 -I scripts/verify_fbx.py <fbx> <렌더prefix>            # 재임포트 검증 + 동작 렌더
python3 -I scripts/cmp.py <blend> <prefix>                      # 시안 비교용 머리 렌더
```
- `build7.py`는 `anim_export3.py`를 같은 폴더에서 exec 하므로 작업 폴더를 `scripts/`로 두고 실행.
- `build7.py`의 시안 경로(`/mnt/user-data/uploads/...png`)는 `../reference/tiger_turnaround.png`로 바꿔야 함.
- 원본 메쉬: `source/tripo_tiger_source.fbx`
