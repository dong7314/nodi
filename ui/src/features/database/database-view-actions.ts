import { makeId } from "../../types";
import { createProperty } from "./database-property-actions";
import {
  viewNames,
  type DatabaseState,
  type DatabaseView,
  type ViewType,
} from "./database-model";

type DatabaseViewActionsOptions = {
  database: DatabaseState;
  updateDatabase: (updater: (current: DatabaseState) => DatabaseState) => void;
  onNotice: (message: string) => void;
};

export function createDatabaseViewActions({
  database,
  updateDatabase,
  onNotice,
}: DatabaseViewActionsOptions) {
  const addView = (type: ViewType) => {
    const baseName = viewNames[type];
    let name: string = baseName;
    for (let i = 2; database.views.some((view) => view.name === name); i++)
      name = `${baseName} ${i}`;
    const view: DatabaseView = {
      id: makeId("view"),
      name,
      type,
    };
    const initialProperties =
      !database.views.length &&
      !database.properties.length &&
      !database.records.length &&
      !database.trash.length
        ? [
            createProperty("이름", "text"),
            createProperty("상태", "status"),
            createProperty("날짜", "date"),
          ]
        : undefined;
    updateDatabase((current) => ({
      ...current,
      // Only initialize a completely new sheet. Restoring a deleted view must not change its data.
      properties:
        initialProperties && !current.properties.length
          ? initialProperties
          : current.properties,
      views: [...current.views, view],
      activeViewId: view.id,
    }));
  };

  const updateView = (viewId: string, patch: Partial<DatabaseView>) =>
    updateDatabase((current) => ({
      ...current,
      views: current.views.map((view) =>
        view.id === viewId ? { ...view, ...patch } : view,
      ),
    }));

  const duplicateView = (viewId: string) => {
    updateDatabase((current) => {
      const source = current.views.find((view) => view.id === viewId);
      if (!source) return current;
      const duplicate: DatabaseView = {
        ...source,
        id: makeId("view"),
        name: `${source.name} 복사본`,
        columnWidths: source.columnWidths
          ? { ...source.columnWidths }
          : undefined,
        hiddenPropertyIds: source.hiddenPropertyIds
          ? [...source.hiddenPropertyIds]
          : undefined,
        filter: source.filter ? { ...source.filter } : undefined,
        sort: source.sort ? { ...source.sort } : undefined,
      };
      return {
        ...current,
        views: [...current.views, duplicate],
        activeViewId: duplicate.id,
      };
    });
    onNotice("보기를 복제했어요");
  };

  const deleteView = (viewId: string) => {
    updateDatabase((current) => {
      const views = current.views.filter((view) => view.id !== viewId);
      return {
        ...current,
        views,
        activeViewId:
          current.activeViewId === viewId
            ? (views[0]?.id ?? null)
            : current.activeViewId,
      };
    });
    onNotice("보기를 삭제했어요");
  };

  return {
    addView,
    updateView,
    duplicateView,
    deleteView,
  };
}
