import * as Popover from "@radix-ui/react-popover";
import { Plus, Search } from "lucide-react";
import { SearchInput } from "../../components/ui/input";
import type {
  DatabaseProperty,
  DatabaseRecord,
  DatabaseView,
} from "./database-model";
import { DatabaseFilterPopover } from "./DatabaseFilterPopover";
import { useToolbarPopover } from "./DatabasePopoverContext";
import { DatabaseSortPopover } from "./DatabaseSortPopover";
import { ViewSettingsPopover } from "./ViewSettingsPopover";

export function DatabaseViewToolbar({
  view,
  properties,
  trash,
  disabled,
  searchQuery,
  appliedSearch,
  resultCount,
  onSearchQueryChange,
  onAddRecord,
  onAddDateProperty,
  onUpdateView,
  onDuplicateView,
  onDeleteView,
  onRestoreRecord,
}: {
  view: DatabaseView;
  properties: DatabaseProperty[];
  trash: DatabaseRecord[];
  disabled: boolean;
  searchQuery: string;
  appliedSearch: string;
  resultCount: number;
  onSearchQueryChange: (query: string) => void;
  onAddRecord: () => void;
  onAddDateProperty: (name: string) => void;
  onUpdateView: (patch: Partial<DatabaseView>) => void;
  onDuplicateView: () => void;
  onDeleteView: () => void;
  onRestoreRecord: (recordId: string) => void;
}) {
  return (
    <div className="db-tools">
      <DatabaseSearchPopover
        query={searchQuery}
        hasResultsQuery={Boolean(appliedSearch)}
        resultCount={resultCount}
        onQueryChange={onSearchQueryChange}
      />
      {!disabled && (
        <>
          <DatabaseFilterPopover
            view={view}
            properties={properties}
            disabled={disabled}
            onUpdateView={onUpdateView}
          />
          <DatabaseSortPopover
            view={view}
            properties={properties}
            disabled={disabled}
            onUpdateView={onUpdateView}
          />
          <ViewSettingsPopover
            view={view}
            properties={properties}
            trash={trash}
            disabled={disabled}
            onAddDateProperty={onAddDateProperty}
            onUpdateView={onUpdateView}
            onDuplicateView={onDuplicateView}
            onDeleteView={onDeleteView}
            onRestoreRecord={onRestoreRecord}
          />
          <button
            type="button"
            className="database-add"
            disabled={disabled || properties.length === 0}
            onClick={onAddRecord}
          >
            <Plus size={15} /> {view.type === "table" ? "새 행" : "새 항목"}
          </button>
        </>
      )}
    </div>
  );
}

export function DatabaseSearchPopover({
  query,
  hasResultsQuery,
  resultCount,
  onQueryChange,
}: {
  query: string;
  hasResultsQuery: boolean;
  resultCount: number;
  onQueryChange: (query: string) => void;
}) {
  const { open, onOpenChange, focusProps } =
    useToolbarPopover("database-search");
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className={`database-toolbar-icon ${hasResultsQuery ? "is-active" : ""}`}
          type="button"
          aria-label="데이터베이스 검색"
          data-nodi-tooltip="검색"
        >
          <Search size={15} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-search-popover"
          side="bottom"
          align="end"
          sideOffset={7}
          {...focusProps}
        >
          <SearchInput
            clearLabel="검색어 지우기"
            value={query}
            onValueChange={onQueryChange}
            placeholder="이 보기에서 검색"
            label="데이터베이스 검색어"
          />
          {hasResultsQuery && <small>검색 결과 {resultCount}개</small>}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
