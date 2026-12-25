import { Trash2 } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { NodiApiError } from "../../api-client";
import { Input } from "../../components/ui/input";
import { workspaceApi } from "../../server-api";
import { enqueueDatabaseSync, useDatabaseSync } from "../../use-database-sync";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import {
  INLINE_DATABASE_REALTIME_EVENT,
  type DatabaseRecord,
  type DatabaseState,
} from "./database-model";
import { createDatabasePropertyActions } from "./database-property-actions";
import { createDatabaseRecordActions } from "./database-record-actions";
import { loadDatabase } from "./database-storage";
import { beginningOfWeek, recordLabel, recordsForView } from "./database-view";
import { createDatabaseViewActions } from "./database-view-actions";
import { DatabaseConditions, getAppliedFilter } from "./DatabaseConditions";
import { DatabaseConflictPanel } from "./DatabaseConflictPanel";
import {
  DatabasePopoverContext,
  pointIsInsideElement,
} from "./DatabasePopoverContext";
import { InlineDatabaseSyncContext } from "./DatabaseSyncContext";
import { DatabaseBoard } from "./DatabaseBoard";
import { DatabaseCalendar } from "./DatabaseCalendar";
import { DatabaseRecordDialog } from "./DatabaseRecordDialog";
import { DatabaseTable } from "./DatabaseTable";
import { DatabaseTimeline } from "./DatabaseTimeline";
import { DatabaseDeleteConfirm, RecordDeleteConfirm } from "./DatabaseTrash";
import { BlankDatabase, DatabaseViewTabs } from "./DatabaseViewTabs";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";

