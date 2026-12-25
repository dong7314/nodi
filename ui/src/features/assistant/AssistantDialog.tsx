import * as Dialog from "@radix-ui/react-dialog";
import { Check, ChevronRight, LoaderCircle, RotateCcw } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { navigate } from "../../components/ui/button-navigation";
import { Button } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import {
  connectionError,
  defaultAddress,
  listLocalModels,
  type DiscoveredModel,
  type LocalModel,
} from "./ollama";
import "./assistant-dialog.css";

export function AssistantDialog({
  title,
  icon,
  onClose,
  children,
}: {
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const [trigger] = useState(() => document.activeElement);
  return (
    <Dialog.Root
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="assistant-backdrop" />
        <Dialog.Content
          aria-describedby={undefined}
          className="assistant-dialog"
          onOpenAutoFocus={(event) => {
            const dialog = event.target as HTMLElement;
            const target =
              dialog.querySelector<HTMLButtonElement>(
                ".assistant-model-list [aria-pressed=true]",
              ) ?? dialog.querySelector("input");
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger instanceof HTMLElement && trigger.isConnected)
              trigger.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
          }}
        >
          <header>
            <Dialog.Title>
              {icon}
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <DialogCloseButton label="닫기" />
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function formatSize(bytes: number) {
  const unit = bytes >= 1e9 ? "GB" : bytes >= 1e6 ? "MB" : "KB";
  const size = bytes / (unit === "GB" ? 1e9 : unit === "MB" ? 1e6 : 1e3);
  return (
    size.toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + " " + unit
  );
}

export function ModelSettings({
  model,
  inventory,
  onChange,
}: {
  model: LocalModel | null;
  inventory: RefObject<DiscoveredModel[]>;
  onChange: (value: LocalModel | null) => void;
}) {
  const [address, setAddress] = useState(
    () => model?.address ?? inventory.current[0]?.address ?? defaultAddress,
  );
  // Keep the last inventory for quick switches within this session only.
  // Generation checks the server again before sending any input.
  const [models, setModels] = useState<DiscoveredModel[]>(() =>
    inventory.current.filter((item) => item.address === address),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const server = useRef<HTMLInputElement>(null);
  const selectedModel = models.find(
    (item) => model?.address === item.address && model.name === item.name,
  );
  useEffect(() => () => active.current?.abort(), []);

  function replaceInventory(items: DiscoveredModel[]) {
    inventory.current = items;
    setModels(items);
  }

  function changeAddress(value: string) {
    setAddress(value);
    setError("");
    replaceInventory([]);
  }

  async function connect() {
    if (active.current || !address.trim()) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setLoading(true);
    try {
      const list = await listLocalModels(address, controller.signal);
      if (!controller.signal.aborted) replaceInventory(list);
    } catch (reason) {
      if (!controller.signal.aborted) {
        replaceInventory([]);
        setError(connectionError(reason));
      }
    } finally {
      active.current = null;
      setLoading(false);
    }
  }

  const disconnect = model && (
    <Button
      className="assistant-disconnect-action"
      size="small"
      variant="ghost"
      onClick={() => {
        inventory.current = [];
        onChange(null);
      }}
    >
      연결 해제
    </Button>
  );

  return (
    <div className="assistant-model">
      <form
        className="assistant-server"
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <div className="assistant-field-label">
          <label htmlFor="ollama-address">Ollama 서버 주소</label>
          {address !== defaultAddress && (
            <Button
              variant="ghost"
              size="small"
              disabled={loading}
              leadingIcon={<RotateCcw size={13} />}
              onClick={() => {
                changeAddress(defaultAddress);
                server.current?.focus();
              }}
            >
              기본 주소
            </Button>
          )}
        </div>
        <div className="assistant-server-row">
          <Input
            id="ollama-address"
            ref={server}
            autoCapitalize="off"
            spellCheck={false}
            autoComplete="off"
            inputMode="url"
            placeholder={defaultAddress}
            value={address}
            readOnly={loading}
            aria-describedby={error ? "ollama-error" : undefined}
            onChange={(event) => changeAddress(event.target.value)}
          />
          <Button
            type="submit"
            variant={models.length ? "default" : "primary"}
            disabled={!address.trim() || loading}
            leadingIcon={loading && <LoaderCircle size={14} />}
          >
            {loading ? "조회 중" : models.length ? "새로고침" : "모델 찾기"}
          </Button>
        </div>
        {error ? (
          <p id="ollama-error" role="alert">
            {error}
          </p>
        ) : (
          !models.length && (
            <p>작업을 실행할 때만 이 기기의 모델에 입력한 내용을 보내요.</p>
          )
        )}
      </form>
      <div className="assistant-discovery" data-expanded={!!models.length}>
        <div>
          {!!models.length && (
            <div className="assistant-model-options">
              <div className="assistant-field-label">
                <span role="status">
                  모델 선택 <small>{models.length}</small>
                </span>
                {selectedModel && disconnect}
              </div>
              <div
                className="assistant-model-list"
                role="group"
                aria-label="모델 선택"
                aria-busy={loading}
                onKeyDown={(event) => navigate(event, true)}
              >
                {models.map((item) => {
                  const selected = selectedModel === item;
                  const details = [item.parameterSize, item.quantization]
                    .filter(Boolean)
                    .join(" · ");
                  const size = item.bytes && formatSize(item.bytes);
                  return (
                    <button
                      type="button"
                      key={item.name}
                      disabled={loading}
                      aria-label={item.name}
                      aria-description={
                        [details, size].filter(Boolean).join(", ") || undefined
                      }
                      aria-pressed={selected}
                      onClick={() =>
                        onChange({ name: item.name, address: item.address })
                      }
                    >
                      <span className="assistant-model-info">
                        <span>{item.name}</span>
                        {details && <small>{details}</small>}
                      </span>
                      {size && <small>{size}</small>}
                      {selected ? (
                        <Check size={16} />
                      ) : (
                        <ChevronRight size={16} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      {model && !selectedModel && (
        <footer className="assistant-disconnect">
          <span>선택한 모델</span>
          <strong>{model.name}</strong>
          {disconnect}
        </footer>
      )}
    </div>
  );
}
