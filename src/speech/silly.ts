// "아무 말" 버튼이 뽑는 문장들: 잰말, 아재 개그, 폐 없는 목소리의 자기 고백.
// 한글과 문장 부호만 쓴다(발음 규칙이 그대로 읽을 수 있게).
import { L } from "../i18n.ts";

export const SILLY: string[] = L([
  "저는 폐가 없어요. 그래도 월요일엔 한숨이 나와요.",
  "간장 공장 공장장은 강 공장장이고, 된장 공장 공장장은 장 공장장이다.",
  "경찰청 철창살은 외철창살이고, 검찰청 철창살은 쌍철창살이다.",
  "내가 그린 기린 그림은 잘 그린 기린 그림이다.",
  "아아, 마이크 테스트. 하나, 둘, 셋. 마이크는 없지만요.",
  "퇴근하겠습니다. 말리지 마세요.",
  "왕이 넘어지면? 킹콩.",
  "소가 계단을 오르면? 소오름.",
  "세상에서 가장 뜨거운 과일은? 천도복숭아.",
  "오늘 점심 뭐 먹지? 저는 공기만 먹어요.",
  "저는 로봇이 아니에요. 방정식이에요.",
  "혀가 꼬였다고요? 제 혀는 숫자라서 안 꼬여요.",
  "밥은 먹고 다니니? 엄마가 물어보래요.",
  "숨 좀 돌릴게요. 농담이에요. 저는 안 쉬어도 돼요.",
], [
  "I have no lungs. I still sigh on Mondays.",
  "She sells sea shells by the sea shore.",
  "How much wood would a woodchuck chuck if a woodchuck could chuck wood?",
  "Red lorry, yellow lorry, red lorry, yellow lorry.",
  "Proper copper coffee pot. Proper copper coffee pot.",
  "Testing, testing, one, two, three. Is this thing on?",
  "I am clocking out. Please do not stop me.",
  "I have a joke about air, but it is a bit thin.",
  "What is for lunch? I only eat air.",
  "I am not a robot. I am just math.",
  "I have no mouth, no throat, and no lungs. Just a lot of math.",
  "Tongue twisters are easy when your tongue is a number.",
  "Did you eat yet? Your mom wants to know.",
  "Let me catch my breath. Just kidding. I never need to.",
  "I would sing you a song, but I left my lungs at home.",
  "간장 공장 공장장은 강 공장장이고, 된장 공장 공장장은 장 공장장이다.",
  "내가 그린 기린 그림은 잘 그린 기린 그림이다.",
]);

let last = -1;
/** 바로 앞에 뽑은 것과 다른 문장을 하나 뽑는다 */
export function pickSilly(): string {
  let i = Math.floor(Math.random() * SILLY.length);
  if (i === last) i = (i + 1) % SILLY.length;
  last = i;
  return SILLY[i];
}
