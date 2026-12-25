import type { PartialBlock } from "@blocknote/core";
import {
  CheckCircle2,
  FileText,
  Plus,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button, IconButton } from "../../components/ui/button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { Input } from "../../components/ui/input";
import { PageGlyph } from "../../components/ui/page-glyph";
import { IconPicker } from "../../components/ui/preset-icon-picker";
import { isComposingKey } from "../../ime";
import type { StarterPreset } from "../../starter-presets";
import type { ValidateBlocks } from "../presets/PresetDocument";
import { useTabStrip } from "../workspace/useTabStrip";
import type { AppTheme } from "../workspace/workspace-preferences";
import { SettingsContentHeader } from "./SettingsContentHeader";
import "./starter-preset-settings.css";

const PresetPreview = lazy(async () => ({
  default: (await import("../presets/PresetDocument")).PresetDocument,
}));

export const MAX_PRESET_JSON_FILE_SIZE = 5 * 1024 * 1024;

export type ImportedPresetJson = {
  title: string;
  blocks: PartialBlock[];
};

export function parsePresetJson(
  value: unknown,
  fileName: string,
): ImportedPresetJson {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Nodi에서 내보낸 JSON 파일을 선택해 주세요.");
  }

  const payload = value as {
    title?: unknown;
    blocks?: unknown;
  };
  if (!Array.isArray(payload.blocks)) {
    throw new Error(
      "파일에 페이지 블록 정보가 없어요. Nodi에서 내보낸 JSON 파일을 선택해 주세요.",
    );
  }
  if (
    payload.blocks.some(
      (block) => !block || typeof block !== "object" || Array.isArray(block),
    )
  ) {
    throw new Error(
      "블록 형식이 올바르지 않아요. Nodi에서 내보낸 JSON 파일을 선택해 주세요.",
    );
  }

  const fileTitle = fileName.replace(/\.json$/i, "").trim();
  const title =
    typeof payload.title === "string" && payload.title.trim()
      ? payload.title.trim().slice(0, 80)
      : fileTitle.slice(0, 80) || "제목 없음";

  return {
    title,
    blocks:
      payload.blocks.length > 0
        ? (payload.blocks as PartialBlock[])
        : [{ type: "paragraph", content: "" }],
  };
}

