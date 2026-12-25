import { LayoutTemplate, Trash2, UsersRound } from "lucide-react";
import type { ComponentType } from "react";
import { AssistantMark } from "../../components/ui/assistant-mark";
import type { CollectionSection } from "./workspace-model";

export const collections: Record<
  CollectionSection,
  { label: string; Icon: ComponentType<{ size: number }> }
> = {
  shared: { label: "공유 페이지", Icon: UsersRound },
  presets: { label: "프리셋", Icon: LayoutTemplate },
  assistant: { label: "AI 도구", Icon: AssistantMark },
  trash: { label: "휴지통", Icon: Trash2 },
};
