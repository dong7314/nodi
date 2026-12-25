import { getStoredUserName } from "../account/profile";

export const HOME_PAGE_TITLE_STORAGE_KEY = "nodi:home-title-v2";

export function getHomePageTitle(userName = getStoredUserName()) {
  return userName === "게스트" ? "내 메모" : `${userName}의 홈`;
}

const noteTime = new Intl.DateTimeFormat("ko-KR", {
  hour: "numeric",
  minute: "2-digit",
});
const noteDate = new Intl.DateTimeFormat("ko-KR", {
  month: "short",
  day: "numeric",
});
const noteFullDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "short" });

export function formatHomePageUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "최근";
  const today = new Date();
  if (date.toDateString() === today.toDateString())
    return noteTime.format(date);
  return date.getFullYear() === today.getFullYear()
    ? noteDate.format(date)
    : noteFullDate.format(date);
}

export function formatHomeMemoDate() {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(new Date());
}
