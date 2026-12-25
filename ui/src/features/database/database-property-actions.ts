import { makeId, TAG_COLORS } from "../../types";
import { choiceKey } from "../page-settings/property-choices";
import type {
  DatabaseOption,
  DatabaseProperty,
  DatabaseRecord,
  DatabaseState,
  PropertyType,
} from "./database-model";

const statuses = [
  { name: "시작 전", color: "gray" },
  { name: "진행 중", color: "blue" },
  { name: "완료", color: "green" },
] as const;

export function createProperty(
  name: string,
  type: PropertyType,
): DatabaseProperty {
  return {
    id: makeId("property"),
    name,
    type,
    options:
      type === "status"
        ? statuses.map((option) => ({ ...option, id: makeId("option") }))
        : [],
  };
}

type DatabasePropertyActionsOptions = {
  updateDatabase: (updater: (current: DatabaseState) => DatabaseState) => void;
  onNotice: (message: string) => void;
};

export function createDatabasePropertyActions({
  updateDatabase,
  onNotice,
}: DatabasePropertyActionsOptions) {
  const addProperty = (name: string, type: PropertyType) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const property = createProperty(trimmedName, type);
    updateDatabase((current) => ({
      ...current,
      properties: [...current.properties, property],
    }));
    onNotice(`“${property.name}” 속성을 추가했어요`);
    return property;
  };

  const updateProperty = (
    propertyId: string,
    patch: Partial<DatabaseProperty>,
  ) =>
    updateDatabase((current) => ({
      ...current,
      properties: current.properties.map((property) =>
        property.id === propertyId ? { ...property, ...patch } : property,
      ),
    }));

  const removeProperty = (propertyId: string) => {
    updateDatabase((current) => ({
      ...current,
      properties: current.properties.filter(
        (property) => property.id !== propertyId,
      ),
      records: current.records.map((record) => {
        const values = { ...record.values };
        delete values[propertyId];
        return { ...record, values };
      }),
      trash: current.trash.map((record) => {
        const values = { ...record.values };
        delete values[propertyId];
        return { ...record, values };
      }),
      views: current.views.map((view) => {
        const columnWidths = view.columnWidths
          ? { ...view.columnWidths }
          : undefined;
        if (columnWidths) delete columnWidths[propertyId];
        return {
          ...view,
          columnWidths,
          groupPropertyId:
            view.groupPropertyId === propertyId
              ? undefined
              : view.groupPropertyId,
          datePropertyId:
            view.datePropertyId === propertyId
              ? undefined
              : view.datePropertyId,
          timelineContentPropertyId:
            view.timelineContentPropertyId === propertyId
              ? undefined
              : view.timelineContentPropertyId,
          timelineCardContentPropertyId:
            view.timelineCardContentPropertyId === propertyId
              ? undefined
              : view.timelineCardContentPropertyId,
          hiddenPropertyIds: view.hiddenPropertyIds?.filter(
            (id) => id !== propertyId,
          ),
          filter:
            view.filter?.propertyId === propertyId ? undefined : view.filter,
          sort: view.sort?.propertyId === propertyId ? undefined : view.sort,
        };
      }),
    }));
    onNotice("속성을 삭제했어요");
  };

  const choiceActions: DatabaseChoiceActions = {
    add(propertyId, name, recordId) {
      const trimmed = name.trim();
      if (!trimmed) return;
      const id = makeId("option");
      updateDatabase((current) => {
        const field = current.properties.find((item) => item.id === propertyId);
        if (
          !field ||
          !["status", "select", "multi_select"].includes(field.type)
        )
          return current;
        const existing = field.options.find(
          (item) => choiceKey(item.name) === choiceKey(trimmed),
        );
        if (existing && !recordId) return current;
        const option = existing ?? {
          id,
          name: trimmed,
          color: TAG_COLORS[field.options.length % TAG_COLORS.length],
        };
        // Creating and selecting a value is one edit, including for autosave.
        return {
          ...current,
          properties: existing
            ? current.properties
            : current.properties.map((property) =>
                property.id === propertyId
                  ? { ...property, options: [...property.options, option] }
                  : property,
              ),
          records: !recordId
            ? current.records
            : current.records.map((record) =>
                record.id === recordId
                  ? {
                      ...record,
                      values: { ...record.values, [propertyId]: option.id },
                    }
                  : record,
              ),
        };
      });
    },
    edit(propertyId, optionId, changes) {
      updateDatabase((current) =>
        changeOption(current, propertyId, optionId, changes),
      );
    },
    remove(propertyId, optionId) {
      updateDatabase((current) => changeOption(current, propertyId, optionId));
    },
  };

  const addDateProperty = (name: string) => addProperty(name || "날짜", "date");

  return {
    addProperty,
    updateProperty,
    removeProperty,
    choiceActions,
    addDateProperty,
  };
}

type OptionValue = Pick<DatabaseOption, "name" | "color">;

export type DatabaseChoiceActions = {
  add: (propertyId: string, name: string, recordId?: string) => void;
  edit: (propertyId: string, optionId: string, changes: OptionValue) => void;
  remove: (propertyId: string, optionId: string) => void;
};

function changeOption(
  current: DatabaseState,
  propertyId: string,
  optionId: string,
  changes?: OptionValue,
): DatabaseState {
  const field = current.properties.find((item) => item.id === propertyId);
  const option = field?.options.find((item) => item.id === optionId);
  if (!field || !option) return current;
  if (
    changes &&
    (!changes.name.trim() ||
      field.options.some(
        (item) =>
          item.id !== optionId &&
          choiceKey(item.name) === choiceKey(changes.name),
      ))
  )
    return current;
  const options = changes
    ? field.options.map((item) =>
        item.id === optionId ? { ...item, ...changes } : item,
      )
    : field.options.filter((item) => item.id !== optionId);

  // Older single-choice cells may store the label. Resolve them before
  // changing it, without rebinding any other option with a matching ID.
  const multi = field.type === "multi_select";
  const legacyName =
    !multi && !field.options.some((item) => item.id === option.name)
      ? option.name
      : undefined;
  const matches = (value: string) => value === optionId || value === legacyName;
  const updateRecord = (record: DatabaseRecord) => {
    const value = record.values[propertyId];
    if (typeof value !== "string" || !value || (multi && changes))
      return record;
    const next = multi
      ? value
          .split(",")
          .filter((id) => id && id !== optionId)
          .join(",")
      : matches(value)
        ? changes
          ? optionId
          : ""
        : value;
    return next === value
      ? record
      : { ...record, values: { ...record.values, [propertyId]: next } };
  };
  return {
    ...current,
    properties: current.properties.map((property) =>
      property.id === propertyId ? { ...property, options } : property,
    ),
    views: current.views.map((view) => {
      const { filter } = view;
      if (filter?.propertyId !== propertyId || !matches(filter.value))
        return view;
      return {
        ...view,
        filter: changes ? { ...filter, value: optionId } : undefined,
      };
    }),
    records: current.records.map(updateRecord),
    trash: current.trash.map(updateRecord),
  };
}
