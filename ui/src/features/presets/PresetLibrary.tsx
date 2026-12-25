import { Copy, Maximize2, Minimize2, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useState, type RefObject } from "react";
import { Button, IconButton } from "../../components/ui/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { PageGlyph } from "../../components/ui/page-glyph";
import { jsonEqual } from "../../json-equal";
import type { StoredPages } from "../../page-store";
import { createStarterPreset, type StarterPreset } from "../../starter-presets";
import type { SaveStarterPresets } from "../documents/starter-preset-persistence";
import type { AppTheme } from "../workspace/workspace-preferences";
import { PresetList } from "./PresetList";
import { builtinPresets } from "./builtin-presets";
import { PresetDocument } from "./PresetDocument";
import { PresetEditor } from "./PresetEditor";
import "./presets.css";

export type PresetDraft = {
  initial: StarterPreset;
  value: StarterPreset;
  editing: boolean;
};

type Props = {
  presets: StarterPreset[];
  pages: StoredPages;
  userId: string;
  theme: AppTheme;
  draftRef: RefObject<PresetDraft | null>;
  onChange: SaveStarterPresets;
  onCreatePage: (preset: StarterPreset) => void | Promise<void>;
};

const changedMessage =
  "다른 곳에서 프리셋이 변경됐어요. 목록에서 다시 열어 주세요.";

export function PresetLibrary({
  presets,
  pages,
  userId,
  theme,
  draftRef,
  onChange,
  onCreatePage,
}: Props) {
  const [draft, setDraft] = useState(() => draftRef.current);
  const [showDefault, setShowDefault] = useState(!presets.length);
  const [selectedId, setSelectedId] = useState(draft?.initial.id);
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState<StarterPreset>();
  const [invalid, setInvalid] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const builtin = showDefault || !presets.length;
  const list = builtin ? builtinPresets : presets;
  const selected = list.find((item) => item.id === selectedId) ?? list[0];

  const closeEditor = useCallback(() => {
    draftRef.current = null;
    setDraft(null);
  }, [draftRef]);

  function begin(initial: StarterPreset, editing = false) {
    setError("");
    draftRef.current = { initial, value: initial, editing };
    setDraft(draftRef.current);
  }

  function add(source?: StarterPreset) {
    const blank = createStarterPreset(presets.length + 1);
    begin(
      source
        ? { ...source, id: blank.id }
        : { ...blank, name: "", pageTitle: "" },
    );
  }

  function select(item: StarterPreset, fromDefaults: boolean) {
    setShowDefault(fromDefaults);
    setSelectedId(item.id);
    setError("");
  }

  function current(preset: StarterPreset) {
    return jsonEqual(
      preset,
      presets.find((item) => item.id === preset.id),
    );
  }

  function save(preset: StarterPreset) {
    if (!draft) return;
    if (draft.editing && !current(draft.initial))
      throw new Error(changedMessage);
    const saveError = onChange(
      draft.editing
        ? presets.map((item) => (item.id === preset.id ? preset : item))
        : [...presets, preset],
    );
    if (saveError) throw new Error(saveError);
    setShowDefault(false);
    setSelectedId(preset.id);
    setError("");
    draftRef.current = null;
  }

  async function create(preset: StarterPreset) {
    setCreating(true);
    setError("");
    try {
      await onCreatePage(preset);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "페이지를 만들지 못했어요.",
      );
    } finally {
      setCreating(false);
    }
  }

  const expand = (
    <IconButton
      className="preset-expand"
      label={expanded ? "목록 표시" : "미리보기 넓게 보기"}
      aria-pressed={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
    </IconButton>
  );

  return (
    <section className="preset-library" aria-labelledby="preset-library-title">
      <header>
        <h1 id="preset-library-title">프리셋</h1>
        <Button
          leadingIcon={<Plus size={16} />}
          disabled={creating}
          onClick={() => add()}
        >
          새 프리셋
        </Button>
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="preset-layout" data-expanded={expanded}>
        {!expanded && (
          <PresetList
            presets={presets}
            selected={selected}
            builtin={builtin}
            disabled={creating}
            onSelect={select}
          />
        )}
        <article
          className="preset-detail"
          aria-label={`${selected.name} 미리보기`}
        >
          <header>
            {expand}
            <h2>{expanded ? selected.name : "미리보기"}</h2>
            {builtin ? (
              <Button
                size="small"
                variant="ghost"
                disabled={creating || invalid}
                aria-label="내 프리셋에 추가"
                leadingIcon={<Copy size={14} />}
                onClick={() => add(selected)}
              >
                <span className="preset-add-prefix">내 프리셋에 </span>추가
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="small"
                  aria-label="프리셋 편집"
                  disabled={creating}
                  leadingIcon={<Pencil size={14} />}
                  onClick={() => begin(selected, true)}
                >
                  편집
                </Button>
                <IconButton
                  className="preset-delete"
                  disabled={creating}
                  label="프리셋 삭제"
                  onClick={() => setDeleting(selected)}
                >
                  <Trash2 size={15} />
                </IconButton>
              </>
            )}
            <Button
              variant="primary"
              disabled={invalid || creating}
              onClick={() => void create(selected)}
            >
              {creating ? "만드는 중…" : "새 페이지 만들기"}
            </Button>
          </header>
          <div
            className="preset-canvas preset-preview"
            key={String(builtin) + ":" + selected.id}
          >
            <div className="preset-paper">
              <h3 className="preset-paper-heading">
                <PageGlyph icon={selected.icon} size={30} />
                <span>{selected.pageTitle}</span>
              </h3>
              <PresetDocument
                blocks={selected.blocks}
                theme={theme}
                onInvalid={setInvalid}
              />
            </div>
          </div>
        </article>
      </div>
      {draft && (
        <PresetEditor
          initial={draft.initial}
          value={draft.value}
          editing={draft.editing}
          pages={pages}
          theme={theme}
          userId={userId}
          onChange={(value) => {
            draftRef.current = { ...draft, value };
          }}
          onClose={closeEditor}
          onSave={save}
        />
      )}
      {deleting && (
        <ConfirmDialog
          ariaLabel="프리셋 삭제"
          title={`‘${deleting.name}’ 프리셋을 삭제할까요?`}
          description="이 프리셋으로 만든 페이지는 그대로 남아요."
          confirmLabel="삭제"
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            setDeleting(undefined);
            if (!current(deleting)) {
              setError(changedMessage);
              return;
            }
            const saveError = onChange(
              presets.filter((item) => item.id !== deleting.id),
            );
            if (!saveError) setExpanded(false);
            setError(saveError ?? "");
          }}
        />
      )}
    </section>
  );
}
