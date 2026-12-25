import { useState } from "react";
import {
  conflictLabel,
  type ConflictChoices,
  type DatabaseConflict,
} from "../../database-merge";
import type { DatabaseState } from "./database-model";

export function DatabaseConflictPanel({
  items,
  database,
  disabled,
  onResolve,
}: {
  items: DatabaseConflict[];
  database: DatabaseState;
  disabled: boolean;
  onResolve: (choices: ConflictChoices) => void;
}) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<ConflictChoices>({});
  const value = (input: unknown) =>
    input === undefined
      ? "삭제됨"
      : typeof input === "string"
        ? input || "빈 값"
        : JSON.stringify(input, null, 2);
  return (
    <section className="database-sync-conflict" aria-label="표 변경 충돌">
      <p role="status">
        동시에 변경한 내용이 있어요. 선택한 내용을 저장하기 전까지 초안을
        보관합니다.
      </p>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "비교 접기" : "변경 비교"}
      </button>
      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onResolve(choices);
          }}
        >
          {items.map((item, index) => (
            <fieldset key={item.key} disabled={disabled}>
              <legend>{conflictLabel(item, database)}</legend>
              {(["local", "remote"] as const).map((side) => (
                <label key={side}>
                  <input
                    type="radio"
                    name={`conflict-${index}`}
                    checked={choices[item.key] === side}
                    onChange={() =>
                      setChoices((current) => ({
                        ...current,
                        [item.key]: side,
                      }))
                    }
                  />
                  {side === "local" ? "내 변경" : "서버 변경"}
                  <pre>{value(item[side])}</pre>
                </label>
              ))}
            </fieldset>
          ))}
          <button
            type="submit"
            disabled={disabled || items.some((item) => !choices[item.key])}
          >
            선택한 내용 저장
          </button>
        </form>
      )}
    </section>
  );
}