export function InlineDatabase({
  databaseId,
  locked: editorLocked,
  onNotice,
  onRemove,
}: {
  databaseId: string;
  locked: boolean;
  onNotice: (message: string) => void;
  onRemove: () => void;
}) {
  const elementRef = useRef<HTMLElement>(null);
  const serverSync = useContext(InlineDatabaseSyncContext);
  const [database, setDatabase] = useState<DatabaseState>(
    () => serverSync.initialStates?.[databaseId] ?? loadDatabase(databaseId),
  );
  const [inspectionViewId, setInspectionViewId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    id?: string;
    initial: DatabaseRecord["values"];
  } | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<DatabaseRecord | null>(
    null,
  );
  const [pendingDatabaseRemoval, setPendingDatabaseRemoval] = useState(false);
  const [timelineStart, setTimelineStart] = useState(() =>
    beginningOfWeek(new Date()),
  );
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [searchQueries, setSearchQueries] = useState<Record<string, string>>(
    {},
  );
  const sync = useDatabaseSync({
    databaseId,
    database,
    onLoad: setDatabase,
    onNotice,
    enabled: serverSync.enabled,
    pageId: serverSync.pageId,
    readOnly: editorLocked || Boolean(serverSync.readOnly),
    realtimeEvent: INLINE_DATABASE_REALTIME_EVENT,
    elementRef,
  });
  const flushDatabase = sync.flush;
  const locked =
    editorLocked ||
    Boolean(serverSync.readOnly) ||
    sync.loading ||
    Boolean(sync.conflict);

  useEffect(() => {
    if (serverSync.enabled) return;
    const initialState = serverSync.initialStates?.[databaseId];
    if (initialState) setDatabase(initialState);
  }, [databaseId, serverSync.enabled, serverSync.initialStates]);

  useEffect(() => {
    if (!locked) {
      setInspectionViewId(null);
      return;
    }
    setOpenPopoverId(null);
    setPendingDeletion(null);
    setPendingDatabaseRemoval(false);
  }, [locked]);

  useEffect(() => {
    if (!openPopoverId) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const nestedSelectOpen = document.querySelector(
        '.shadcn-select-content[data-state="open"]',
      );
      if (nestedSelectOpen) {
        const parentPopovers = document.querySelectorAll(
          '.database-rule-popover[data-state="open"], .database-settings-popover[data-state="open"]',
        );
        if (
          Array.from(parentPopovers).some((popover) =>
            pointIsInsideElement(popover, event.clientX, event.clientY),
          )
        )
          return;
      }
      if (target.closest("[data-radix-popper-content-wrapper]")) return;
      if (
        target.closest(
          ".add-view-trigger, .database-toolbar-icon, .db-tool, .database-add-property-trigger, .database-property-heading, .db-choice, .database-multi-select-trigger, .record-actions-trigger",
        )
      )
        return;
      setOpenPopoverId(null);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer, true);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer, true);
  }, [openPopoverId]);

  const activeView =
    (locked
      ? database.views.find((view) => view.id === inspectionViewId)
      : undefined) ??
    database.views.find((view) => view.id === database.activeViewId) ??
    database.views[0];
  const updateDatabase = (
    updater: (current: DatabaseState) => DatabaseState,
  ) => {
    if (locked) return;
    setDatabase(updater);
  };

  const { addView, updateView, duplicateView, deleteView } =
    createDatabaseViewActions({
      database,
      updateDatabase,
      onNotice,
    });

  const {
    addProperty,
    updateProperty,
    removeProperty,
    choiceActions,
    addDateProperty,
  } = createDatabasePropertyActions({
    updateDatabase,
    onNotice,
  });

  const {
    addRecord,
    updateRecord,
    updateValues,
    duplicateRecord,
    moveToTrash,
    restoreRecord,
  } = createDatabaseRecordActions({
    updateDatabase,
    onNotice,
    pendingDeletion,
    setPendingDeletion,
  });
  const activeSearchQuery = activeView
    ? (searchQueries[activeView.id] ?? "")
    : "";
  const { search: debouncedSearch } = useDebouncedSearch(
    activeSearchQuery,
    activeView?.id,
  );
  const search = debouncedSearch.trim();
  const appliedFilter =
    activeView && getAppliedFilter(activeView, database.properties);
  const isFiltered = Boolean(search || appliedFilter);
  const visibleProperties = activeView
    ? database.properties.filter(
        (property) => !activeView.hiddenPropertyIds?.includes(property.id),
      )
    : database.properties;
  const visibleRecords = useMemo(
    () =>
      activeView
        ? recordsForView(
            database.records,
            database.properties,
            activeView,
            search,
          )
        : database.records,
    [database.records, database.properties, activeView, search],
  );

  const detailRecord = detail?.id
    ? database.records.find((record) => record.id === detail.id)
    : undefined;
  useEffect(() => {
    if (detail?.id && !detailRecord) setDetail(null);
  }, [detail?.id, detailRecord]);
  const openRecord = (id: string) => {
    setOpenPopoverId(null);
    setDetail({ id, initial: {} });
  };
  const createRecord = (initial: DatabaseRecord["values"]) => {
    if (locked) return;
    setOpenPopoverId(null);
    const rule = appliedFilter?.filter;
    const property = appliedFilter?.field;
    const canPrefill =
      property &&
      (property.type === "text" ||
        (property.type === "checkbox" &&
          ["true", "false"].includes(rule?.value ?? "")) ||
        (["status", "select", "multi_select"].includes(property.type) &&
          property.options.some((option) => option.id === rule?.value)));
    if (
      canPrefill &&
      rule?.operator === "equals" &&
      rule.value &&
      !(rule.propertyId in initial)
    ) {
      const value =
        property.type === "checkbox" ? rule.value === "true" : rule.value;
      setDetail({ initial: { ...initial, [property.id]: value } });
    } else setDetail({ initial });
  };
  const changeSearch = (query: string) =>
    setSearchQueries((current) => ({ ...current, [activeView.id]: query }));
  const visualViewProps = {
    view: activeView,
    records: visibleRecords,
    properties: database.properties,
    disabled: locked,
    onUpdateRecord: updateRecord,
    onOpenRecord: openRecord,
    onChangeView: (patch: Partial<typeof activeView>) =>
      updateView(activeView.id, patch),
  };

  return (
    <DatabasePopoverContext.Provider
      value={{ openPopoverId, setOpenPopoverId }}
    >
      <section
        ref={elementRef}
        className="inline-database database-block"
        data-nodi-block-selection-ignore="true"
        aria-label={`${database.name} 데이터베이스`}
        contentEditable={false}
        onMouseMove={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onMouseUp={(event) => event.stopPropagation()}
      >
        <header className="database-block-head">
          <div>
            <Input
              appearance="inline"
              aria-label="데이터베이스 이름"
              disabled={locked}
              value={database.name}
              placeholder="데이터베이스 이름"
              onChange={(event) =>
                updateDatabase((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
            />
            {activeView && (
              <span
                className="db-count"
                aria-label={`항목 ${visibleRecords.length}개`}
              >
                {visibleRecords.length}
                {isFiltered && ` / ${database.records.length}`}
              </span>
            )}
          </div>
          {!locked && (
            <button
              type="button"
              className="db-remove"
              aria-label="데이터베이스 삭제"
              data-nodi-tooltip="데이터베이스 삭제"
              onClick={() => setPendingDatabaseRemoval(true)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </header>

        {sync.error && (
          <p className="database-sync-status" role="status">
            표를 서버에 저장하지 못했어요.{" "}
            <button type="button" onClick={sync.retry}>
              다시 시도
            </button>
          </p>
        )}
        {sync.conflict && (
          <DatabaseConflictPanel
            key={sync.conflict.remote.revision}
            items={sync.conflict.items}
            database={sync.conflict.local}
            disabled={editorLocked || Boolean(serverSync.readOnly)}
            onResolve={sync.resolve}
          />
        )}
        {activeView && (
          <div className="db-view-bar">
            <DatabaseViewTabs
              views={database.views}
              activeViewId={activeView.id}
              disabled={locked}
              onSelect={(viewId) => {
                if (viewId === activeView.id) return;
                setOpenPopoverId(null);
                if (locked) setInspectionViewId(viewId);
                else
                  updateDatabase((current) => ({
                    ...current,
                    activeViewId: viewId,
                  }));
              }}
              onRename={(viewId, name) => updateView(viewId, { name })}
              onAddView={addView}
            />
            <DatabaseViewToolbar
              key={activeView.id}
              view={activeView}
              properties={database.properties}
              trash={database.trash}
              disabled={locked}
              searchQuery={activeSearchQuery}
              appliedSearch={search}
              resultCount={visibleRecords.length}
              onSearchQueryChange={changeSearch}
              onAddRecord={() => createRecord({})}
              onAddDateProperty={addDateProperty}
              onUpdateView={(patch) => updateView(activeView.id, patch)}
              onDuplicateView={() => duplicateView(activeView.id)}
              onDeleteView={() => deleteView(activeView.id)}
              onRestoreRecord={restoreRecord}
            />
          </div>
        )}
        {!activeView ? (
          sync.loading ? (
            <div
              className="db-loading"
              role="status"
              aria-label="데이터베이스 불러오는 중"
            />
          ) : (
            <BlankDatabase disabled={locked} onAddView={addView} />
          )
        ) : (
          <>
            <DatabaseConditions
              view={activeView}
              properties={database.properties}
              disabled={locked}
              search={search}
              onClearSearch={() => changeSearch("")}
              onUpdateView={visualViewProps.onChangeView}
            />
            {activeView.type === "table" ? (
              <DatabaseTable
                key={activeView.id}
                allRecords={database.records}
                records={visibleRecords}
                properties={visibleProperties}
                disabled={locked}
                hasHiddenProperties={
                  (activeView.hiddenPropertyIds?.length ?? 0) > 0
                }
                isFiltered={isFiltered}
                columnWidths={activeView.columnWidths ?? {}}
                onColumnWidthsChange={(columnWidths) =>
                  updateView(activeView.id, { columnWidths })
                }
                onOpenRecord={openRecord}
                onAddRecord={() => createRecord({})}
                onAddProperty={addProperty}
                onUpdateProperty={updateProperty}
                onRemoveProperty={removeProperty}
                choiceActions={choiceActions}
                onUpdate={updateRecord}
                onDuplicate={duplicateRecord}
                onDelete={setPendingDeletion}
              />
            ) : activeView.type === "board" ? (
              <DatabaseBoard
                key={activeView.id}
                {...visualViewProps}
                allRecords={database.records}
                onCreateRecord={createRecord}
                onAddStatusProperty={() => {
                  const property = addProperty("상태", "status");
                  if (property)
                    updateView(activeView.id, { groupPropertyId: property.id });
                }}
              />
            ) : activeView.type === "calendar" ? (
              <DatabaseCalendar
                {...visualViewProps}
                onAddDateProperty={addDateProperty}
                onCreateRecord={createRecord}
              />
            ) : (
              <DatabaseTimeline
                key={activeView.id}
                {...visualViewProps}
                start={timelineStart}
                onAddDateProperty={addDateProperty}
                onPrevious={(days) =>
                  setTimelineStart(
                    (date) =>
                      new Date(
                        date.getFullYear(),
                        date.getMonth(),
                        date.getDate() - days,
                      ),
                  )
                }
                onNext={(days) =>
                  setTimelineStart(
                    (date) =>
                      new Date(
                        date.getFullYear(),
                        date.getMonth(),
                        date.getDate() + days,
                      ),
                  )
                }
                onToday={() => setTimelineStart(beginningOfWeek(new Date()))}
              />
            )}
          </>
        )}
        {detail && (!detail.id || detailRecord) && (
          <DatabaseRecordDialog
            key={detail.id ?? "new"}
            record={detailRecord}
            initial={detail.initial}
            properties={database.properties}
            databaseName={database.name}
            disabled={locked}
            onClose={() => setDetail(null)}
            onSave={(values) =>
              detail.id ? updateValues(detail.id, values) : addRecord(values)
            }
            onDuplicate={duplicateRecord}
            onDelete={setPendingDeletion}
          />
        )}
        {pendingDeletion && (
          <RecordDeleteConfirm
            recordName={recordLabel(
              pendingDeletion,
              database.properties,
              Math.max(
                0,
                database.records.findIndex(
                  (record) => record.id === pendingDeletion.id,
                ),
              ),
            )}
            onCancel={() => setPendingDeletion(null)}
            onConfirm={moveToTrash}
          />
        )}
        {pendingDatabaseRemoval && (
          <DatabaseDeleteConfirm
            databaseName={database.name}
            onCancel={() => setPendingDatabaseRemoval(false)}
            onConfirm={() => {
              if (serverSync.enabled) {
                flushDatabase();
                void enqueueDatabaseSync(databaseId, () =>
                  workspaceApi.deleteDatabase(databaseId),
                ).catch((error) => {
                  if (
                    !(error instanceof NodiApiError && error.status === 404)
                  ) {
                    onNotice(
                      error instanceof Error
                        ? error.message
                        : "데이터베이스를 서버에서 삭제하지 못했어요",
                    );
                  }
                });
              }
              onNotice("데이터베이스를 삭제했어요");
              onRemove();
            }}
          />
        )}
      </section>
    </DatabasePopoverContext.Provider>
  );
}
