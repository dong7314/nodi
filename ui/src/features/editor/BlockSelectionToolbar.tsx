import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  CopyPlus,
  Ellipsis,
  MessageCircle,
  Palette,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { isComposingKey } from "../../ime";
import { shortcuts } from "../../keyboard-shortcuts";
import { BlockSelectionMenu } from "./BlockSelectionMenu";
import {
  blockTypeLabel,
  navigate,
  useToolbarShortcut,
} from "./toolbar-navigation";
import type { BlockSelectionController } from "./useBlockSelection";

type Props = {
  selection: BlockSelectionController;
  editorContext: HTMLElement | null;
  onDelete: (ids: string[]) => void;
  onComment?: (id: string) => void;
  canComment: boolean;
  commentCount: number;
};

export function BlockSelectionToolbar({
  selection,
  editorContext,
  onDelete,
  onComment,
  canComment,
  commentCount,
}: Props) {
  const toolbar = useToolbarShortcut(editorContext);
  const {
    liveSelectedBlockIds: ids,
    selectedTransformKey,
    canTransformSelectedBlocks,
    canColorSelectedBlocks,
  } = selection;
  const more = useRef<HTMLButtonElement>(null);
  const { blockSelectionActionMenu, setBlockSelectionActionMenu } = selection;
  // A sidebar resize can hide the overflow trigger without a window resize.
  useEffect(() => {
    const trigger = more.current;
    if (blockSelectionActionMenu !== "more" || !trigger) return;
    const observer = new ResizeObserver(() => {
      if (!trigger.getClientRects().length) {
        setBlockSelectionActionMenu((menu) => (menu === "more" ? null : menu));
      }
    });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [blockSelectionActionMenu, setBlockSelectionActionMenu]);
  const count = ids.length;
  const actions = [
    {
      label: "위로 이동",
      keys: shortcuts.moveUp,
      icon: ArrowUp,
      run: () => selection.moveSelectedBlocks("up"),
    },
    {
      label: "아래로 이동",
      keys: shortcuts.moveDown,
      icon: ArrowDown,
      run: () => selection.moveSelectedBlocks("down"),
    },
    {
      label: "복사",
      keys: shortcuts.copy,
      icon: Copy,
      run: selection.copySelectedBlocks,
    },
    {
      label: "복제",
      keys: shortcuts.duplicate,
      icon: CopyPlus,
      run: () => selection.duplicateBlocks(ids),
    },
    {
      label: "삭제",
      keys: shortcuts.delete,
      icon: Trash2,
      run: () => onDelete(ids),
      danger: true,
    },
  ];
  const actionButtons = (inMenu: boolean) =>
    actions.map(({ label, keys, icon: Icon, run, danger }) => (
      <button
        key={label}
        type="button"
        role={inMenu ? "menuitem" : undefined}
        aria-haspopup={danger ? "dialog" : undefined}
        className={danger ? "is-danger" : undefined}
        aria-label={`선택한 블록 ${label}`}
        data-nodi-tooltip={inMenu ? undefined : `${label} (${keys})`}
        onClick={() => {
          setBlockSelectionActionMenu(null);
          run();
        }}
      >
        <Icon size={16} aria-hidden />
        {inMenu && label}
      </button>
    ));

  return (
    <div
      ref={toolbar}
      className="writing-toolbar block-toolbar"
      role="toolbar"
      aria-label={`${count}개 블록 선택됨`}
      aria-keyshortcuts="Alt+F10"
      onMouseDown={(event) => {
        if (
          event.button === 0 &&
          event.currentTarget.contains(event.target as Node)
        )
          event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (
          !event.currentTarget.contains(event.target as Node) ||
          isComposingKey(event.nativeEvent)
        )
          return;
        if (event.key === "Escape" && !blockSelectionActionMenu) {
          event.preventDefault();
          event.stopPropagation();
          selection.dismissBlockSelection();
        } else navigate(event);
      }}
    >
      <span className="block-count" aria-live="polite">
        {count}개 선택
      </span>
      <span className="writing-divider" aria-hidden />
      <BlockSelectionMenu
        selection={selection}
        editorContext={editorContext}
        kind="transform"
        trigger={
          <button
            className="writing-kind"
            type="button"
            aria-label="선택한 블록 전환"
            data-nodi-tooltip={
              canTransformSelectedBlocks
                ? "블록 전환"
                : "텍스트 블록에서 전환 가능"
            }
            disabled={!canTransformSelectedBlocks}
          >
            {selectedTransformKey && canTransformSelectedBlocks
              ? blockTypeLabel(selectedTransformKey)
              : "전환"}
            <ChevronDown size={14} aria-hidden />
          </button>
        }
      />
      <BlockSelectionMenu
        selection={selection}
        editorContext={editorContext}
        kind="color"
        trigger={
          <button
            type="button"
            aria-label="선택한 블록 색상 변경"
            data-nodi-tooltip="글자 및 배경 색상"
            disabled={!canColorSelectedBlocks}
          >
            <Palette size={16} aria-hidden />
          </button>
        }
      />
      {onComment && (
        <button
          className="block-comment-action"
          type="button"
          aria-label={
            commentCount > 0
              ? `댓글 ${commentCount}개 열기`
              : "블록에 댓글 달기"
          }
          data-nodi-tooltip={
            count !== 1
              ? "블록 하나에만 댓글을 달 수 있어요"
              : canComment
                ? "블록 댓글"
                : "페이지를 공유하면 댓글을 작성할 수 있어요"
          }
          disabled={count !== 1}
          onClick={() => onComment(ids[0])}
        >
          <MessageCircle size={16} aria-hidden />
          {commentCount > 0 && (
            <span>{commentCount > 99 ? "99+" : commentCount}</span>
          )}
        </button>
      )}
      <span className="block-actions">
        <span className="writing-divider" aria-hidden />
        {actionButtons(false)}
      </span>
      <BlockSelectionMenu
        selection={selection}
        editorContext={editorContext}
        kind="more"
        trigger={
          <button
            type="button"
            ref={more}
            className="block-more"
            aria-label="블록 작업 더보기"
          >
            <Ellipsis size={18} aria-hidden />
          </button>
        }
      >
        {actionButtons(true)}
      </BlockSelectionMenu>
      <span className="writing-divider" aria-hidden />
      <button
        type="button"
        aria-label="블록 선택 해제"
        data-nodi-tooltip="선택 해제 (Esc)"
        onClick={selection.dismissBlockSelection}
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
