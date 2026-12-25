import { CalendarDays, ListPlus, PencilLine, Plus } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import type { StoredPage } from "../../page-store";
import { formatHomeMemoDate } from "../workspace/home-model";
import { summarizeTasks } from "./home-tasks";
import type { HomeWritingAction } from "./home-writing";
import { HomeScene } from "./HomeScene";

function MemoDate({ onInsert }: { onInsert?: () => void }) {
  const [date, setDate] = useState(formatHomeMemoDate);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      setDate(formatHomeMemoDate());
      timer = window.setTimeout(refresh, next.getTime() - Date.now());
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const label = (
    <>
      <CalendarDays size={15} aria-hidden />
      {date}
    </>
  );
  return onInsert ? (
    <button
      className="memo-date"
      type="button"
      aria-label={`${date} 오늘 날짜 넣기`}
      data-nodi-tooltip="메모 끝에 오늘 날짜 넣기"
      onClick={onInsert}
    >
      {label}
    </button>
  ) : (
    <div className="memo-date">{label}</div>
  );
}

function TaskProgress({ blocks }: Pick<StoredPage, "blocks">) {
  const { done, total } = summarizeTasks(blocks);
  if (!total) return null;
  return (
    <div
      className="home-task-progress"
      data-complete={done === total || undefined}
      role="progressbar"
      aria-label="홈 메모 할 일"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuetext={`${total}개 중 ${done}개 완료`}
    >
      <span>홈 할 일</span>
      <span className="home-task-rail">
        <span style={{ transform: `scaleX(${done / total})` }} />
      </span>
      <span className="home-task-count">
        <b>{done}</b> / {total}
      </span>
    </div>
  );
}

type HomeHeadingProps = Pick<StoredPage, "title" | "blocks"> & {
  titleRef: RefObject<HTMLInputElement | null>;
  onTitleChange: (value: string) => void;
  editable: boolean;
  showTools: boolean;
  jumpSlot: (element: HTMLDivElement | null) => void;
  onStart: (action?: HomeWritingAction) => void;
  onCreate: () => void;
};

export function HomeHeading({
  title,
  titleRef,
  onTitleChange,
  blocks,
  editable,
  showTools,
  jumpSlot,
  onStart,
  onCreate,
}: HomeHeadingProps) {
  return (
    <header className="memo-heading">
      <div className="home-intro">
        <div className="home-title">
          <MemoDate
            onInsert={showTools && editable ? () => onStart("date") : undefined}
          />
          <Input
            appearance="inline"
            ref={titleRef}
            className="title-input"
            value={title}
            placeholder="홈 제목"
            aria-label="홈 제목"
            onChange={(event) => onTitleChange(event.target.value)}
            disabled={!editable}
          />
        </div>
        {showTools && <HomeScene />}
      </div>
      {showTools && (
        <div className="home-tools">
          <div className="home-actions">
            <Button
              size="small"
              variant="primary"
              disabled={!editable}
              onClick={() => onStart()}
              leadingIcon={<PencilLine size={15} />}
            >
              메모 시작
            </Button>
            <Button
              size="small"
              disabled={!editable}
              onClick={() => onStart("task")}
              leadingIcon={<ListPlus size={16} />}
            >
              할 일 추가
            </Button>
            <Button
              size="small"
              aria-label="홈에서 새 페이지 만들기"
              onClick={onCreate}
              leadingIcon={<Plus size={16} />}
            >
              새 페이지
            </Button>
          </div>
          <div className="home-tools-end" ref={jumpSlot}>
            <TaskProgress blocks={blocks} />
          </div>
        </div>
      )}
    </header>
  );
}
