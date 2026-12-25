import {
  AlignLeft,
  ListChecks,
  MessageSquareText,
  PenLine,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { navigate } from "../../components/ui/button-navigation";
import { Select } from "../../components/ui/select";
import { formats, tasks, type Task } from "./ollama";

const icons = {
  summary: AlignLeft,
  actions: ListChecks,
  polish: PenLine,
  custom: MessageSquareText,
};

export function TaskBar({
  task,
  format,
  disabled,
  onChange,
  onFormat,
  hasReference,
  requestLength,
  onReference,
}: {
  task: Task;
  format: number;
  disabled: boolean;
  onChange: (task: Task) => void;
  onFormat: (format: number) => void;
  hasReference: boolean;
  requestLength: number;
  onReference: () => void;
}) {
  const choices = formats[task];
  return (
    <div className="assistant-toolbar">
      <div
        className="assistant-tasks"
        role="group"
        aria-label="작업 선택"
        onKeyDown={navigate}
      >
        {(Object.keys(tasks) as Task[]).map((id) => {
          const Icon = icons[id];
          return (
            <button
              type="button"
              aria-pressed={task === id}
              disabled={disabled}
              key={id}
              onClick={() => onChange(id)}
            >
              <Icon size={16} aria-hidden />
              {tasks[id].label}
            </button>
          );
        })}
      </div>
      {choices.length > 0 ? (
        <div className="assistant-format-row">
          <span aria-hidden>{tasks[task].label} 방식</span>
          <Select
            key={task}
            ariaLabel={tasks[task].label + " 방식"}
            className="assistant-format"
            options={choices.map(({ label }, index) => ({
              label,
              value: String(index),
            }))}
            value={String(format)}
            onValueChange={(value) => onFormat(Number(value))}
            disabled={disabled}
            align="end"
          />
        </div>
      ) : hasReference ? (
        <div className="assistant-format-row assistant-request-count">
          <span>요청 길이</span>
          {requestLength.toLocaleString("ko-KR")} / 2,000자
        </div>
      ) : (
        <Button
          size="small"
          className="assistant-reference-toggle"
          disabled={disabled}
          onClick={onReference}
        >
          참고할 글 추가
        </Button>
      )}
    </div>
  );
}
