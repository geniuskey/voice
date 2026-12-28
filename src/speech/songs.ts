// 노래: 저작권이 끝난(공유 저작물) 실제 노래들. 가락·가사 모두 원곡 그대로이고,
// 출처 악보가 있는 곡은 위키백과 악보(LilyPond)에서 음과 길이를 옮겼다.
// 가사의 '-'는 앞 음절을 다음 음표로 늘이기(멜리스마).
import type { Note } from "./planner.ts";
import type { Seg } from "./phones.ts";
import { parseText } from "./text.ts";
import { tidy } from "./tidy.ts";
import { L } from "../i18n.ts";

export interface Song {
  id: string; title: string; bpm: number; notes: string; lyrics: string; credit: string;
  /** 돌림노래로 부를 수 있는 곡이면 두 번째 목소리가 늦게 들어가는 박 수 */
  canon?: number;
}

export const SONGS: Song[] = [
  {
    id: "arirang", title: L("아리랑", "Arirang (아리랑)"), bpm: 140,
    credit: L("경기 민요 · 작자 미상(공유 저작물). 악보: 위키백과", "Gyeonggi folk song · traditional, public domain. Score: Wikipedia"),
    notes: "C4:2.5 D4:0.5 C4 D4:0.5 F4:2.5 G4:0.5 F4 G4:0.5 A4:1.5 G4:0.5 A4:0.5 G4:0.5 F4 D4:0.5 C4:2.5 D4:0.5 C4:0.5 D4:0.5 R:0.5 F4:2.5 G4:0.5 F4 G4:0.5 A4 G4:0.5 F4 D4:0.5 C4 D4:0.5 F4:2.5 G4:0.5 F4:1.5 F4:3 R:1.5 C5:3 C5:1.5 C5:1.5 A4:1.5 G4:1.5 A4:1.5 G4 A4:0.5 F4 D4:0.5 C4:2.5 D4:0.5 C4:0.5 D4:0.5 R:0.5 F4:2.5 G4:0.5 F4 G4:0.5 A4 G4:0.5 F4 D4:0.5 C4 D4:0.5 F4:2.5 G4:0.5 F4:1.5 F4:3 R:1.5",
    lyrics: "아리랑- 아리랑- 아라--리-요--- 아리랑- 고-개-로- 넘어간다 나를 버리고 가시는 님-은--- 십 리도- 못- 가-서- 발병 난다",
  },
  {
    id: "miryang", title: L("밀양 아리랑", "Miryang Arirang (밀양 아리랑)"), bpm: 150,
    credit: L("경상도 민요 · 작자 미상(공유 저작물). 악보: 한국어 위키백과", "Gyeongsang folk song · traditional, public domain. Score: Korean Wikipedia"),
    notes: "D5:0.5 D5 C5:0.5 D5:0.5 C5:0.5 A4:1.5 D5:0.5 D5 C5:0.5 D5:0.5 C5:0.5 A4:1.5 D5:1.5 C5:0.5 D5:0.5 C5:0.5 A4:0.5 G4:0.5 A4:0.5 C5:2 D5:0.5 C5:0.5 A4:1.5 A4:0.5 A4 G4 F4:0.5 D4:0.5 F4 A4:0.5 A4 G4 C5:0.5 A4 G4:0.5 F4:1.5 F4:0.5 G4:0.5 F4:0.5 D4:0.5 C4:0.5 A3:0.5 D4:2.5 F4:0.5 D4:1.5 D4 A3:0.5 D4 F4:0.5 D4:1.5 D4 A3:0.5 D4 F4:0.5 D4:1.5 D5:0.5 D5 C5:0.5 D5:0.5 C5:0.5 A4:0.5 G4:0.5 A4:0.5 C5:2 D5:0.5 C5:0.5 A4:1.5 A4:1.5 G4 F4:0.5 D4:0.5 F4 A4:1.5 G4 C5:0.5 A4 G4:0.5 F4:1.5 F4:0.5 G4:0.5 F4:0.5 D4:0.5 C4:0.5 A3:0.5 D4:2.5 F4:0.5 D4:1.5",
    lyrics: "날 좀 보--소 날 좀 보--소 날 좀-- 보--소--- 동지 섣달-- 꽃 본 듯이-- 날 좀-- 보--소-- 아리 아리랑 쓰리 쓰리랑 아라리-가 났--네--- 아리랑-- 고개-로- 날 넘-겨주--소--",
  },
  {
    id: "doraji", title: L("도라지 타령", "Doraji, the bellflower song (도라지 타령)"), bpm: 165,
    credit: L("경기 민요 · 작자 미상(공유 저작물). 악보: 한국어 위키백과", "Gyeonggi folk song · traditional, public domain. Score: Korean Wikipedia"),
    notes: "A4:1.5 A4:1.5 A4:1.5 A4:2.5 G4:0.5 F4:1.5 C5:3 D5 C5:0.5 A4:2.5 G4:0.5 F4:1.5 G4 A4:0.5 A4:3 G4 A4:0.5 G4 F4:0.5 D4:0.5 C4 D4:1.5 F4:2.5 D4:0.5 C4:3 R:1.5 A4:1.5 A4:3 A4:2.5 G4:0.5 F4:1.5 C5:3 D5 C5:0.5 A4:2.5 G4:0.5 F4:1.5 G4 A4:0.5 A4:1.5 A4:1.5 G4 A4:0.5 G4 F4:0.5 D4:0.5 C4 D4:1.5 F4:2.5 D4:0.5 C4:3 R:1.5 D4:1.5 D4 F4:0.5 C4:1.5 D4:1.5 D4 F4:0.5 C4:1.5 F4:1.5 F4:2.5 G4:0.5 F4:3 G4:1.5 A4:1.5 A4:1.5 A4:1.5 A4:2.5 G4:0.5 F4:1.5 C5 C5:0.5 C5:1.5 D5 C5:0.5 A4:2.5 G4:0.5 F4:1.5 G4 A4:0.5 A4:1.5 A4:1.5 G4 A4:0.5 G4 F4:0.5 D4:0.5 C4 D4:1.5 F4:1.5 D4:1.5 C4:3 R:1.5",
    lyrics: "도라지 도라지 백도-라-지 심-심산-천-에- 백도라지 한두 뿌리만 캐어-도-- 대바구니 철-철-철- 다 넘는다 에헤-요 에헤-요 에헤-요- 에야라 난-다 지화자-- 좋-다 얼-씨구 좋-구-나- 내 사랑아",
  },
  {
    id: "birthday", title: L("생일 축하합니다", "Happy Birthday (생일 축하합니다)"), bpm: 96,
    credit: L("밀드레드·패티 힐 가락(1893, 공유 저작물) · 널리 불리는 우리말 가사", "Tune by Mildred and Patty Hill (1893, public domain) · the Korean words everyone sings"),
    notes: "G4:0.75 G4:0.25 A4 G4 C5 B4 B4 | G4:0.75 G4:0.25 A4 G4 D5 C5 C5 | G4:0.75 G4:0.25 G5 E5 C5 B4 A4:2 | F5:0.75 F5:0.25 E5 C5 D5 C5 C5:2",
    lyrics: "생일 축하합니다 생일 축하합니다 사랑하는 친구의 생일 축하합니다",
  },
  {
    id: "nabiya", title: L("나비야", "Nabiya, the butterfly song (나비야)"), bpm: 116,
    credit: L("독일 민요 가락(Hänschen klein, 19세기, 공유 저작물) · 널리 불리는 우리말 가사", "German folk tune (Hänschen klein, 19th century, public domain) · the Korean words everyone sings"),
    notes: "G4 E4 E4:2 | F4 D4 D4:2 | C4 D4 E4 F4 | G4 G4 G4:2 | G4 E4 E4 E4 | F4 D4 D4:2 | C4 E4 G4 G4 | E4 E4 E4:2 | D4 D4 D4 D4 | D4 E4 F4:2 | E4 E4 E4 E4 | E4 F4 G4:2 | G4 E4 E4:2 | F4 D4 D4:2 | C4 E4 G4 G4 | C4 C4 C4:2",
    lyrics: "나비야 나비야 이리 날아 오너라 노랑나비 흰나비 춤을 추며 오너라 봄바람에 꽃잎도 방긋방긋 웃으며 참새도 짹짹짹 노래하며 춤춘다",
  },
  {
    id: "sakura", title: L("さくら さくら", "Sakura Sakura (さくら さくら)"), bpm: 84,
    credit: L("일본 전래 동요(에도 시대, 공유 저작물)", "Traditional Japanese song (Edo period, public domain)"),
    notes: "A4 A4 B4:2 | A4 A4 B4:2 | A4 B4 C5 B4 | A4 B4:0.5 A4:0.5 F4:2 | E4 C4 E4 F4 | E4 E4:0.5 C4:0.5 B3:2 | A4 B4 C5 B4 | A4 B4:0.5 A4:0.5 F4:2 | E4 C4 E4 F4 | E4 E4:0.5 C4:0.5 B3:2 | A4 A4 B4:2 | A4 A4 B4:2 | E4 F4 B4:0.5 A4:0.5 F4 | E4:4",
    lyrics: "さくら さくら やよいのそら-は みわたすかぎ-り かすみかくも-か においぞいず-る いざや いざや みにゆ-かん-",
  },
  {
    id: "twinkle", title: "Twinkle, Twinkle, Little Star", bpm: 100,
    credit: L("프랑스 민요 가락 · 제인 테일러 시(1806, 공유 저작물). 악보: 위키백과", "French folk tune · poem by Jane Taylor (1806, public domain). Score: Wikipedia"),
    notes: "C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2",
    lyrics: "Twinkle, twinkle, little star, how I wonder what you are! Up above the world so high, like a diamond in the sky. Twinkle, twinkle, little star, how I wonder what you are!",
  },
  {
    id: "mary", title: "Mary Had a Little Lamb", bpm: 108,
    credit: L("로웰 메이슨 가락 · 세라 J. 헤일 시(1830, 공유 저작물)", "Tune by Lowell Mason · poem by Sarah J. Hale (1830, public domain)"),
    notes: "E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 | E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4",
    lyrics: "Mary had a little lamb, little lamb, little lamb, Mary had a little lamb, its fleece was white as snow.",
  },
  {
    id: "london", title: "London Bridge Is Falling Down", bpm: 112,
    credit: L("영국 전래 동요(공유 저작물)", "Traditional English nursery rhyme (public domain)"),
    notes: "G4:1.5 A4:0.5 G4 F4 | E4 F4 G4:2 | D4 E4 F4:2 | E4 F4 G4:2 | G4:1.5 A4:0.5 G4 F4 | E4 F4 G4:2 | D4:2 G4:2 | E4 C4:3",
    lyrics: "London Bridge is falling down, falling down, falling down. London Bridge is falling down, my fair lady.",
  },
  {
    id: "macdonald", title: "Old MacDonald Had a Farm", bpm: 120,
    credit: L("미국 전래 동요(1917년 채록, 공유 저작물)", "Traditional American song (in print by 1917, public domain)"),
    notes: "G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:3 D4 | G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:3 D4:0.5 D4:0.5 | G4 G4 G4 D4:0.5 D4:0.5 | G4 G4 G4:2 | G4:0.5 G4:0.5 G4 G4:0.5 G4:0.5 G4 | G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4 G4 | G4 G4 G4 D4 | E4 E4 D4:2 | B4 B4 A4 A4 | G4:4",
    lyrics: "Old MacDonald had a farm, ee eye ee eye oh. And on his farm he had a cow, ee eye ee eye oh. With a moo moo here and a moo moo there, here a moo, there a moo, everywhere a moo moo. Old MacDonald had a farm, ee eye ee eye oh.",
  },
  {
    id: "yankee", title: "Yankee Doodle", bpm: 120,
    credit: L("미국 전래 가락과 가사(18세기, 공유 저작물)", "Traditional American tune and words (18th century, public domain)"),
    notes: "C4 C4 D4 E4 | C4 E4 D4 G3 | C4 C4 D4 E4 | C4:2 B3:2 | C4 C4 D4 E4 | F4 E4 D4 C4 | B3 G3 A3 B3 | C4:2 C4:2",
    lyrics: "Yankee Doodle went to town a riding on a pony, stuck a feather in his cap and called it macaroni.",
  },
  {
    id: "jacques", title: "Are You Sleeping (Frère Jacques)", bpm: 112, canon: 8,
    credit: L("프랑스 전래 동요(18세기) · 영어 가사(19세기), 공유 저작물 · 두 마디 뒤 돌림노래", "Traditional French song (18th century) · English words (19th century), public domain · round, second voice two bars later"),
    notes: "C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4:2 | E4 F4 G4:2 | G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 | G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 | C4 G3 C4:2 | C4 G3 C4:2",
    lyrics: "Are you sleeping, are you sleeping, Brother John, Brother John? Morning bells are ringing, morning bells are ringing. Ding, dang, dong. Ding, dang, dong.",
  },
  {
    // 6/8 박자라 한 박을 8분음표로 센다
    id: "rowboat", title: "Row, Row, Row Your Boat", bpm: 180, canon: 12,
    credit: L("미국 전래 동요(1852, 공유 저작물) · 두 마디 뒤 돌림노래", "Traditional American song (1852, public domain) · round, second voice two bars later"),
    notes: "C4:3 C4:3 | C4:2 D4:1 E4:3 | E4:2 D4:1 E4:2 F4:1 | G4:6 | C5:1 C5:1 C5:1 G4:1 G4:1 G4:1 | E4:1 E4:1 E4:1 C4:1 C4:1 C4:1 | G4:2 F4:1 E4:2 D4:1 | C4:6",
    lyrics: "Row, row, row your boat, gently down the stream. Merrily, merrily, merrily, merrily, life is but a dream.",
  },
  {
    id: "joyful", title: L("Joyful, Joyful (환희의 송가)", "Joyful, Joyful (Ode to Joy)"), bpm: 112,
    credit: L("베토벤 교향곡 9번 가락(1824) · 헨리 밴다이크 시(1907, 공유 저작물)", "Tune from Beethoven's Ninth Symphony (1824) · poem by Henry van Dyke (1907, public domain)"),
    notes: "E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2 | D4 D4 E4 C4 | D4 E4:0.5 F4:0.5 E4 C4 | D4 E4:0.5 F4:0.5 E4 D4 | C4 D4 G3:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2",
    lyrics: "Joyful, joyful, we adore thee, God of glory, Lord of love; hearts unfold like flowers before thee, opening to the sun above. Melt the clouds of sin and- sadness; drive the- dark of doubt away; giver of immortal gladness, fill us with the light of day!",
  },
  {
    id: "silent", title: "Silent Night", bpm: 80,
    credit: L("프란츠 그루버 가락·요제프 모어 시(1818) · 존 F. 영 영역(1859), 공유 저작물. 악보: 위키백과", "Tune by Franz Gruber, poem by Joseph Mohr (1818) · English by John F. Young (1859), public domain. Score: Wikipedia"),
    notes: "G4:0.75 A4:0.25 G4:0.5 E4:1.5 G4:0.75 A4:0.25 G4:0.5 E4:1.5 D5 D5:0.5 B4:1.5 C5 C5:0.5 G4:1.5 A4 A4:0.5 C5:0.75 B4:0.25 A4:0.5 G4:0.75 A4:0.25 G4:0.5 E4:1.5 A4 A4:0.5 C5:0.75 B4:0.25 A4:0.5 G4:0.75 A4:0.25 G4:0.5 E4:1.5 D5 D5:0.5 F5:0.75 D5:0.25 B4:0.5 C5:1.5 E5 R:0.5 C5:0.75 G4:0.25 E4:0.5 G4:0.75 F4:0.25 D4:0.5 C4:2.5 R:0.5",
    lyrics: "Silent- night, holy- night, all is calm, all is bright, round yon virgin- mother and child, holy infant so tender and mild, sleep in heavenly peace-, sleep- in heavenly peace",
  },
  {
    id: "jingle", title: "Jingle Bells", bpm: 132,
    credit: L("제임스 로드 피어폰트 작사·작곡(1857, 공유 저작물) · 후렴", "Words and music by James Lord Pierpont (1857, public domain) · chorus"),
    notes: "E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 | E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4",
    lyrics: "Jingle bells, jingle bells, jingle all the way. Oh what fun it is to ride in a one horse open sleigh, hey! Jingle bells, jingle bells, jingle all the way. Oh what fun it is to ride in a one horse open sleigh.",
  },
  {
    // 3/4 박자, 못갖춘마디로 시작한다
    id: "merry", title: "We Wish You a Merry Christmas", bpm: 138,
    credit: L("영국 전래 캐럴(공유 저작물)", "Traditional English carol (public domain)"),
    notes: "D4 | G4 G4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4 E4 E4 | A4 A4:0.5 B4:0.5 A4:0.5 G4:0.5 | F#4 D4 D4 | B4 B4:0.5 C5:0.5 B4:0.5 A4:0.5 | G4 E4 D4:0.5 D4:0.5 | E4 A4 F#4 | G4:2",
    lyrics: "We wish you a merry Christmas, we wish you a merry Christmas, we wish you a merry Christmas and a happy new year.",
  },
  {
    id: "amazing", title: "Amazing Grace", bpm: 100,
    credit: L("미국 민요 가락(New Britain) · 존 뉴턴 시(1779, 공유 저작물). 악보: 위키백과", "American folk tune (New Britain) · poem by John Newton (1779, public domain). Score: Wikipedia"),
    notes: "D4 G4:2 B4:0.5 G4:0.5 B4:2 A4 G4:2 E4 D4:2 D4 G4:2 B4:0.5 G4:0.5 B4:2 A4 D5:2 B4 D5:1.5 B4:0.5 D5:0.5 B4:0.5 G4:2 D4 E4:1.5 G4:0.5 G4:0.5 E4:0.5 D4:2 D4 G4:2 B4:0.5 G4:0.5 B4:2 A4 G4:3",
    lyrics: "Amazing- grace, how sweet the sound that saved a- wretch like me. I once- was- lost, but now- am- found, was blind, but- now I see.",
  },
  {
    id: "auld", title: "Auld Lang Syne", bpm: 96,
    credit: L("스코틀랜드 민요 가락 · 로버트 번스 시(1788, 공유 저작물). 악보: 위키백과", "Scottish folk tune · poem by Robert Burns (1788, public domain). Score: Wikipedia"),
    notes: "C4 F4:1.5 F4:0.5 F4 A4 G4:1.5 F4:0.5 G4 A4 F4:1.5 F4:0.5 A4 C5 D5:3 D5 C5:1.5 A4:0.5 A4 F4 G4:1.5 F4:0.5 G4 A4 F4:1.5 D4:0.5 D4 C4 F4:3 D5 C5:1.5 A4:0.5 A4 F4 G4:1.5 F4:0.5 G4 D5 C5:1.5 A4:0.5 A4 C5 D5:3 D5 C5:1.5 A4:0.5 A4 F4 G4:1.5 F4:0.5 G4 A4 F4:1.5 D4:0.5 D4 C4 F4:3",
    lyrics: "Should auld acquaintance be forgot, and never brought to mind? Should auld acquaintance be forgot, and auld- lang- syne? For auld- lang- syne, my jo, for auld- lang- syne, we'll tak a cup o kindness yet, for auld- lang- syne.",
  },
];

