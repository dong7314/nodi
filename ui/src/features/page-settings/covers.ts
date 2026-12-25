import type { CSSProperties } from "react";

export const photos = {
  "calm-sail": "수평선",
  "calm-lake": "새벽 호수",
  "calm-hills": "산자락",
  "calm-pane": "오후의 햇살",
  "calm-curtain": "얇은 커튼",
  "calm-grass": "들풀",
  "calm-blush": "살구빛 하늘",
  "calm-clouds": "구름 위",
  "calm-sky": "옅은 하늘",
  "calm-tree": "눈밭의 나무",
  "calm-mist": "숲 안개",
  "calm-snow": "첫눈",
  "calm-tide": "고요한 바다",
  "calm-light": "물빛",
  "calm-ripple": "잔물결",
  "soft-arch": "하얀 곡선",
  "soft-wall": "빛이 닿은 벽",
  "soft-palm": "야자 잎 그림자",
  "soft-petal": "분홍 꽃잎",
  "soft-blossom": "하얀 벚꽃",
  "soft-leaf": "잎새",
  "soft-wheat": "밀 이삭",
  "soft-range": "겹겹이 쌓인 산",
  "soft-shore": "작은 해변",
  "soft-rain": "창가의 빗방울",
  "soft-lake": "저녁 호수",
  "soft-moon": "달이 뜬 밤",
  "calm-sand": "하얀 모래",
  "calm-meadow": "비 온 뒤",
  "calm-dusk": "해 질 녘",
  mist: "물안개",
  dune: "모래 언덕",
  meadow: "아침 들판",
  beach: "바다",
  forest: "안개 숲",
  dusk: "저녁 하늘",
} as const;

// Older pages still resolve their original cover even after the gallery changes.
const savedPhotos = {
  ...photos,
  stacks: "도서관",
  tulips: "튤립",
  island: "산토리니",
  polar: "오로라",
  stars: "은하수",
  metropolis: "뉴욕의 저녁",
  cactus: "사막의 선인장",
  canyon: "붉은 협곡",
  facade: "유리 빌딩",
  curve: "건축의 곡선",
  geometry: "빛과 그림자",
  lanterns: "골목 산책",
  sakura: "벚꽃길",
  fuji: "후지산",
  cafe: "커피 한 잔",
  library: "창가의 서재",
  vinyl: "턴테이블",
  ridge: "산등성이",
  alps: "설산",
  city: "도시의 밤",
  bay: "모래사장",
  coast: "해안선",
  night: "짙은 파도",
  field: "초원",
} as const;

export const colors = {
  ivory: ["아이보리", "#f5f1e7"],
  butter: ["버터", "#f6e8bf"],
  shell: ["조개껍질", "#f3dcda"],
  wisteria: ["등나무꽃", "#e6e0f2"],
  frost: ["서리", "#dcebf5"],
  sprout: ["새싹", "#e0ead5"],
  foam: ["바다 거품", "#d5ede8"],
  pearl: ["진주", "#e3e6ea"],

  linen: ["리넨", "#e7dfd1"],
  peach: ["살구", "#edc5a6"],
  rose: ["장미", "#dfb4b9"],
  lilac: ["라일락", "#c9c5e5"],
  sky: ["하늘", "#b4d1eb"],
  sage: ["세이지", "#a6c5b3"],
  mint: ["애플민트", "#93c9c8"],
  silver: ["은빛", "#b9c1cd"],

  sand: ["모래", "#c2ab92"],
  apricot: ["황토", "#d29868"],
  clay: ["말린 장미", "#bc7e81"],
  lavender: ["라벤더", "#9992bf"],
  cornflower: ["수레국화", "#779ac7"],
  olive: ["올리브", "#8b9f75"],
  lagoon: ["라군", "#609fa8"],
  stone: ["돌빛", "#828d9b"],

  cocoa: ["코코아", "#705849"],
  brick: ["벽돌", "#995e48"],
  burgundy: ["버건디", "#813f54"],
  plum: ["자두", "#594968"],
  slate: ["남색", "#374663"],
  pine: ["소나무", "#355849"],
  teal: ["청록", "#427475"],
  charcoal: ["차콜", "#34383e"],
} as const;

export const illustrations = {
  "still-summer": "여름 하늘",
  "still-tide": "푸른 새벽",
  "still-blossom": "봄날의 꽃잎",
  "still-sail": "아침 돛단배",
  "still-hill": "바람 언덕",
  "still-glow": "저녁 구름",
  "still-windmill": "금빛 풍차",
  "still-window": "창가의 바람",
  "still-rail": "호숫가 기차",
  "still-snow": "겨울 달빛",
  "still-lotus": "연꽃 연못",
  "still-beacon": "노을빛 등대",
  "still-dunes": "모래와 파도",
  "still-rain": "비 오는 오후",
  "still-aurora": "북녘의 오로라",
  "still-orbit": "초승달과 별똥별",
} as const;

const savedIllustrations = {
  ...illustrations,
  "art-harbor": "지중해 마을",
  "art-midnight": "도시의 불빛",
  "art-orbit": "별의 궤도",
  "art-ink": "먹빛 산수",
  "art-bloom": "꽃의 정원",
  "art-reading": "오후의 독서",
  "art-atelier": "아틀리에",
  "art-koi": "연못의 잉어",
  "art-orchard": "레몬 나무",
  "art-waves": "쪽빛 물결",
  "art-snow": "눈 내리는 숲",
  "art-balloon": "열기구 여행",
  aurora: "숲",
  sunset: "노을",
  ocean: "바다",
  paper: "들판",
} as const;

export type CoverTheme =
  | "none"
  | keyof typeof savedPhotos
  | keyof typeof colors
  | keyof typeof savedIllustrations;

export function isPhotoCover(key: CoverTheme) {
  return Object.hasOwn(savedPhotos, key);
}

export function isAnimatedCover(key: CoverTheme) {
  return Object.hasOwn(illustrations, key);
}

export function coverLabel(key: CoverTheme): string {
  if (isPhotoCover(key)) return savedPhotos[key as keyof typeof savedPhotos];
  if (Object.hasOwn(colors, key)) return colors[key as keyof typeof colors][0];
  if (Object.hasOwn(savedIllustrations, key))
    return (
      savedIllustrations[key as keyof typeof savedIllustrations] + " 일러스트"
    );
  return "커버 없음";
}

// Only use known local assets, even for a page opened via a public link.
export function coverSource(
  key: CoverTheme,
  thumbnail: boolean,
  motion = false,
) {
  if (isPhotoCover(key))
    return `/covers/${thumbnail ? "thumbs/" : ""}${key}.webp`;
  if (Object.hasOwn(savedIllustrations, key)) {
    // Keep the static thumbnail independent of the banner's animation clock.
    const play = !thumbnail && motion && isAnimatedCover(key);
    return `/covers/${key}.svg${play ? "?motion#play" : ""}`;
  }
}

export function coverStyle(
  key: CoverTheme,
  thumbnail = false,
  position?: number,
  motion = false,
): CSSProperties | undefined {
  if (Object.hasOwn(colors, key))
    return { backgroundColor: colors[key as keyof typeof colors][1] };
  const source = coverSource(key, thumbnail, motion);
  if (!source) return;
  return {
    backgroundImage: `url("${source}")`,
    backgroundPosition:
      isPhotoCover(key) && typeof position === "number"
        ? `center ${Math.min(100, Math.max(0, position))}%`
        : undefined,
  };
}
