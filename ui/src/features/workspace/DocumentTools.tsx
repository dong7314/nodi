import * as Popover from "@radix-ui/react-popover";
import {
  ChevronRight,
  Download,
  Ellipsis,
  Image,
  Keyboard,
} from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { shortcuts } from "../../keyboard-shortcuts";

export function DocumentTools({
  exportJson,
  showCovers,
  changeCoverVisibility,
  editable,
}: {
  exportJson?: () => void;
  showCovers: boolean;
  changeCoverVisibility?: (visible: boolean) => void;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!editable && !changeCoverVisibility && !exportJson) return null;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button className="icon-button" aria-label="더 보기">
          <Ellipsis size={19} />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="document-tools"
          align="end"
          sideOffset={5}
          collisionPadding={12}
          aria-label="문서 메뉴"
        >
          {changeCoverVisibility && (
            <button
              type="button"
              onClick={() => {
                changeCoverVisibility(!showCovers);
                setOpen(false);
              }}
            >
              <Image size={15} />{" "}
              {showCovers ? "문서 커버 숨기기" : "문서 커버 보기"}
            </button>
          )}
          {exportJson && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                exportJson();
              }}
            >
              <Download size={15} />
              내보내기 <small>JSON</small>
            </button>
          )}
          {editable && <EditingTips />}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function EditingTips() {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();

  return (
    <>
      <button
        type="button"
        className="editing-tips"
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={() => setExpanded((value) => !value)}
      >
        <Keyboard size={15} /> 편집 도움말 <ChevronRight size={13} />
      </button>
      <div id={contentId} className="editing-tips-content" inert={!expanded}>
        <div>
          <dl>
            <dt>
              <kbd>/</kbd>
            </dt>
            <dd>블록 추가</dd>
            <dt>여백 드래그</dt>
            <dd>여러 블록 선택</dd>
            <dt>{shortcuts.extendSelection}</dt>
            <dd>선택 범위 확장</dd>
            <dt>핸들 드래그</dt>
            <dd>선택 블록 이동</dd>
          </dl>
        </div>
      </div>
    </>
  );
}