const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d)(?::(\d+(?:\.\d*)?|\.\d+))?$/, REST_RE = /^[Rr](?::(\d+(?:\.\d*)?|\.\d+))?$/;
/** 부를 수 있는 음(C1–C7)과 한 음의 길이(박)의 끝. 벗어나면 잘못 적은 것으로 본다 */
const MIDI_LOW = 24, MIDI_HIGH = 96, BEATS_MAX = 64;
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4 D#4:2 R:0.5 | …" → 음표 목록. 읽지 못한 낱말은 errors에 모은다 */
export function parseNotes(src: string): { notes: Note[]; errors: string[] } {
  const notes: Note[] = [];
  const errors: string[] = [];
  for (const tok of src.split(/[\s|]+/).filter(Boolean)) {
    const rest = tok.match(REST_RE), m = rest ? null : tok.match(NOTE_RE);
    const len = rest?.[1] ?? m?.[4], beats = len === undefined ? 1 : +len;
    const midi = m ? 12 * (+m[3] + 1) + PC[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) : null;
    if ((!rest && !m) || !(beats > 0 && beats <= BEATS_MAX) || (midi !== null && (midi < MIDI_LOW || midi > MIDI_HIGH))) { errors.push(tok); continue; }
    notes.push({ midi, beats });
  }
  return { notes, errors };
}

