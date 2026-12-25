import {
  Expand,
  Globe2,
  Eye,
  Shrink,
  PanelLeftOpen,
  Settings2,
  Star,
  UserPlus,
} from "lucide-react";
import { DocumentTools } from "./DocumentTools";
import { shortcuts } from "../../keyboard-shortcuts";
import { DocumentTabs } from "./DocumentTabs";
import { isCollectionSection } from "./workspace-model";
import { SaveStatus } from "./SaveStatus";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import { Button } from "../../components/ui/button";
import type { NodiAvatarColor } from "../../sharing-store";
import type { useWorkspaceController } from "./useWorkspaceController";

type Props = Pick<
  ReturnType<typeof useWorkspaceController>,
  | "panels"
  | "account"
  | "documents"
  | "currentPage"
  | "navigation"
  | "realtime"
  | "pageActions"
  | "panelActions"
  | "theme"
  | "syncState"
  | "isHomePage"
  | "isFavorite"
  | "canManageCurrentPageShares"
  | "canEditCurrentPage"
  | "isAuthenticated"
  | "creation"
> & { focused: boolean; toggleFocus: () => void };

export function WorkspaceHeader({
  panels,
  account,
  documents,
  currentPage,
  navigation,
  realtime,
  pageActions,
  panelActions,
  theme,
  syncState,
  isHomePage,
  isFavorite,
  canManageCurrentPageShares,
  canEditCurrentPage,
  isAuthenticated,
  creation,
  focused,
  toggleFocus,
}: Props) {
  const { workspaceSection, sidebarOpen, setSidebarOpen } = panels;
  const shareOpen = panels.rightPanel === "share";
  const { pages, publicPageId } = documents;
  const { realtimeParticipants } = realtime;
  const { authUser, setAuthDialogMode } = account;
  const { openPageSettingsPanel, openSharePanel } = panelActions;
  const { toggleFavorite, exportJson } = pageActions;
  const { showCovers, changeCoverVisibility } = theme;
  const { localSaveState } = syncState;
  const isCollection = isCollectionSection(workspaceSection);
  const focusLabel = focused ? "집중 모드 종료" : "집중 모드";
  return (
    <header className="topbar">
      {/* The mobile drawer overlays the header. Keep its tab strip in place. */}
      {!focused && !publicPageId && (panels.compact || !sidebarOpen) && (
        <button
          className="desk-icon sidebar-reopen-button"
          type="button"
          aria-label="사이드바 열기"
          data-nodi-tooltip={`사이드바 열기 (${shortcuts.sidebar})`}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(true)}
        >
          <PanelLeftOpen size={19} />
        </button>
      )}
      {publicPageId ? (
        <img src="/favicon.svg" width={24} height={24} alt="Nodi" />
      ) : (
        <DocumentTabs
          key={authUser?.id ?? "guest"}
          pages={pages}
          activeId={currentPage.id}
          section={workspaceSection}
          onOpen={navigation.openPage}
          onCreate={() => creation.createPage("sidebar", null)}
          isAuthenticated={isAuthenticated}
        />
      )}
      <div className="topbar-actions">
        {!isCollection &&
          !publicPageId &&
          ((!focused && canEditCurrentPage) || localSaveState === "error") && (
            <SaveStatus
              key={`save-${currentPage.id}`}
              state={localSaveState}
              isAuthenticated={isAuthenticated}
            />
          )}
        {!isCollection && !publicPageId && (
          <Button
            className="icon-button focus-trigger"
            aria-label={focusLabel}
            data-nodi-tooltip={focusLabel}
            aria-pressed={focused}
            onClick={toggleFocus}
          >
            {focused ? <Shrink size={17} /> : <Expand size={17} />}
          </Button>
        )}
        {!isCollection && !focused && (
          <>
            {realtimeParticipants.length > 0 && (
              <div
                className="realtime-participants"
                aria-label={`${realtimeParticipants.length}명 접속 중`}
                data-nodi-tooltip={`${realtimeParticipants.length}명 접속 중`}
              >
                {realtimeParticipants.slice(0, 4).map((participant) => (
                  <span
                    key={participant.user.id}
                    title={`${participant.user.name}${participant.user.id === authUser?.id ? " (나)" : ""}`}
                  >
                    <NodiUserAvatar
                      user={{
                        ...participant.user,
                        avatarColor: participant.user
                          .avatarColor as NodiAvatarColor,
                      }}
                    />
                  </span>
                ))}
                {realtimeParticipants.length > 4 && (
                  <em>+{realtimeParticipants.length - 4}</em>
                )}
              </div>
            )}
            {publicPageId ? (
              <span className="shared-topbar-status">
                <Globe2 size={15} /> 읽기 전용 공개 페이지
              </span>
            ) : isHomePage ? null : isAuthenticated ? (
              <>
                {currentPage.permission === "view" && (
                  <span className="shared-topbar-status">
                    <Eye size={15} /> 보기 전용
                  </span>
                )}
                {(currentPage.permission ?? "owner") === "owner" && (
                  <Button
                    className={`icon-button ${isFavorite ? "is-favorite" : ""}`}
                    type="button"
                    aria-label={
                      isFavorite ? "즐겨찾기에서 제거" : "즐겨찾기에 추가"
                    }
                    aria-pressed={isFavorite}
                    data-nodi-tooltip={
                      isFavorite ? "즐겨찾기에서 제거" : "즐겨찾기에 추가"
                    }
                    onClick={toggleFavorite}
                  >
                    <Star
                      size={16}
                      fill={isFavorite ? "currentColor" : "none"}
                    />
                  </Button>
                )}
                {currentPage.permission !== "view" && (
                  <Button
                    className="page-settings-trigger"
                    type="button"
                    aria-label="페이지 설정"
                    data-nodi-tooltip="페이지 설정"
                    aria-expanded={panels.pageSettingsOpen}
                    aria-controls={
                      panels.pageSettingsOpen ? "page-settings" : undefined
                    }
                    onClick={() => {
                      if (panels.pageSettingsOpen)
                        panels.closePageSettingsRef.current?.();
                      else openPageSettingsPanel();
                    }}
                  >
                    <Settings2 size={17} />
                  </Button>
                )}
              </>
            ) : (
              <Button
                className="guest-topbar-login"
                type="button"
                onClick={() => setAuthDialogMode("login")}
              >
                로그인
              </Button>
            )}
          </>
        )}
        {!isCollection && !focused && (
          <DocumentTools
            key={currentPage.id}
            exportJson={
              isAuthenticated && !isHomePage && !publicPageId
                ? exportJson
                : undefined
            }
            showCovers={showCovers}
            changeCoverVisibility={
              currentPage.settings.cover !== "none" && !isHomePage
                ? changeCoverVisibility
                : undefined
            }
            editable={canEditCurrentPage}
          />
        )}
        {!focused &&
          isAuthenticated &&
          !isHomePage &&
          !publicPageId &&
          !isCollection &&
          canManageCurrentPageShares && (
            <Button
              className="share-trigger"
              type="button"
              aria-label="공유"
              aria-haspopup="dialog"
              aria-expanded={shareOpen}
              aria-controls={shareOpen ? "page-share-panel" : undefined}
              data-nodi-tooltip={shareOpen ? undefined : "공유"}
              onClick={
                shareOpen ? () => panels.setRightPanel(null) : openSharePanel
              }
            >
              <UserPlus size={15} />
              공유
            </Button>
          )}
      </div>
    </header>
  );
}
