import type { Dispatch, SetStateAction } from "react";
import { makeId } from "../../types";
import type {
  CellValue,
  DatabaseRecord,
  DatabaseState,
} from "./database-model";

type DatabaseRecordActionsOptions = {
  updateDatabase: (updater: (current: DatabaseState) => DatabaseState) => void;
  onNotice: (message: string) => void;
  pendingDeletion: DatabaseRecord | null;
  setPendingDeletion: Dispatch<SetStateAction<DatabaseRecord | null>>;
};

export function createDatabaseRecordActions({
  updateDatabase,
  onNotice,
  pendingDeletion,
  setPendingDeletion,
}: DatabaseRecordActionsOptions) {
  const addRecord = (values: DatabaseRecord["values"] = {}) => {
    const record: DatabaseRecord = { id: makeId("record"), values };
    updateDatabase((current) => ({
      ...current,
      records: [...current.records, record],
    }));
    onNotice("새 항목을 추가했어요");
  };

  const updateValues = (recordId: string, patch: DatabaseRecord["values"]) =>
    updateDatabase((current) => ({
      ...current,
      records: current.records.map((record) =>
        record.id === recordId
          ? { ...record, values: { ...record.values, ...patch } }
          : record,
      ),
    }));

  const updateRecord = (
    recordId: string,
    propertyId: string,
    value: CellValue,
  ) => updateValues(recordId, { [propertyId]: value });

  const duplicateRecord = (record: DatabaseRecord) => {
    updateDatabase((current) => ({
      ...current,
      records: [
        ...current.records,
        { id: makeId("record"), values: { ...record.values } },
      ],
    }));
    onNotice("항목을 복제했어요");
  };

  const moveToTrash = () => {
    if (!pendingDeletion) return;
    updateDatabase((current) => {
      const latest = current.records.find(
        (record) => record.id === pendingDeletion.id,
      );
      if (!latest) return current;
      return {
        ...current,
        records: current.records.filter((record) => record.id !== latest.id),
        trash: [...current.trash, latest],
      };
    });
    setPendingDeletion(null);
    onNotice("항목을 휴지통으로 옮겼어요");
  };

  const restoreRecord = (recordId: string) => {
    updateDatabase((current) => {
      const record = current.trash.find((item) => item.id === recordId);
      return record
        ? {
            ...current,
            records: [...current.records, record],
            trash: current.trash.filter((item) => item.id !== recordId),
          }
        : current;
    });
    onNotice("항목을 복원했어요");
  };

  return {
    addRecord,
    updateRecord,
    updateValues,
    duplicateRecord,
    moveToTrash,
    restoreRecord,
  };
}
