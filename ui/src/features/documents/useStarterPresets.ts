import { useRef, useState } from "react";
import { readStarterPresets, type StarterPreset } from "../../starter-presets";
import { DEFAULT_TAG_OPTIONS, type TagOption } from "../../types";

export function useStarterPresets() {
  const [starterPresets, setStarterPresets] =
    useState<StarterPreset[]>(readStarterPresets);
  const [tagOptions, setTagOptions] =
    useState<TagOption[]>(DEFAULT_TAG_OPTIONS);
  const [starterDockPageId, setStarterDockPageId] = useState<string | null>(
    null,
  );
  const [selectedStarterPreset, setSelectedStarterPreset] = useState<
    string | null
  >(null);
  const presetApplyVersionRef = useRef(0);

  return {
    starterPresets,
    setStarterPresets,
    tagOptions,
    setTagOptions,
    starterDockPageId,
    setStarterDockPageId,
    selectedStarterPreset,
    setSelectedStarterPreset,
    presetApplyVersionRef,
  };
}
