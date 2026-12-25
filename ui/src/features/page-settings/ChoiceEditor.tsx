import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { TAG_COLORS } from "../../types";
import type { PropertyChoice } from "./page-settings";
import { choiceKey, colorLabels } from "./property-choices";

export function ChoiceEditor({
  item,
  label,
  options,
  removePrompt,
  onSave,
  onCancel,
  onRemove,
}: {
  item: PropertyChoice;
  label: string;
  options: PropertyChoice[];
  removePrompt?: string;
  onSave: (choice: PropertyChoice) => void;
  onCancel: () => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [color, setColor] = useState(item.color);
  const [removing, setRemoving] = useState(false);
  const duplicate = options.some(
    (o) => o.name !== item.name && choiceKey(o.name) === choiceKey(name),
  );
  const valid = name.trim() && !duplicate;
  const save = () => {
    if (valid) onSave({ name: name.trim(), color });
  };
  if (removing)
    return (
      <div className="property-option-editor-panel">
        <strong>
          {removePrompt ??
            `이 페이지에서 ‘${item.name}’ ${label}를 삭제할까요?`}
        </strong>
        <div className="choice-edit-actions">
          <Button size="small" autoFocus onClick={() => setRemoving(false)}>
            취소
          </Button>
          <Button size="small" variant="danger" onClick={onRemove}>
            삭제
          </Button>
        </div>
      </div>
    );
  return (
    <div className="property-option-editor-panel">
      <Input
        aria-label={label + " 이름"}
        autoFocus
        value={name}
        maxLength={60}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !isComposingKey(event.nativeEvent)) {
            event.preventDefault();
            save();
          }
        }}
      />
      {duplicate && <span role="alert">이미 같은 이름이 있어요.</span>}
      <div className="choice-colors" role="group" aria-label={label + " 색상"}>
        {TAG_COLORS.map((tone) => (
          <button
            type="button"
            key={tone}
            data-tone={tone}
            aria-label={colorLabels[tone]}
            aria-pressed={color === tone}
            onClick={() => setColor(tone)}
          >
            {color === tone && <Check size={14} aria-hidden />}
          </button>
        ))}
      </div>
      <div className="choice-edit-actions">
        <Button
          size="small"
          variant="ghost"
          className="choice-remove"
          onClick={() => setRemoving(true)}
        >
          삭제
        </Button>
        <Button size="small" variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button size="small" variant="primary" disabled={!valid} onClick={save}>
          저장
        </Button>
      </div>
    </div>
  );
}
