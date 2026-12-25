import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Type,
} from "lucide-react";

export type BlockSelectionActionMenu = "transform" | "color" | "more";

export type BlockColorName =
  | "default"
  | "gray"
  | "slate"
  | "brown"
  | "red"
  | "rose"
  | "orange"
  | "yellow"
  | "lime"
  | "green"
  | "teal"
  | "blue"
  | "indigo"
  | "purple"
  | "pink";

export const BLOCK_TRANSFORM_OPTIONS = [
  { key: "paragraph", label: "텍스트", type: "paragraph", icon: Type },
  {
    key: "heading-1",
    label: "제목 1",
    type: "heading",
    props: { level: 1, isToggleable: false },
    icon: Heading1,
  },
  {
    key: "heading-2",
    label: "제목 2",
    type: "heading",
    props: { level: 2, isToggleable: false },
    icon: Heading2,
  },
  {
    key: "heading-3",
    label: "제목 3",
    type: "heading",
    props: { level: 3, isToggleable: false },
    icon: Heading3,
  },
  {
    key: "bulletListItem",
    label: "글머리 기호 목록",
    type: "bulletListItem",
    icon: List,
  },
  {
    key: "numberedListItem",
    label: "번호 매기기 목록",
    type: "numberedListItem",
    icon: ListOrdered,
  },
  {
    key: "checkListItem",
    label: "할 일 목록",
    type: "checkListItem",
    icon: ListChecks,
  },
  { key: "quote", label: "인용", type: "quote", icon: Quote },
  { key: "codeBlock", label: "코드", type: "codeBlock", icon: Code2 },
] as const;

export const BLOCK_COLOR_OPTIONS: readonly {
  value: BlockColorName;
  label: string;
}[] = [
  { value: "default", label: "기본" },
  { value: "gray", label: "회색" },
  { value: "slate", label: "슬레이트" },
  { value: "brown", label: "갈색" },
  { value: "red", label: "빨강" },
  { value: "rose", label: "로즈" },
  { value: "orange", label: "주황" },
  { value: "yellow", label: "노랑" },
  { value: "lime", label: "라임" },
  { value: "green", label: "초록" },
  { value: "teal", label: "청록" },
  { value: "blue", label: "파랑" },
  { value: "indigo", label: "인디고" },
  { value: "purple", label: "보라" },
  { value: "pink", label: "분홍" },
];

export const CONVERTIBLE_BLOCK_TYPES = new Set(
  BLOCK_TRANSFORM_OPTIONS.map((option) => option.type),
);

export function getBlockPreview(block: unknown) {
  const collectText = (value: unknown): string => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map(collectText).join("");
    if (!value || typeof value !== "object") return "";
    const candidate = value as {
      text?: unknown;
      content?: unknown;
      type?: unknown;
    };
    if (typeof candidate.text === "string") return candidate.text;
    return collectText(candidate.content);
  };
  const candidate = block as
    | { content?: unknown; type?: string }
    | null
    | undefined;
  const preview = collectText(candidate?.content).replace(/\s+/g, " ").trim();
  if (preview) return preview.slice(0, 120);
  const fallbackByType: Record<string, string> = {
    bulletListItem: "글머리 기호 목록",
    numberedListItem: "번호 매기기 목록",
    checkListItem: "할 일",
    heading: "제목",
    codeBlock: "코드",
    image: "이미지",
    file: "파일",
    database: "데이터베이스",
    childPage: "하위 페이지",
  };
  return fallbackByType[candidate?.type ?? ""] ?? "빈 블록";
}

export type ContextMenuState =
  | { kind: "page"; x: number; y: number }
  | { kind: "block"; x: number; y: number; blockId: string };

export type BlockSelectionMarquee = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type BlockDropIndicator = {
  left: number;
  top: number;
  width: number;
  nested?: boolean;
};

export type BlockDragState = {
  pointerId: number;
  blockIds: string[];
  startX: number;
  startY: number;
  dragging: boolean;
  dropTarget: {
    blockId: string;
    placement: "before" | "after" | "nested";
  } | null;
};
export type MarginSelectionState = { pointerId: number; anchorId: string };
export type MarqueeSelectionState = {
  pointerId: number;
  startX: number;
  startY: number;
  startContentY: number;
  lastClientX: number;
  lastClientY: number;
  dragging: boolean;
  clickedBlockId: string | null;
  initialBlockIds: string[];
  additiveSelection: boolean;
  preserveClick: boolean;
  spansEditorWidth: boolean;
};
