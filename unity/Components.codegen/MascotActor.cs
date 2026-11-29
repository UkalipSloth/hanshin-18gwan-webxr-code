// NEEDLE_CODEGEN_START
// auto generated code - do not edit directly

#pragma warning disable

namespace Needle.Typescript.GeneratedComponents
{
	public partial class MascotActor : UnityEngine.MonoBehaviour
	{
		public string @mascotName = "";
		public string @color = "#2e57c9";
		[UnityEngine.Tooltip("씬 시작 시 바로 보이지 않고 appear() 호출 때 등장")]
		public bool @hiddenOnStart = true;
		[UnityEngine.Tooltip("카메라(사용자) 쪽을 바라보게")]
		public bool @faceCamera = true;
		[UnityEngine.Tooltip("모델 정면 보정 (도) - 등을 보이면 180")]
		public float @yawOffset = 0f;
		public UnityEngine.Transform @visual;
		[UnityEngine.Tooltip("대표 춤 상태 이름 (Animator 상태)")]
		public string @danceState = "Dance_Silly";
		[UnityEngine.Tooltip("Idle 클립이 정지 자세인 모델(쿠오)은 코드로 숨쉬기/말하기 흔들림 유지")]
		public bool @proceduralIdle = false;
		[UnityEngine.Tooltip("터치하면 춤추기")]
		public bool @danceOnTap = true;
		[UnityEngine.Tooltip("가만히 있을 때 무작위로 재생할 재미 동작 상태들 (Animator 상태 이름)")]
		public string[] @funStates;
		[UnityEngine.Tooltip("funStates 각각의 길이(초)")]
		public float[] @funSeconds;
		[UnityEngine.Tooltip("재미 동작 사이 대기 시간 범위(초)")]
		public float @funMinGap = 2.5f;
		public float @funMaxGap = 6f;
		[UnityEngine.Tooltip("무대 위를 돌아다님")]
		public bool @wander = false;
		[UnityEngine.Tooltip("처음 위치에서 돌아다닐 반경 (부모 기준 로컬 단위)")]
		public float @wanderRadius = 0.35f;
		[UnityEngine.Tooltip("이동 속도 (로컬 단위/초)")]
		public float @moveSpeed = 0.22f;
		[UnityEngine.Tooltip("이동하면서 재생할 Animator 상태들 (Move_*)")]
		public string[] @moveStates;
		public void Awake() {}
		public void Start() {}
		public void react(string @state, object @seconds, object @fade) {}
		public void hold(bool @on, object @state) {}
		public void appear() {}
		public void talk(bool @on) {}
		public void celebrate() {}
		public void dance(string @state, object @seconds) {}
		public void onPointerClick(object @_args) {}
		public void play(string @state, object @fade) {}
		public void Update() {}
	}
}

// NEEDLE_CODEGEN_END