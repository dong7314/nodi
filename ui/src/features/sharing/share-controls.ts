import type { SharePermission } from "../../sharing-store";

export const invitePermissionHint = "멤버 권한은 하위 페이지에도 적용돼요.";

export const sharePermissionOptions = [
  { value: "edit", label: "편집 가능" },
  { value: "view", label: "보기 전용" },
] satisfies { value: SharePermission; label: string }[];

export type ShareMutationResult =
  | boolean
  | undefined
  | Promise<boolean | undefined>;
