import { lazy, Suspense, useRef } from "react";
import type { PresetDraft } from "../presets/PresetLibrary";
import type { AssistantDraft } from "../assistant/AssistantWorkspace";
import type { useWorkspaceController } from "./useWorkspaceController";

const AssistantWorkspace = lazy(async () => ({
  default: (await import("../assistant/AssistantWorkspace")).AssistantWorkspace,
}));
const PresetLibrary = lazy(async () => ({
  default: (await import("../presets/PresetLibrary")).PresetLibrary,
}));

export function WorkspaceTools({
  userId,
  controller,
}: {
  userId: string;
  controller: ReturnType<typeof useWorkspaceController>;
}) {
  const {
    account,
    panels,
    documents,
    notices,
    theme,
    starter,
    creation,
    saveStarterPresets,
  } = controller;
  // Keep unsaved drafts in memory across navigation. The account-keyed parent
  // discards them on sign-out. Each tool owns its dialogs and running requests.
  const draft = useRef<AssistantDraft>({
    task: "summary",
    text: "",
    label: "",
    request: "",
  });
  const presetDraft = useRef<PresetDraft | null>(null);
  const section = panels.workspaceSection;
  if (
    (section !== "assistant" && section !== "presets") ||
    account.loggingOut ||
    account.authenticating
  )
    return null;
  return (
    <Suspense
      key={section}
      fallback={
        <div className="workspace-tool-loading" role="status">
          불러오는 중…
        </div>
      }
    >
      {section === "assistant" ? (
        <AssistantWorkspace
          userId={userId}
          pages={documents.pages}
          onCreatePage={creation.createFromText}
          onNotice={notices.setNotice}
          draft={draft}
        />
      ) : (
        <PresetLibrary
          draftRef={presetDraft}
          userId={userId}
          theme={theme.appTheme}
          presets={starter.starterPresets}
          pages={documents.pages}
          onChange={saveStarterPresets}
          onCreatePage={creation.createFromPreset}
        />
      )}
    </Suspense>
  );
}