/**
 * 가사를 음표 단위로: 한글은 한 글자, 가나는 한 박(작은 글자·ん·っ은 앞 글자에 붙고 ー는 따로), '-'는 앞 모음 늘이기.
 * 영어 낱말은 소리 나는 음절마다 한 칸이고, 낱말은 첫 칸에만 적는다. 숫자와 약자는 부르는 말로 풀어 센다(3월 → 삼·월).
 */
export function lyricUnits(src: string): string[] {
  const out: string[] = [];
  for (const [m] of tidy(src.replace(/-/g, HOLD)).matchAll(UNIT)) {
    if (m === HOLD) { out.push("-"); continue; }
    const n = /[A-Za-z]/.test(m) ? syllablesOf(m) : 1;
    for (let i = 0; i < n; i++) out.push(i ? "" : m.replace(/·/g, ""));
  }
  return out;
}
const HOLD = "\uE000"; // 늘임표 '-'가 숫자 앞의 빼기나 이음표로 읽히지 않게 잠시 바꿔 둔다
const UNIT = /\uE000|[가-힣ㄱ-ㅎ]|['’]*[A-Za-z][A-Za-z'’·]*|ー|[ぁ-ゖァ-ヶ][ゃゅょャュョぁぃぅぇぉァィゥェォんンっッ]*/g;

