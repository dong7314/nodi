import * as Popover from "@radix-ui/react-popover";
import { NotebookText } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { navigate } from "../../components/ui/button-navigation";
import { SearchInput } from "../../components/ui/input";
import { PageGlyph } from "../../components/ui/page-glyph";
import { isComposingKey } from "../../ime";
import type { StoredPages } from "../../page-store";
import type { StarterPreset } from "../../starter-presets";
import { usePersonalNotes } from "../search/usePersonalNotes";
import { SidebarScrollOverlay } from "../workspace/SidebarScrollOverlay";
import { formatHomePageUpdatedAt } from "../workspace/home-model";
import "./preset-note-picker.css";

export type Source = Pick<StarterPreset, "blocks" | "sourceFileName"> & {
  title: string;
  icon?: string;
};

type NotePickerProps = {
  pages: StoredPages;
  userId: string;
  onPick: (note: Source) => void;
};

export function NotePicker({ onPick, ...props }: NotePickerProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        // Radix can reuse the closing content if the user immediately reopens it.
        if (next) {
          returnFocus.current = false;
          setSession((value) => value + 1);
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <Button
          ref={trigger}
          aria-label="내 노트에서 가져오기"
          size="small"
          variant="ghost"
          leadingIcon={<NotebookText size={15} />}
        >
          내 노트
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="내 노트에서 가져오기"
          className="preset-note-picker"
          align="start"
          side="top"
          sideOffset={6}
          collisionPadding={10}
          onCloseAutoFocus={(event) => {
            // Reopening during the exit animation can leave Radix's outside-click
            // flag set. Escape should always return to this trigger.
            if (!returnFocus.current) return;
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
            else returnFocus.current = true;
            event.stopPropagation();
          }}
        >
          <NoteResults
            key={session}
            {...props}
            onPick={(note) => {
              setOpen(false);
              onPick(note);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// Keep the results mounted through Radix's exit animation, then reset on reopen.
function NoteResults({ pages, userId, onPick }: NotePickerProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { query, setQuery, search, pending, notes, total, onSearchKeyDown } =
    usePersonalNotes(pages, userId);

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [search]);

  return (
    <div className="preset-note-search" onKeyDown={onSearchKeyDown}>
      <SearchInput
        inputRef={input}
        label="내 노트 검색"
        placeholder="노트 제목 검색"
        value={query}
        onValueChange={setQuery}
      />
      <div
        className="sidebar-scroll-shell"
        style={{ height: Math.max(1, Math.min(total, 7)) * 40 }}
      >
        <div
          ref={viewport}
          className="preset-note-results sidebar-native-scroll"
          data-note-results=""
          aria-busy={pending}
          onKeyDown={(event) => navigate(event, true)}
        >
          {notes.map((page) => (
            <button
              type="button"
              key={page.id}
              disabled={pending}
              onClick={() =>
                onPick({
                  title: page.title,
                  icon: page.settings.icon,
                  blocks: page.blocks,
                })
              }
            >
              <PageGlyph icon={page.settings.icon} />
              <span className="preset-note-title">
                {page.title || "제목 없음"}
              </span>
              <time dateTime={page.updatedAt}>
                {formatHomePageUpdatedAt(page.updatedAt)}
              </time>
            </button>
          ))}
          {!notes.length && (
            <p>{search ? "검색 결과가 없어요." : "가져올 노트가 없어요."}</p>
          )}
        </div>
        <SidebarScrollOverlay targetRef={viewport} compact edgeFades />
      </div>
    </div>
  );
}

export { IconPicker } from "../../components/ui/preset-icon-picker";
