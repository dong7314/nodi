import {
  CalendarDays,
  CircleChevronDown,
  CircleDashed,
  Hash,
  Link2,
  Mail,
  Phone,
  SquareCheck,
  Tags,
  Type,
} from "lucide-react";
import type { ReactNode } from "react";
import type { PropertyType } from "./database-model";

export const propertyTypeOptions: Array<{
  value: PropertyType;
  label: string;
  glyph: ReactNode;
}> = [
  { value: "text", label: "텍스트", glyph: <Type size={14} /> },
  { value: "select", label: "선택", glyph: <CircleChevronDown size={14} /> },
  { value: "multi_select", label: "다중 선택", glyph: <Tags size={14} /> },
  { value: "status", label: "상태", glyph: <CircleDashed size={14} /> },
  { value: "date", label: "날짜", glyph: <CalendarDays size={14} /> },
  { value: "number", label: "숫자", glyph: <Hash size={14} /> },
  { value: "checkbox", label: "체크박스", glyph: <SquareCheck size={14} /> },
  { value: "url", label: "URL", glyph: <Link2 size={14} /> },
  { value: "email", label: "이메일", glyph: <Mail size={14} /> },
  { value: "phone", label: "전화번호", glyph: <Phone size={14} /> },
];
