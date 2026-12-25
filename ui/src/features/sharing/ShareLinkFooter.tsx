import { Link2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";

type ShareLinkFooterProps = {
  pageLink: string;
  isPublic: boolean;
  accessHint: string;
  onPublicChange: (isPublic: boolean) => void;
  onCopy: () => Promise<boolean>;
};

export function ShareLinkFooter({
  pageLink,
  isPublic,
  accessHint,
  onPublicChange,
  onCopy,
}: ShareLinkFooterProps) {
  const [manualLink, setManualLink] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const copy = async () => {
    if (await onCopy()) {
      setManualLink(null);
    } else if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    } else {
      setManualLink(pageLink);
    }
  };
  return (
    <footer className="sharing-panel-footer">
      <div className="sharing-public-setting">
        <strong>웹에 공개</strong>
        <button
          className="share-access-switch"
          type="button"
          role="switch"
          aria-label="페이지 공개 전환"
          aria-description={accessHint}
          aria-checked={isPublic}
          onClick={() => {
            setManualLink(null);
            onPublicChange(!isPublic);
          }}
        >
          <span />
        </button>
      </div>
      <Button
        className="dialog-action"
        variant="primary"
        leadingIcon={<Link2 size={15} />}
        aria-description={accessHint}
        onClick={() => void copy()}
      >
        링크 복사
      </Button>
      {manualLink === pageLink && (
        <Input
          ref={inputRef}
          aria-label="페이지 링크 주소"
          readOnly
          autoFocus
          value={pageLink}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </footer>
  );
}
