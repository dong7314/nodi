import { useEffect, useRef, useState } from "react";
import {
  FilePlus2,
  FolderPlus,
  LayoutGrid,
  List,
  PanelLeftClose,
  Plus,
  Search,
  SquarePen,
} from "lucide-react";
import { isComposingKey } from "../../ime";
import { shortcuts } from "../../keyboard-shortcuts";
import { ROOT_PAGE_ID } from "../../page-store";
import { revealLibraryItem } from "./revealLibraryItem";
import { FolderList } from "./FolderList";
import { FolderJump } from "./FolderJump";
import type { LibraryFilter } from "./useFolderBrowser";
import { SidebarScrollOverlay } from "./SidebarScrollOverlay";
import { WorkbenchRail } from "./WorkbenchRail";
import { NotebookCollection, useNotebookLayout } from "./NotebookCollection";
import type { useWorkspaceController } from "./useWorkspaceController";

type LibraryProps = Pick<
  ReturnType<typeof useWorkspaceController>,
  | "panels"
  | "documents"
  | "sidebar"
  | "creation"
  | "overview"
  | "panelActions"
  | "navigation"
  | "theme"
  | "isAuthenticated"
>;

function NotebookLibrary({
  panels,
  documents,
  sidebar,
  creation,
  overview,
  panelActions,
  navigation,
  theme,
  isAuthenticated,
}: LibraryProps) {
  const { compact, sidebarOpen, setSidebarOpen } = panels;
  const {
    sidebarCreateMenuOpen,
    setSidebarCreateMenuOpen,
    sidebarSuppressClickRef,
  } = sidebar;
  const { filter, openFolders } = sidebar;
  const drop = sidebar.sidebarPageDropTarget ?? sidebar.sidebarFolderDropTarget;
  const closeButton = useRef<HTMLButtonElement>(null);
  const pagesScrollRef = useRef<HTMLDivElement>(null);
  const { cards, toggleLayout } = useNotebookLayout(pagesScrollRef);
  const jumpToFolder = (id: string) => {
    sidebar.openFolder(id);
    requestAnimationFrame(() => {
      const row = pagesScrollRef.current?.querySelector<HTMLElement>(
        '[data-sidebar-folder-row-id="' + CSS.escape(id) + '"]',
      );
      row?.focus({ preventScroll: true });
      if (row) revealLibraryItem(row, true);
    });
  };
  useEffect(() => {
    if (compact && sidebarOpen)
      closeButton.current?.focus({ preventScroll: true });
  }, [compact, sidebarOpen]);
  const activeId =
    panels.workspaceSection === "pages" ? documents.currentPageId : "";
  const guestRoot = documents.pages[ROOT_PAGE_ID] ?? documents.rootPage;
  const collection =
    filter === "all"
      ? []
      : filter === "starred"
        ? overview.favoritePages
        : isAuthenticated
          ? overview.homeRecentPages
          : [guestRoot, ...overview.homeRecentPages].sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt),
            );
  const open = (id: string) => {
    if (compact) setSidebarOpen(false);
    navigation.openPage(id);
  };
  const createPage = (folderId: string | null) => {
    sidebar.openFolder(folderId);
    if (compact) setSidebarOpen(false);
    creation.createPage("sidebar", folderId);
  };
  const changeFilter = (next: LibraryFilter) => {
    sidebar.selectFilter(next);
    pagesScrollRef.current?.scrollTo(0, 0);
  };
  const choices = [
    ["all", "전체", "전체 페이지"],
    ["recent", "최근", "최근 페이지"],
    ...(isAuthenticated
      ? ([
          ["starred", "즐겨찾기", `즐겨찾기 ${overview.favoritePages.length}`],
        ] as const)
      : []),
  ] as const;
  return (
    <section className="notebook" aria-label="내 페이지" inert={!sidebarOpen}>
      <header className="notebook-head">
        <h2
          data-folder-up-target=""
          data-drop={drop?.kind === "up" || undefined}
        >
          {isAuthenticated ? "내 노트" : "로컬 노트"}
        </h2>
        <div className="sidebar-create-wrap">
          <button
            className="desk-icon create-menu-trigger"
            type="button"
            aria-label="페이지 및 폴더 추가"
            data-nodi-tooltip="페이지 및 폴더 추가"
            aria-haspopup="menu"
            aria-expanded={sidebarCreateMenuOpen}
            onClick={() => {
              sidebar.setSidebarContextMenu(null);
              setSidebarCreateMenuOpen((open) => !open);
            }}
          >
            <Plus size={19} />
          </button>
          {sidebarCreateMenuOpen && (
            <div
              className="sidebar-create-menu sidebar-floating-menu"
              role="menu"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => createPage(null)}
              >
                <FilePlus2 size={16} />
                페이지
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => sidebar.createFolder(null)}
              >
                <FolderPlus size={16} /> 폴더
              </button>
            </div>
          )}
        </div>
        <button
          ref={closeButton}
          className="desk-icon"
          type="button"
          aria-label="사이드바 닫기"
          data-nodi-tooltip={`사이드바 닫기 (${shortcuts.sidebar})`}
          onClick={() => setSidebarOpen(false)}
        >
          <PanelLeftClose size={17} />
        </button>
      </header>
      <button
        className="search-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={panels.workspaceSearchOpen}
        onClick={() => {
          if (compact) setSidebarOpen(false);
          panelActions.openWorkspaceSearch();
        }}
      >
        <Search size={16} /> <span>노트 검색</span>
        <kbd>{shortcuts.search}</kbd>
      </button>
      <div role="group" className="library-filters" aria-label="페이지 필터">
        {choices.map(([id, label, accessible]) => (
          <button
            type="button"
            key={id}
            aria-label={accessible}
            aria-pressed={filter === id}
            onClick={() => changeFilter(id)}
          >
            {label}
          </button>
        ))}
        {filter === "all" && Object.keys(documents.folders).length > 0 && (
          <FolderJump
            folders={documents.folders}
            hasOpenFolders={openFolders.size > 0}
            onJump={jumpToFolder}
            onCollapseAll={sidebar.collapseAll}
          />
        )}
        {filter !== "all" && collection.length > 0 && (
          <button
            type="button"
            className="desk-icon"
            aria-label={cards ? "목록으로 보기" : "카드로 보기"}
            data-nodi-tooltip={cards ? "목록으로 보기" : "카드로 보기"}
            onClick={toggleLayout}
          >
            {cards ? <List size={16} /> : <LayoutGrid size={15} />}
          </button>
        )}
      </div>
      <div className="sidebar-scroll-shell pages-section-scroll-shell">
        <div
          ref={pagesScrollRef}
          className="pages-section sidebar-native-scroll"
        >
          {filter === "all" ? (
            <FolderList
              pages={documents.pages}
              folders={documents.folders}
              activePageId={activeId}
              guestRoot={!isAuthenticated ? guestRoot : undefined}
              sidebar={sidebar}
              onOpenPage={(id) => {
                if (!sidebarSuppressClickRef.current && compact)
                  setSidebarOpen(false);
                if (id === ROOT_PAGE_ID) open(id);
                else sidebar.openSidebarPage(id);
              }}
              onCreatePage={createPage}
            />
          ) : (
            <NotebookCollection
              key={filter}
              filter={filter}
              collection={collection}
              pages={documents.pages}
              folders={documents.folders}
              activeId={activeId}
              cards={cards}
              showCovers={theme.showCovers}
              onOpen={open}
            />
          )}
        </div>
        <SidebarScrollOverlay targetRef={pagesScrollRef} />
      </div>
      <button
        type="button"
        className="library-compose"
        onClick={() => createPage(null)}
      >
        <SquarePen size={16} />새 페이지
      </button>
    </section>
  );
}

type SidebarProps = LibraryProps &
  Pick<
    ReturnType<typeof useWorkspaceController>,
    "inbox" | "directory" | "account"
  >;

export function WorkspaceSidebar(props: SidebarProps) {
  const { panels, inbox, sidebar, account } = props;
  const { compact, sidebarOpen, setSidebarOpen } = panels;
  const hidden = compact && !sidebarOpen;
  return (
    <aside
      className={`sidebar ${sidebarOpen ? "is-open" : ""}`}
      aria-label="워크스페이스 메뉴"
      aria-hidden={hidden}
      inert={hidden}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !isComposingKey(event.nativeEvent) &&
          !event.defaultPrevented &&
          !inbox.inboxOpen &&
          !sidebar.sidebarCreateMenuOpen &&
          !sidebar.sidebarContextMenu &&
          !sidebar.sidebarRename &&
          compact
        )
          setSidebarOpen(false);
      }}
    >
      <WorkbenchRail {...props} />
      <NotebookLibrary key={account.authUser?.id ?? "guest"} {...props} />
    </aside>
  );
}
