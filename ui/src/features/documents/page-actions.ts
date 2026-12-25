import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthDialogMode } from "../../AuthDialog";
import type { LocalAuthUser } from "../../account-store";
import { ROOT_PAGE_ID, type StoredPages } from "../../page-store";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";

type PageActionsOptions = {
  title: string;
  pageSettings: PageSettings;
  editor: NodiEditor;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setRightPanel: Dispatch<SetStateAction<"link" | "draft" | "share" | null>>;
  currentPageIdRef: RefObject<string>;
  pagesRef: RefObject<StoredPages>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  isArchived: boolean;
  authUser: LocalAuthUser | null;
  setAuthDialogMode: Dispatch<SetStateAction<AuthDialogMode | null>>;
  commitPages: (nextPages: StoredPages) => boolean;
};

export function createPageActions({
  title,
  pageSettings,
  editor,
  setNotice,
  setRightPanel,
  currentPageIdRef,
  pagesRef,
  setIsArchived,
  isArchived,
  authUser,
  setAuthDialogMode,
  commitPages,
}: PageActionsOptions) {
  const exportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { title, pageSettings, blocks: editor.document },
          null,
          2,
        ),
      ],
      {
        type: "application/json",
      },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.trim() || "nodi-note"}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("JSON 파일을 내보냈어요");
  };

  const addDraft = (kind: "plan" | "meeting") => {
    if (pageSettings.lockPage) {
      setNotice("페이지 잠금을 해제한 뒤 초안을 추가할 수 있어요");
      return;
    }
    const blocks: PartialBlock[] =
      kind === "plan"
        ? [
            { type: "heading", props: { level: 2 }, content: "다음 행동" },
            {
              type: "checkListItem",
              props: { checked: false },
              content: "가장 중요한 일",
            },
            {
              type: "checkListItem",
              props: { checked: false },
              content: "작게 시작할 일",
            },
          ]
        : [
            { type: "heading", props: { level: 2 }, content: "회의 요약" },
            { type: "bulletListItem", content: "논의한 내용" },
            { type: "heading", props: { level: 2 }, content: "결정 사항" },
            {
              type: "checkListItem",
              props: { checked: false },
              content: "담당자와 기한",
            },
          ];
    const lastBlock = editor.document.at(-1);
    if (lastBlock) editor.insertBlocks(blocks, lastBlock, "after");
    setRightPanel(null);
    setNotice(
      kind === "plan"
        ? "실행 계획 초안을 추가했어요"
        : "회의록 초안을 추가했어요",
    );
  };

  const copyPageLink = async (link: string) => {
    if (currentPageIdRef.current === ROOT_PAGE_ID) {
      setRightPanel(null);
      setNotice("개인 홈은 외부에 공유할 수 없어요");
      return false;
    }
    try {
      await navigator.clipboard.writeText(link);
      setNotice("이 페이지의 링크를 복사했어요");
      return true;
    } catch {
      setNotice("링크를 복사하지 못했어요. 주소를 직접 복사해 주세요.");
      return false;
    }
  };

  const toggleArchive = () => {
    setIsArchived((archived) => !archived);
    setNotice(
      isArchived
        ? "페이지를 보관함에서 복원했어요"
        : "페이지를 보관함으로 옮겼어요",
    );
  };

  const toggleFavorite = () => {
    if (!authUser) {
      setAuthDialogMode("login");
      return;
    }
    const pageId = currentPageIdRef.current;
    if (pageId === ROOT_PAGE_ID) {
      setNotice("개인 홈은 즐겨찾기 대상에 포함되지 않아요");
      return;
    }
    const page = pagesRef.current[pageId];
    if (!page) return;
    const favoritedAt = page.favoritedAt ? null : new Date().toISOString();
    commitPages({
      ...pagesRef.current,
      [pageId]: {
        ...page,
        favoritedAt,
      },
    });
    setNotice(
      favoritedAt ? "즐겨찾기에 추가했어요" : "즐겨찾기에서 제거했어요",
    );
  };

  return {
    exportJson,
    addDraft,
    copyPageLink,
    toggleArchive,
    toggleFavorite,
  };
}
