# 18관의 비밀을 찾아라 — 코드 공개 저장소

한신대학교 18관(장준하통일관)을 무대로 한 교육용 WebXR 역사 추리 게임의 **소스 코드와 설계 문서**입니다.
2026학년도 2학기 PD학기제(장기) 과제 「교수설계 이론과 생성형 AI를 활용한 WebXR 역사 교육 콘텐츠 개발」의 결과물입니다.

- 체험하기: https://ukalipsloth.github.io/hanshin-18gwan-xr/
  - 현장 QR로 들어가도록 만들어져 있어, 주소만 열면 안내 화면이 나옵니다.
- 제작: Unity 6, Needle Engine, TypeScript
- 3D 에셋: Tripo AI(생성형 AI)로 만들고, Mixamo로 리깅·동작 적용

## 폴더 구성

| 폴더 | 내용 |
|---|---|
| `webxr/src/scripts/` | 게임 로직(TypeScript): 단계 흐름, 메인·서브 힌트 트리, 퀴즈·수집, 2D UI, 마스코트 동작 제어, 진행 상태 저장 |
| `webxr/src/data/scenario.json` | 대사, 추리 문제, 학습 목표, 사전·사후 문항, 출처, 교수설계 정보 |
| `webxr/tools/make-qr.mjs` | 현장 QR 인쇄 파일 생성 도구 |
| `unity/Editor/` | Unity 편집기 도구: 장면 자동 생성(`HanshinSceneBuilder.cs`), 동작 리타겟팅(`DanceRetargeter.cs`) |
| `unity/Components.codegen/` | TypeScript 컴포넌트의 Unity 연결 코드(자동 생성) |
| `blender/` | 한고미 v2 리깅 스크립트(Blender) |
| `docs/` | 교수설계 근거, 개발 과정 회고, 생성형 AI 활용 기록, 개발 가이드 |

## 이 저장소에 없는 것

다음 파일은 이용 조건과 저작권 때문에 공개하지 않습니다.

- **Mixamo 동작 원본(FBX)**: Mixamo 이용 약관은 동작 파일을 단독으로 재배포하는 것을 허용하지 않습니다.
- **학교 마스코트 3D 모델과 원본 이미지**: 한신대학교의 저작물입니다.
- **Unity 장면, 재질, 애니메이터 등 에셋 파일**

따라서 이 저장소만으로는 빌드할 수 없습니다. 코드와 설계를 읽기 위한 저장소입니다.
