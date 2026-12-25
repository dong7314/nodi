import {
  DEFAULT_STARTER_PRESETS,
  type StarterPreset,
} from "../../starter-presets";

// Examples stay available even when the user customizes or deletes a starter.
export const builtinPresets: StarterPreset[] = [
  {
    id: "meeting",
    name: "회의록",
    icon: "💬",
    pageTitle: "회의록",
    blocks: [
      { type: "heading", props: { level: 2 }, content: "주요 안건" },
      { type: "bulletListItem", content: "" },
      { type: "heading", props: { level: 2 }, content: "결정 사항" },
      { type: "bulletListItem", content: "" },
      { type: "heading", props: { level: 2 }, content: "다음 할 일" },
      { type: "checkListItem", content: "" },
    ],
  },
  {
    id: "week",
    name: "주간 계획",
    icon: "📅",
    pageTitle: "이번 주 계획",
    blocks: [
      { type: "heading", props: { level: 2 }, content: "이번 주 목표" },
      { type: "paragraph", content: "" },
      { type: "heading", props: { level: 2 }, content: "먼저 할 일" },
      { type: "checkListItem", content: "" },
      { type: "heading", props: { level: 2 }, content: "주요 일정" },
      { type: "bulletListItem", content: "" },
      { type: "heading", props: { level: 2 }, content: "다음 주로 넘길 일" },
      { type: "checkListItem", content: "" },
    ],
  },
  {
    id: "reading",
    name: "독서 노트",
    icon: "📚",
    pageTitle: "독서 기록",
    blocks: [
      { type: "heading", props: { level: 2 }, content: "책 소개" },
      { type: "bulletListItem", content: "제목 " },
      { type: "bulletListItem", content: "저자 " },
      { type: "heading", props: { level: 2 }, content: "기억에 남는 문장" },
      { type: "quote", content: "" },
      { type: "heading", props: { level: 2 }, content: "나의 생각" },
      { type: "paragraph", content: "" },
    ],
  },
  ...DEFAULT_STARTER_PRESETS.filter((preset) => preset.id !== "blank"),
];
