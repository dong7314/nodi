import {
  House,
  Inbox,
  Moon,
  Search,
  SquarePen,
  Sun,
  Trash2,
  UsersRound,
} from "lucide-react";
import { shortcuts } from "../../keyboard-shortcuts";
import { ROOT_PAGE_ID } from "../../page-store";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import { InboxPanel } from "./InboxPanel";
import { collections } from "./collections";
import type { useWorkspaceController } from "./useWorkspaceController";

type RailProps = Pick<
  ReturnType<typeof useWorkspaceController>,
  | "panels"
  | "documents"
  | "overview"
  | "panelActions"
  | "navigation"
  | "theme"
  | "isAuthenticated"
  | "inbox"
  | "directory"
  | "account"
  | "sidebar"
  | "creation"
>;

export function WorkbenchRail({
  panels,
  documents,
  overview,
  panelActions,
  navigation,
  theme,
  isAuthenticated,
  inbox,
  directory,
  account,
  sidebar,
  creation,
}: RailProps) {
  const { workspaceSection, compact, setSidebarOpen } = panels;
  const closeDrawer = () => {
    if (compact) setSidebarOpen(false);
  };
  const home =
    workspaceSection === "pages" && documents.currentPageId === ROOT_PAGE_ID;
  const themeLabel = theme.isDarkMode
    ? "라이트 모드로 전환"
    : "다크 모드로 전환";
  return (
    <nav className="workbench-rail" aria-label="바로가기">
      <img
        className="rail-logo"
        src="/favicon.svg"
        alt="Nodi"
        width={26}
        height={26}
      />
      <button
        type="button"
        aria-label="홈"
        data-nodi-tooltip="홈"
        aria-current={home ? "page" : undefined}
        onClick={() => {
          closeDrawer();
          navigation.openPage(ROOT_PAGE_ID);
        }}
      >
        <House size={20} />
      </button>
      {!panels.sidebarOpen && !compact && (
        <>
          <button
            type="button"
            aria-label="노트 검색"
            data-nodi-tooltip={`노트 검색 (${shortcuts.search})`}
            onClick={panelActions.openWorkspaceSearch}
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            aria-label="새 페이지"
            data-nodi-tooltip="새 페이지"
            onClick={() => creation.createPage("sidebar", null)}
          >
            <SquarePen size={19} />
          </button>
        </>
      )}
      {isAuthenticated && (
        <>
          <button
            type="button"
            aria-label="공유 페이지"
            data-nodi-tooltip={`공유 페이지 · ${overview.sharedPageCount}`}
            aria-current={
              workspaceSection === "shared" ||
              workspaceSection === "shared-page"
                ? "page"
                : undefined
            }
            onClick={() => {
              closeDrawer();
              panelActions.openSharedPages();
            }}
          >
            <UsersRound size={20} />
          </button>
          <div className="sidebar-inbox-wrap">
            <button
              type="button"
              aria-label="받은 편지함"
              data-nodi-tooltip="받은 편지함"
              aria-haspopup="dialog"
              aria-expanded={inbox.inboxOpen}
              aria-controls="sidebar-inbox-popover"
              onClick={() => {
                sidebar.setSidebarContextMenu(null);
                sidebar.setSidebarCreateMenuOpen(false);
                inbox.setInboxOpen(!inbox.inboxOpen);
                if (!inbox.inboxOpen)
                  void inbox.refreshInbox({ force: true, reportError: true });
              }}
            >
              <Inbox size={20} />
              {inbox.unreadInboxCount > 0 && (
                <span className="rail-unread">
                  {inbox.unreadInboxCount > 99 ? "99+" : inbox.unreadInboxCount}
                </span>
              )}
            </button>
            {inbox.inboxOpen && (
              <InboxPanel
                onClose={() => inbox.setInboxOpen(false)}
                unreadInboxCount={inbox.unreadInboxCount}
                markAllInboxNotificationsRead={
                  inbox.markAllInboxNotificationsRead
                }
                inboxNotifications={inbox.inboxNotifications}
                openInboxNotification={(item) => {
                  closeDrawer();
                  inbox.openInboxNotification(item);
                }}
              />
            )}
          </div>
          <span className="rail-divider" aria-hidden="true" />
          {(["presets", "assistant"] as const).map((section) => {
            const { label, Icon } = collections[section];
            return (
              <button
                key={section}
                type="button"
                aria-label={label}
                data-nodi-tooltip={label}
                aria-current={workspaceSection === section ? "page" : undefined}
                onClick={() => {
                  closeDrawer();
                  panelActions.openCollection(section);
                }}
              >
                <Icon size={20} />
              </button>
            );
          })}
        </>
      )}
      <span className="rail-spacer" />
      {isAuthenticated && (
        <button
          type="button"
          aria-label="휴지통"
          data-nodi-tooltip={`휴지통 · ${overview.trashPageCount}`}
          aria-current={workspaceSection === "trash" ? "page" : undefined}
          onClick={() => {
            closeDrawer();
            panelActions.openTrash();
          }}
        >
          <Trash2 size={18} />
        </button>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={theme.isDarkMode}
        aria-label={themeLabel}
        data-nodi-tooltip={themeLabel}
        onClick={() =>
          theme.setAppTheme((current) =>
            current === "dark" ? "light" : "dark",
          )
        }
      >
        {theme.isDarkMode ? <Sun size={19} /> : <Moon size={19} />}
      </button>
      {isAuthenticated && (
        <button
          type="button"
          aria-label="프로필 설정 열기"
          data-nodi-tooltip={`${account.userName} · 설정`}
          aria-haspopup="dialog"
          aria-expanded={panels.workspaceSettingsOpen}
          onClick={() => {
            closeDrawer();
            panels.setWorkspaceSettingsOpen(true);
          }}
        >
          <NodiUserAvatar
            user={directory.currentNodiUser}
            className="rail-avatar"
          />
        </button>
      )}
    </nav>
  );
}
