import { RotateCcw, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import type { DatabaseProperty, DatabaseRecord } from "./database-model";
import { recordLabel } from "./database-view";

export function DatabaseTrash({
  records,
  properties,
  disabled,
  onRestore,
}: {
  records: DatabaseRecord[];
  properties: DatabaseProperty[];
  disabled: boolean;
  onRestore: (recordId: string) => void;
}) {
  return (
    <div className="database-trash">
      <div>
        <Trash2 size={15} />
        <strong>휴지통</strong>
        <span>{records.length}</span>
      </div>
      <ul>
        {records.map((record, index) => (
          <li key={record.id}>
            <span>{recordLabel(record, properties, index)}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRestore(record.id)}
            >
              <RotateCcw size={14} /> 복원
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecordDeleteConfirm({
  recordName,
  onCancel,
  onConfirm,
}: {
  recordName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      ariaLabel="데이터베이스 항목 삭제"
      title="이 항목을 휴지통으로 옮길까요?"
      description={`“${recordName}” 항목은 데이터베이스 휴지통에서 복원할 수 있어요.`}
      confirmLabel="휴지통으로 이동"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

export function DatabaseDeleteConfirm({
  databaseName,
  onCancel,
  onConfirm,
}: {
  databaseName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      ariaLabel="데이터베이스 삭제"
      title="데이터베이스를 삭제할까요?"
      description={`“${databaseName || "새 데이터베이스"}”에 있는 모든 항목도 함께 삭제돼요.`}
      confirmLabel="삭제"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