export function StarterPresetSettings({
  theme,
  presets,
  selectedPresetId,
  onSelect,
  onChange,
  onAdd,
  onDelete,
}: {
  theme: AppTheme;
  presets: StarterPreset[];
  selectedPresetId: string | null;
  onSelect: (presetId: string) => void;
  onChange: (presetId: string, patch: Partial<StarterPreset>) => void;
  onAdd: () => void;
  onDelete: (presetId: string) => void;
}) {
  const selectedPreset =
    presets.find((preset) => preset.id === selectedPresetId) ?? null;
  const ids = useMemo(() => presets.map((preset) => preset.id), [presets]);
  const { stripRef } = useTabStrip(selectedPresetId ?? "", "settings", ids);
  const adding = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const validate = useRef<ValidateBlocks>(null);
  const generation = useRef(0);
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  useLayoutEffect(() => {
    setImportFeedback(null);
    setIsDraggingFile(false);
    setPending(false);
    if (adding.current) {
      nameInputRef.current?.select();
      adding.current = false;
    }
    return () => {
      generation.current++;
    };
  }, [selectedPresetId]);

  const addPreset = () => {
    adding.current = true;
    onAdd();
  };

  const importJsonFile = async (file: File) => {
    if (!selectedPreset || pending || !validate.current) return;
    setImportFeedback(null);
    if (!file.name.toLowerCase().endsWith(".json")) {
      setImportFeedback({
        kind: "error",
        text: "Nodi에서 내보낸 JSON 파일을 선택해 주세요.",
      });
      return;
    }
    if (file.size > MAX_PRESET_JSON_FILE_SIZE) {
      setImportFeedback({
        kind: "error",
        text: "5MB 이하의 JSON 파일을 선택해 주세요.",
      });
      return;
    }

    const current = generation.current;
    setPending(true);
    try {
      const json = await file.text();
      if (current !== generation.current || !validate.current) return;
      const parsed = parsePresetJson(JSON.parse(json) as unknown, file.name);
      validate.current(parsed.blocks);
      const currentName = selectedPreset.name.trim();
      const currentPageTitle = selectedPreset.pageTitle.trim();
      const hasCustomName =
        Boolean(currentName) && !/^새 프리셋 \d+$/.test(currentName);
      const hasCustomPageTitle =
        Boolean(currentPageTitle) && currentPageTitle !== "제목 없음";
      onChange(selectedPreset.id, {
        name: hasCustomName ? currentName : parsed.title.slice(0, 24),
        pageTitle: hasCustomPageTitle ? currentPageTitle : parsed.title,
        blocks: parsed.blocks,
        sourceFileName: file.name.slice(0, 120),
      });
      setImportFeedback({
        kind: "success",
        text: `“${parsed.title}”에서 블록 ${parsed.blocks.length}개를 불러왔어요.`,
      });
    } catch (error) {
      if (current !== generation.current) return;
      setImportFeedback({
        kind: "error",
        text:
          error instanceof SyntaxError
            ? "JSON 형식이 올바르지 않아요. 파일을 확인해 주세요."
            : error instanceof Error
              ? error.message
              : "JSON 파일을 불러오지 못했어요. 다시 시도해 주세요.",
      });
    } finally {
      if (current === generation.current) setPending(false);
    }
  };

  return (
    <>
      <SettingsContentHeader title="시작 프리셋" />
      <section className="workspace-settings-section workspace-preset-section">
        {selectedPreset ? (
          <>
            <div className="workspace-preset-toolbar">
              <div
                className="workspace-preset-list"
                ref={stripRef}
                role="tablist"
                aria-label="시작 프리셋 목록"
                onKeyDown={(event) => {
                  if (isComposingKey(event.nativeEvent)) return;
                  const tabs =
                    event.currentTarget.querySelectorAll<HTMLButtonElement>(
                      '[role="tab"]',
                    );
                  const current = ids.indexOf(selectedPreset.id);
                  const next = {
                    ArrowLeft: (current + ids.length - 1) % ids.length,
                    ArrowRight: (current + 1) % ids.length,
                    Home: 0,
                    End: ids.length - 1,
                  }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  onSelect(ids[next]);
                  tabs[next]?.focus({ preventScroll: true });
                }}
              >
                <div>
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      role="tab"
                      aria-selected={preset.id === selectedPreset.id}
                      data-active={preset.id === selectedPreset.id}
                      tabIndex={preset.id === selectedPreset.id ? 0 : -1}
                      onClick={() => onSelect(preset.id)}
                    >
                      <PageGlyph icon={preset.icon} size={18} />
                      <span>{preset.name.trim() || "이름 없는 프리셋"}</span>
                    </button>
                  ))}
                </div>
              </div>
              <IconButton
                label={`${selectedPreset.name || "프리셋"} 삭제`}
                className="workspace-preset-delete"
                onClick={() => setDeleting(true)}
              >
                <Trash2 size={15} />
              </IconButton>
              <Button
                className="dialog-action"
                leadingIcon={<Plus size={14} />}
                aria-label="프리셋 추가"
                onClick={addPreset}
              >
                프리셋 추가
              </Button>
            </div>

            <div className="workspace-preset-meta">
              <div>
                <label htmlFor="starter-preset-name">프리셋 이름</label>
                <div>
                  <IconPicker
                    icon={selectedPreset.icon}
                    size={20}
                    onChange={(icon) => onChange(selectedPreset.id, { icon })}
                  />
                  <Input
                    id="starter-preset-name"
                    ref={nameInputRef}
                    value={selectedPreset.name}
                    placeholder="프리셋 이름"
                    maxLength={24}
                    readOnly={pending}
                    aria-label="프리셋 표시 이름"
                    onChange={(event) =>
                      onChange(selectedPreset.id, { name: event.target.value })
                    }
                  />
                </div>
              </div>
              <label>
                <span>새 페이지 제목</span>
                <Input
                  value={selectedPreset.pageTitle}
                  placeholder="제목 없음"
                  maxLength={80}
                  readOnly={pending}
                  aria-label="프리셋 페이지 제목"
                  onChange={(event) =>
                    onChange(selectedPreset.id, {
                      pageTitle: event.target.value,
                    })
                  }
                />
              </label>
            </div>

            <Suspense fallback="미리보기 불러오는 중…">
              <div className="workspace-preset-content-heading">
                <strong>미리보기</strong>
                <span title={selectedPreset.sourceFileName}>
                  {selectedPreset.sourceFileName}
                </span>
                <Button
                  leadingIcon={<Upload size={14} />}
                  variant="ghost"
                  size="small"
                  disabled={pending}
                  data-nodi-tooltip="Nodi JSON 파일 선택 또는 끌어놓기 (최대 5MB)"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {selectedPreset.sourceFileName ? "JSON 교체" : "JSON 업로드"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept="application/json,.json"
                  aria-label="프리셋 JSON 파일"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void importJsonFile(file);
                  }}
                />
              </div>
              <div
                className="workspace-preset-json-dropzone"
                data-dragging={isDraggingFile}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes("Files")) return;
                  event.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={(event) => {
                  if (
                    !(
                      event.relatedTarget instanceof Node &&
                      event.currentTarget.contains(event.relatedTarget)
                    )
                  )
                    setIsDraggingFile(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDraggingFile(false);
                  const file = event.dataTransfer.files[0];
                  if (file) void importJsonFile(file);
                }}
              >
                <div
                  key={selectedPreset.id}
                  className="workspace-preset-preview"
                  tabIndex={0}
                  aria-label="새 페이지 미리보기"
                  role="region"
                >
                  <h3>
                    <PageGlyph icon={selectedPreset.icon} size={24} />
                    {selectedPreset.pageTitle.trim() || "제목 없음"}
                  </h3>
                  <PresetPreview
                    blocks={selectedPreset.blocks}
                    theme={theme}
                    onInvalid={setInvalid}
                    validate={validate}
                  />
                </div>
              </div>
            </Suspense>
            {deleting && (
              <ConfirmDialog
                ariaLabel="프리셋 삭제"
                title={`‘${selectedPreset.name.trim() || "이름 없는 프리셋"}’ 프리셋을 삭제할까요?`}
                description="이 프리셋으로 만든 페이지는 그대로 남아요."
                confirmLabel="삭제"
                onCancel={() => setDeleting(false)}
                onConfirm={() => {
                  setDeleting(false);
                  onDelete(selectedPreset.id);
                }}
              />
            )}
            {importFeedback &&
              (importFeedback.kind === "error" || !invalid) && (
                <p
                  className={`workspace-preset-import-feedback is-${importFeedback.kind}`}
                  role="status"
                >
                  {importFeedback.kind === "success" ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <XCircle size={14} />
                  )}
                  {importFeedback.text}
                </p>
              )}
          </>
        ) : (
          <div className="workspace-preset-empty">
            <FileText size={24} />
            <strong>저장한 프리셋이 없어요.</strong>
            <Button
              className="dialog-action"
              leadingIcon={<Plus size={14} />}
              onClick={addPreset}
            >
              첫 프리셋 만들기
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
