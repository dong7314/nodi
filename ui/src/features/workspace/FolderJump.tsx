import * as Popover from "@radix-ui/react-popover";
import { flushSync } from "react-dom";
import { Folders } from "lucide-react";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { FolderGlyph } from "../../components/ui/folder-glyph";
import { SearchInput } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import type { StoredFolders } from "../../page-store";
import { getFolderDestinations } from "./sidebar-model";

type Props = {
  folders: StoredFolders;
  onJump: (id: string) => void;
  onCollapseAll: () => void;
  hasOpenFolders: boolean;
};

export function FolderJump({
  folders,
  onJump,
  onCollapseAll,
  hasOpenFolders,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [session, setSession] = useState<{ showCollapseAll: boolean } | null>(
    null,
  );
  const jumping = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const entries = useMemo(
    () => (session ? getFolderDestinations(folders) : []),
    [session, folders],
  );
  const { search, pending, flush } = useDebouncedSearch(query);
  const term = search.trim().toLowerCase();
  const matches = useMemo(
    () => entries.filter(({ path }) => path.toLowerCase().includes(term)),
    [entries, term],
  );

  // Radix only runs its autofocus on mount. A quick reopen can reuse the
  // same content while the closing animation is still in progress.
  useLayoutEffect(() => {
    if (open && !window.matchMedia("(pointer: coarse)").matches)
      content.current
        ?.querySelector<HTMLElement>("input, button")
        ?.focus({ preventScroll: true });
  }, [open]);

  function jump(id: string) {
    jumping.current = true;
    setOpen(false);
    onJump(id);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (
      isComposingKey(event.nativeEvent) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      const term = query.trim().toLowerCase();
      const first = pending
        ? entries.find(({ path }) => path.toLowerCase().includes(term))
        : matches[0];
      if (first) jump(first.id);
      else flush();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    if (pending) flushSync(flush);
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        "input, .folder-jump-list button, .folder-jump-footer button",
      ),
    );
    const current = controls.indexOf(event.target as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    controls[(current + step + controls.length) % controls.length]?.focus();
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          jumping.current = false;
          setQuery("");
          // Keep the footer in place while jumping or collapsing all folders.
          setSession({ showCollapseAll: hasOpenFolders });
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className="desk-icon"
          aria-label="폴더 바로가기"
          data-nodi-tooltip="폴더 바로가기"
        >
          <Folders size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={content}
          className="folder-jump"
          inert={!open}
          aria-label="폴더 바로가기"
          align="end"
          sideOffset={6}
          collisionPadding={10}
          onKeyDown={navigate}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            // Tapping the shortcut on a phone shouldn't raise the keyboard.
            if (window.matchMedia("(pointer: coarse)").matches)
              event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            if (content.current || jumping.current) event.preventDefault();
            if (!content.current) setSession(null);
          }}
        >
          {(entries.length > 6 || query) && (
            <SearchInput
              label="폴더 검색"
              placeholder="폴더 검색"
              value={query}
              onValueChange={setQuery}
            />
          )}
          <div className="folder-jump-list" inert={pending} aria-busy={pending}>
            {matches.map(({ id, title, parents, path }) => (
              <button
                key={id}
                type="button"
                data-jump-folder-id={id}
                aria-label={path}
                onClick={() => jump(id)}
              >
                <FolderGlyph size={16} />
                <span>
                  {parents.length > 0 && (
                    <span className="folder-jump-path">
                      {parents.join(" / ")} /{" "}
                    </span>
                  )}
                  {title}
                </span>
              </button>
            ))}
            {!matches.length && <p role="status">검색 결과가 없습니다.</p>}
          </div>
          {session?.showCollapseAll && (
            <div className="folder-jump-footer">
              <Popover.Close asChild>
                <button type="button" onClick={onCollapseAll}>
                  모두 접기
                </button>
              </Popover.Close>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