/** 가사를 음절마다의 음소 묶음으로(lyricUnits의 칸과 같은 순서). '-'는 음절이 아니라 앞 모음을 끄는 표시라 뺀다 */
export function lyricGroups(lyrics: string): Seg[][] {
  const groups: Seg[][] = [];
  for (const p of parseText(lyrics.replace(/-/g, " "), "text", true).phrases) {
    const bySyl = new Map<number, Seg[]>();
    for (const s of p.segs) {
      let g = bySyl.get(s.syl);
      if (!g) { bySyl.set(s.syl, (g = [])); groups.push(g); }
      g.push(s);
    }
  }
  return groups;
}

const sylCache = new Map<string, number>();
/** 낱말 하나가 몇 음절로 소리 나는지 */
function syllablesOf(word: string) {
  let n = sylCache.get(word);
  if (n === undefined) {
    n = Math.max(1, parseText(word).phrases.reduce((a, p) => a + p.syllables, 0));
    sylCache.set(word, n);
  }
  return n;
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SOLFA = L(["도", "도#", "레", "레#", "미", "파", "파#", "솔", "솔#", "라", "라#", "시"], ["do", "do#", "re", "re#", "mi", "fa", "fa#", "sol", "sol#", "la", "la#", "ti"]);
export const noteName = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const solfa = (midi: number) => SOLFA[((midi % 12) + 12) % 12];
export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
