# 숨 — 공기로 빚은 목소리

**voice.euiyun.com**에 올릴 브라우저 목소리 합성기예요. 녹음한 목소리는 쓰지 않아요. 성대, 목, 입, 코를 물리로 계산해서 소리를 만들어요.

## 기능

- **연주**
  - 모음 지도를 눌러 모음을 내요.
  - 자음 패드는 ㅁㄴㅇㄹㅅㅎ와 예사·거센 파열음이에요.
  - 건반은 화면, 컴퓨터 키보드, Web MIDI를 모두 쓸 수 있어요.
  - 성대와 성도 값은 슬라이더로 조절해요. 후두는 음높이·모음·긴장을 따라 저절로 오르내리고(성도 길이가 끊김 없이 바뀐다), 손으로 더 올리거나 내릴 수도 있어요.
- **말하기**
  - 입력: 한국어(표준발음법 8가지 규칙, 숫자 읽기), 영어, 일본어 가나, IPA.
  - 발음이 어떻게 바뀌는지와 음소 시간표·억양 곡선을 보여 줘요.
  - WAV로 저장하거나 링크로 공유할 수 있어요.
- **노래**: 악보를 적거나 예제 곡을 골라 부르게 해요. 음은 피아노 롤에 표시돼요.
- **배우기**: 성대·포먼트·혀·입술·비음·예사/된/거센·마찰음·몸집·억양을 다루는 9개 강의예요.
- **목소리**: 어른 남성, 어른 여성, 어린이, 속삭임, 거인, 할머니, 로봇의 7가지가 있어요.
- **보기 화면**: 성도 단면(또는 펼친 관), 스펙트럼과 계산한 필터 곡선, 스펙트로그램, 성문 흐름.

## 구조

| 경로 | 내용 |
| --- | --- |
| `src/engine/` | 공기 흐름 모델: 폐와 기관, 압력으로 푸는 성문 흐름, Kelly–Lochbaum 도파관(코·코곁굴 가지, 후두 높이만큼 늘었다 줄었다 하는 아래 인두 관), 좁은 곳의 분사 손실과 난류 소음, 말랑한 벽, 입술·콧구멍 방사 부하. 성도 면적 모델과 같은 물리를 쓴 ABCD 주파수 응답. 소리는 AudioWorklet(`worklet.ts`)에서 계산해요. |
| `src/speech/` | 한국어·영어·가나·IPA를 음소로 바꾸고(G2P), 음소를 시간별 조음 키프레임으로 바꾸는 플래너, 목소리와 노래 데이터 |
| `src/app/` | 화면: 오디오 연결, 캔버스 뷰, 탭, 아이콘(`icons.ts`)과 말풍선·알림(`ui.ts`) |
| `src/components/` | 로고와 아이콘 Astro 컴포넌트 |
| `src/pages/` | `/`(스튜디오), `/how/`(원리와 참고 문헌), 404 |
| `scripts/` | 테스트(`engine`·`physics`·`speech`), 모음 모양 맞추기(`formants.ts`), 오프라인 렌더(`render.ts`), OG 이미지(`og.mjs`) |

## 명령

```sh
npm install
npm run dev        # 개발 서버
npm test           # 엔진·발음 테스트
npm run build      # dist/에 정적 사이트 생성
npm run formants   # 모음 모양을 목표 포먼트에 다시 맞추기(약 10초, vowels.json 갱신)
npm run og         # public/og.png와 apple-touch-icon.png 다시 그리기
npm run deploy     # 테스트 → 빌드 → Cloudflare Workers(정적 자산)로 배포
```

## 배포

- `wrangler.jsonc`가 `dist/`를 Workers 정적 자산으로 올리고, `voice.euiyun.com`을 사용자 지정 도메인으로 연결해요.
- `/sitemap.xml`은 `/sitemap-index.xml`로 301 리다이렉트돼요(`public/_redirects`). `robots.txt`에는 이 주소 한 줄만 있어요.
- 배포한 뒤에는 Google Search Console과 네이버 서치어드바이저에 `https://voice.euiyun.com/sitemap.xml`을 제출해요.
