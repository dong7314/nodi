import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { undoHints } from "../../keyboard-shortcuts";

export function PageDeleteConfirm({
  title,
  hasChildren,
  isHome,
  canRestore,
  onCancel,
  onConfirm,
}: {
  title: string;
  hasChildren: boolean;
  isHome: boolean;
  canRestore: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const target = `“${title || "제목 없음"}” 페이지${hasChildren ? "와 모든 하위 페이지" : ""}`;
  const description = isHome
    ? "제목과 본문, 댓글을 지우고 속성을 초기화해요. 휴지통에서는 복원할 수 없어요."
    : !canRestore
      ? `${target}를 옮기면 직접 복원할 수 없어요.`
      : hasChildren
        ? `${target}를 함께 옮겨요. 휴지통에서 각 페이지를 따로 복원할 수 있어요.`
        : `${target}는 휴지통에서 복원할 수 있어요.`;

  return (
    <ConfirmDialog
      ariaLabel={isHome ? "홈 메모 초기화" : "페이지 삭제"}
      title={
        isHome ? "홈 메모를 초기화할까요?" : "페이지를 휴지통으로 옮길까요?"
      }
      description={description}
      confirmLabel={isHome ? "초기화" : "휴지통으로 이동"}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

export function BlockDeleteConfirm({
  count,
  hasComments,
  onCancel,
  onConfirm,
}: {
  count: number;
  hasComments: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const message = hasComments
    ? "블록은 되돌릴 수 있지만 댓글은 복원되지 않아요."
    : "블록을 삭제해도 단축키로 되돌릴 수 있어요.";
  return (
    <ConfirmDialog
      ariaLabel="블록 삭제"
      title={count > 1 ? `블록 ${count}개를 삭제할까요?` : "블록을 삭제할까요?"}
      description={
        <>
          <span>{message}</span>
          <span className="confirm-shortcuts">
            {undoHints.map(({ label, keys }) => (
              <span key={label}>
                {label} <kbd>{keys}</kbd>
              </span>
            ))}
          </span>
        </>
      }
      confirmLabel="삭제"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
