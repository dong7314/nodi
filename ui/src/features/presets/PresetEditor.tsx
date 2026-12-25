import { FileJson, LayoutTemplate, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DialogFocus } from "../../components/ui/dialog-focus";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import { jsonEqual } from "../../json-equal";
import { Button, IconButton } from "../../components/ui/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { shortcut } from "../../keyboard-shortcuts";
import { isPageIcon } from "../../page-icons";
import type { StoredPages } from "../../page-store";
import type { StarterPreset } from "../../starter-presets";
import {
  MAX_PRESET_JSON_FILE_SIZE,
  parsePresetJson,
} from "../account/StarterPresetSettings";
import type { AppTheme } from "../workspace/workspace-preferences";
import type { ValidateBlocks } from "./PresetDocument";
import { PresetSheet } from "./PresetSheet";
import { NotePicker, type Source } from "./PresetPickers";
import "./preset-editor.css";

type EditorProps = {
  initial: StarterPreset;
  value: StarterPreset;
  editing: boolean;
  pages: StoredPages;
  userId: string;
  theme: AppTheme;
  onClose: () => void;
  onChange: (preset: StarterPreset) => void;
  onSave: (preset: StarterPreset) => void;
};

export function PresetEditor({
  initial,
  value,
  editing,
  pages,
  userId,
  theme,
  onClose,
  onChange: cacheDraft,
  onSave,
}: EditorProps) {
  const dialogTitle = editing ? "프리셋 편집" : "새 프리셋";
  const [draft, setDraft] = useState(value);
  const [expanded, setExpanded] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [closing, setClosing] = useState(false);
  const backdropPressed = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  // Only explicit imports should reload the editor and reset its undo stack.
  const [loadedBlocks, setLoadedBlocks] = useState(draft.blocks);
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState("");
  const [replace, setReplace] = useState<Source | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const reading = useRef<File | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const validate = useRef<ValidateBlocks>(null);
  const canSave = !!draft.name.trim() && !pending && !invalid;

  function onChange(next: StarterPreset) {
    setDraft(next);
    cacheDraft(next);
  }

  function close() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      onClose();
    else setClosing(true);
  }

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(onClose, 140);
    return () => window.clearTimeout(timer);
  }, [closing, onClose]);

  function cancel() {
    if (closing || discard || replace) return;
    reading.current = null;
    if (!jsonEqual(initial, draft)) setDiscard(true);
    else close();
  }

  function hasOpenMenu() {
    return !!dialog.current?.querySelector(
      "[data-state=open], .bn-suggestion-menu, [aria-expanded=true]",
    );
  }

  function apply(source: Source) {
    const title = source.title.trim().slice(0, 80) || "제목 없음";
    const blocks = structuredClone(source.blocks);
    onChange({
      ...draft,
      name: draft.name.trim() || title.slice(0, 24),
      pageTitle: draft.pageTitle.trim() || title,
      icon:
        draft.icon === initial.icon && !initial.name && isPageIcon(source.icon)
          ? source.icon
          : draft.icon,
      blocks,
      sourceFileName: source.sourceFileName?.slice(0, 120),
    });
    setLoadedBlocks(blocks);
    setError("");
  }

  function importSource(source: Source) {
    if (draft.blocks !== initial.blocks || initial.name) setReplace(source);
    else apply(source);
  }

  async function readJson(file: File) {
    setError("");
    if (
      !file.name.toLowerCase().endsWith(".json") ||
      file.size > MAX_PRESET_JSON_FILE_SIZE
    ) {
      setError("Nodi에서 내보낸 5MB 이하의 JSON 파일을 선택해 주세요.");
      return;
    }
    reading.current = file;
    setPending(true);
    try {
      const contents = await file.text();
      // A late read cannot replace the draft after Cancel or a workspace change.
      if (reading.current !== file || !validate.current) return;
      const parsed = parsePresetJson(JSON.parse(contents), file.name);
      validate.current(parsed.blocks);
      importSource({ ...parsed, sourceFileName: file.name });
    } catch (error) {
      if (reading.current !== file) return;
      setError(
        error instanceof SyntaxError || !(error instanceof Error)
          ? "JSON 파일을 읽을 수 없어요. 파일 형식을 확인해 주세요."
          : error.message,
      );
    } finally {
      reading.current = null;
      setPending(false);
    }
  }

  function save() {
    if (closing || !canSave) return;
    try {
      onSave({
        ...draft,
        name: draft.name.trim(),
        pageTitle: draft.pageTitle.trim() || "제목 없음",
      });
      close();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "프리셋을 저장하지 못했어요.",
      );
    }
  }

  return createPortal(
    <div
      className="preset-editor-layer"
      data-closing={closing}
      onPointerDown={(event) => {
        const outside = event.target === event.currentTarget;
        backdropPressed.current = outside && !hasOpenMenu();
        if (outside) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !closing) {
          if (backdropPressed.current) cancel();
          else dialog.current?.focus({ preventScroll: true });
        }
        backdropPressed.current = false;
      }}
    >
      <DialogFocus initialFocusRef={nameInput} closing={closing}>
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label={dialogTitle}
          className="preset-editor"
          data-expanded={expanded}
          aria-busy={pending}
          onDragOverCapture={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.stopPropagation();
            if (pending || replace || discard || closing) return;
            event.dataTransfer.dropEffect = "copy";
            setDragging(true);
          }}
          onDragLeave={(event) => {
            const next = event.relatedTarget;
            if (!(next instanceof Node && event.currentTarget.contains(next)))
              setDragging(false);
          }}
          onDropCapture={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            if (pending || replace || discard || closing) return;
            const files = event.dataTransfer.files;
            if (files.length === 1) void readJson(files[0]);
            else setError("JSON 파일을 하나만 선택해 주세요.");
          }}
          onKeyDownCapture={(event) => {
            // BlockNote consumes Escape and blurs the editable surface. Keep
            // the dialog in control unless an editor menu has the first turn.
            if (
              event.key !== "Escape" ||
              !(
                event.target instanceof HTMLElement &&
                event.target.matches(".bn-editor")
              ) ||
              hasOpenMenu() ||
              event.defaultPrevented
            )
              return;
            event.stopPropagation();
            if (isComposingKey(event.nativeEvent)) return;
            event.preventDefault();
            cancel();
          }}
          onKeyDown={(event) => {
            if (
              isComposingKey(event.nativeEvent) ||
              replace ||
              discard ||
              closing ||
              !event.currentTarget.contains(event.target as Node)
            )
              return;
            if (
              (event.ctrlKey || event.metaKey) &&
              !event.shiftKey &&
              !event.altKey &&
              event.key.toLowerCase() === "s"
            ) {
              event.preventDefault();
              if (canSave) save();
              else if (!draft.name.trim()) nameInput.current?.focus();
              return;
            }
            if (
              event.key === "Escape" &&
              !event.defaultPrevented &&
              !hasOpenMenu()
            ) {
              event.stopPropagation();
              cancel();
            }
          }}
        >
          <header>
            <h2>
              <LayoutTemplate size={18} aria-hidden />
              {dialogTitle}
            </h2>
            <IconButton
              className="dialog-icon preset-resize"
              label={expanded ? "원래 크기로 보기" : "편집 영역 넓게 보기"}
              aria-pressed={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </IconButton>
            <DialogCloseButton label={dialogTitle + " 닫기"} onClick={cancel} />
          </header>
          <div className="preset-name-row">
            <label htmlFor="preset-name">프리셋 이름</label>
            <div>
              <Input
                id="preset-name"
                ref={nameInput}
                className="preset-name"
                value={draft.name}
                aria-label="프리셋 이름"
                maxLength={24}
                placeholder="예) 주간 회의록"
                autoComplete="off"
                required
                disabled={pending}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !isComposingKey(event.nativeEvent)
                  ) {
                    event.preventDefault();
                    titleInput.current?.focus();
                  }
                }}
                onChange={(event) =>
                  onChange({ ...draft, name: event.target.value })
                }
              />
              <span aria-hidden="true">{draft.name.length} / 24</span>
            </div>
          </div>
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            (pending || draft.sourceFileName) && (
              <p className="preset-import-name" role="status">
                {pending ? "파일을 읽고 있어요…" : draft.sourceFileName}
              </p>
            )
          )}
          <PresetSheet
            draft={draft}
            loadedBlocks={loadedBlocks}
            theme={theme}
            titleInput={titleInput}
            pending={pending}
            validate={validate}
            onInvalid={setInvalid}
            onChange={onChange}
          />
          <footer className="dialog-actions">
            <div
              className="preset-sources"
              role="group"
              aria-label="본문 가져오기"
              inert={pending || undefined}
            >
              <span>가져오기</span>
              <NotePicker pages={pages} userId={userId} onPick={importSource} />
              <Button
                leadingIcon={<FileJson size={15} />}
                size="small"
                variant="ghost"
                aria-label="JSON 가져오기"
                data-nodi-tooltip="Nodi JSON 파일 선택 또는 끌어놓기 (최대 5MB)"
                onClick={() => fileInput.current?.click()}
              >
                JSON<span className="preset-file-label"> 파일</span>
              </Button>
              <input
                ref={fileInput}
                type="file"
                hidden
                disabled={pending}
                aria-label="프리셋 JSON 파일"
                accept="application/json,.json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void readJson(file);
                }}
              />
            </div>
            <Button className="dialog-action" onClick={cancel}>
              취소
            </Button>
            <Button
              className="dialog-action"
              disabled={!canSave}
              data-nodi-tooltip={shortcut("S")}
              variant="primary"
              onClick={save}
            >
              저장
            </Button>
          </footer>
          {dragging && (
            <div className="preset-drop">JSON 파일을 놓아 본문 가져오기</div>
          )}
        </div>
      </DialogFocus>
      {discard && (
        <ConfirmDialog
          ariaLabel="편집 취소"
          title="편집을 취소할까요?"
          description="저장하지 않은 변경 사항이 사라져요."
          confirmLabel="나가기"
          onCancel={() => setDiscard(false)}
          onConfirm={() => {
            setDiscard(false);
            close();
          }}
        />
      )}
      {replace && (
        <ConfirmDialog
          ariaLabel="본문 교체"
          title="본문을 교체할까요?"
          description="지금 작성한 본문을 가져온 내용으로 바꿔요."
          confirmLabel="교체"
          onCancel={() => setReplace(null)}
          onConfirm={() => {
            apply(replace);
            setReplace(null);
          }}
        />
      )}
    </div>,
    document.body,
  );
}
