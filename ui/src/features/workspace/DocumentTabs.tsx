import { HardDrive, Plus, X } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { HomeMemoGlyph } from "../../components/ui/home-memo-glyph";
import { PageGlyph } from "../../components/ui/page-glyph";
import { ROOT_PAGE_ID, type StoredPages } from "../../page-store";
import { collections } from "./collections";
import { isCollectionSection, type WorkspaceSection } from "./workspace-model";
import { useTabStrip } from "./useTabStrip";

type Props = {
  pages: StoredPages;
  activeId: string;
  section: WorkspaceSection;
  onOpen: (id: string) => void;
  onCreate: () => void;
  isAuthenticated: boolean;
};

// Only IDs live here. Page loading, persistence and history all go through openPage.
export function DocumentTabs({
  pages,
  activeId,
  section,
  onOpen,
  onCreate,
  isAuthenticated,
}: Props) {
  const [opened, setOpened] = useState<string[]>([]);
  const collection = isCollectionSection(section) ? collections[section] : null;
  useLayoutEffect(() => {
    setOpened((ids) => {
      const available = ids.filter((id) => pages[id] && !pages[id].archived);
      if (
        !collection &&
        activeId !== ROOT_PAGE_ID &&
        pages[activeId] &&
        !pages[activeId].archived &&
        !available.includes(activeId)
      ) {
        return [...available, activeId];
      }
      return available.length === ids.length ? ids : available;
    });
  }, [activeId, collection, pages]);

  const { stripRef, inlineCreate } = useTabStrip(activeId, section, opened);
  const close = (id: string) => {
    if (!collection && id === activeId) {
      const index = opened.indexOf(id);
      onOpen(opened[index - 1] ?? opened[index + 1] ?? ROOT_PAGE_ID);
    }
    setOpened((ids) => ids.filter((other) => other !== id));
  };
  const createButton = (
    <button
      type="button"
      className="desk-icon create-tab"
      aria-label="새 노트 탭 만들기"
      data-nodi-tooltip="새 페이지"
      onClick={onCreate}
    >
      <Plus size={17} />
    </button>
  );

  return (
    <nav className="document-tabs" aria-label="열린 노트">
      <div className="document-tab-strip" ref={stripRef}>
        <div className="document-tab-list">
          {[ROOT_PAGE_ID, ...opened].map((id) => {
            const page = pages[id];
            const root = id === ROOT_PAGE_ID;
            if (!page || page.archived) return null;
            const current = !collection && activeId === id;
            const label =
              root && isAuthenticated ? "홈 메모" : page.title || "제목 없음";
            return (
              <div className="document-tab" data-active={current} key={id}>
                <button
                  type="button"
                  className="document-tab-name"
                  aria-current={current ? "page" : undefined}
                  aria-label={`${label} 탭`}
                  title={label}
                  onClick={() => {
                    if (!current) onOpen(id);
                  }}
                >
                  {root ? (
                    isAuthenticated ? (
                      <HomeMemoGlyph />
                    ) : (
                      <HardDrive size={16} />
                    )
                  ) : (
                    <PageGlyph size={16} icon={page.settings.icon} />
                  )}
                  <span>{label}</span>
                </button>
                {!root && (
                  <button
                    type="button"
                    className="document-tab-close"
                    aria-label={`${label} 탭 닫기`}
                    onClick={() => close(id)}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            );
          })}
          {collection && (
            <div
              className="document-tab collection-tab"
              data-active="true"
              aria-current="page"
            >
              <collection.Icon size={15} />
              <span>{collection.label}</span>
            </div>
          )}
          {inlineCreate && createButton}
        </div>
      </div>
      {!inlineCreate && createButton}
    </nav>
  );
}
