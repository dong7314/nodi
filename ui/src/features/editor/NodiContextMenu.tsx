import {
  Archive,
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Link,
  MessageCircle,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import type { ContextMenuState } from "./selection-model";
import { shortcuts } from "../../keyboard-shortcuts";

export function NodiContextMenu({
  menu,
  isHome,
  archived,
  locked,
  selectedBlockCount,
  commentCount,
  commentsAvailable,
  memberFeaturesAvailable,
  shareAvailable,
  onAddBlock,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onComment,
  onOpenSettings,
  onCopyLink,
  onToggleArchive,
  onExport,
  onDeletePage,
}: {
  menu: ContextMenuState;
  isHome: boolean;
  archived: boolean;
  locked: boolean;
  selectedBlockCount: number;
  commentCount: number;
  commentsAvailable: boolean;
  memberFeaturesAvailable: boolean;
  shareAvailable: boolean;
  onAddBlock: () => void;
  onMoveBlock: (direction: "up" | "down") => void;
  onDuplicateBlock: () => void;
  onDeleteBlock: () => void;
  onComment: () => void;
  onOpenSettings: () => void;
  onCopyLink: () => void;
  onToggleArchive: () => void;
  onExport: () => void;
  onDeletePage: () => void;
}) {
  return (
    <div
      className="nodi-context-menu"
      role="menu"
      aria-label={menu.kind === "block" ? "블록 메뉴" : "페이지 메뉴"}
      style={{ left: menu.x, top: menu.y }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {menu.kind === "block" ? (
        <>
          <span className="context-menu-heading">
            {selectedBlockCount > 1 ? `${selectedBlockCount}개 블록` : "블록"}
          </span>
          {memberFeaturesAvailable && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!commentsAvailable}
                onClick={onComment}
              >
                <MessageCircle size={15} />
                <span>
                  {commentCount > 0 ? `댓글 ${commentCount}개` : "댓글 달기"}
                </span>
              </button>
              <div className="context-menu-divider" />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            onClick={onAddBlock}
          >
            <Plus size={15} /> 아래에 새 블록
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            onClick={() => onMoveBlock("up")}
          >
            <ArrowUp size={15} />
            <span>위로 이동</span>
            <kbd>{shortcuts.moveUp}</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            onClick={() => onMoveBlock("down")}
          >
            <ArrowDown size={15} />
            <span>아래로 이동</span>
            <kbd>{shortcuts.moveDown}</kbd>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={locked}
            onClick={onDuplicateBlock}
          >
            <Copy size={15} />
            <span>
              {selectedBlockCount > 1 ? "선택한 블록 복제" : "블록 복제"}
            </span>
            <kbd>{shortcuts.duplicate}</kbd>
          </button>
          <div className="context-menu-divider" />
          <button
            type="button"
            role="menuitem"
            className="context-menu-danger"
            disabled={locked}
            onClick={onDeleteBlock}
          >
            <Trash2 size={15} />
            <span>
              {selectedBlockCount > 1 ? "선택한 블록 삭제" : "블록 삭제"}
            </span>
            <kbd>{shortcuts.delete}</kbd>
          </button>
        </>
      ) : (
        <>
          <span className="context-menu-heading">페이지</span>
          {memberFeaturesAvailable && (
            <>
              <button type="button" role="menuitem" onClick={onOpenSettings}>
                <Settings2 size={15} /> 페이지 설정
              </button>
              {shareAvailable && (
                <button type="button" role="menuitem" onClick={onCopyLink}>
                  <Link size={15} /> 페이지 링크 복사
                </button>
              )}
              <button type="button" role="menuitem" onClick={onToggleArchive}>
                <Archive size={15} /> {archived ? "페이지 복원" : "페이지 보관"}
              </button>
              <button type="button" role="menuitem" onClick={onExport}>
                <Download size={15} /> JSON 내보내기
              </button>
              <div className="context-menu-divider" />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            className="context-menu-danger"
            onClick={onDeletePage}
          >
            <Trash2 size={15} />
            {isHome ? "홈 메모 초기화" : "페이지 휴지통으로 이동"}
          </button>
        </>
      )}
    </div>
  );
}
