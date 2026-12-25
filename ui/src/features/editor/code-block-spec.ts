import { createCodeBlockSpec } from "@blocknote/core";
import { createHighlighter } from "shiki";
import { APP_NOTICE_EVENT } from "../../attachment-storage";
import { isComposingKey } from "../../ime";
import { SEARCH_DELAY_MS } from "../search/search-delay";
import {
  CODE_BLOCK_LANGUAGES,
  CODE_BLOCK_LANGUAGE_OPTIONS,
} from "./code-languages";

let closeActiveCodeLanguageMenu: (() => void) | null = null;

async function writeClipboardText(value: string) {
  if (navigator.clipboard?.writeText) {
    let timeoutId: number | undefined;
    try {
      await Promise.race([
        navigator.clipboard.writeText(value),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error("Clipboard permission timed out")),
            700,
          );
        }),
      ]);
      return;
    } catch {
      // Fall through to the legacy copy path when permission is denied or delayed.
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Clipboard copy failed");
}

async function createNodiCodeHighlighter() {
  const highlighter = await createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [],
  });
  const codeToTokens = highlighter.codeToTokens.bind(
    highlighter,
  ) as typeof highlighter.codeToTokens;
  highlighter.codeToTokens = ((code, options) => {
    const {
      theme: _theme,
      themes: _themes,
      defaultColor: _defaultColor,
      ...tokenOptions
    } = options as unknown as Record<string, unknown>;
    return codeToTokens(code, {
      ...tokenOptions,
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
      defaultColor: false,
    } as never);
  }) as typeof highlighter.codeToTokens;
  return highlighter;
}

const baseCodeBlockSpec = createCodeBlockSpec({
  defaultLanguage: "text",
  supportedLanguages: CODE_BLOCK_LANGUAGES,
  createHighlighter: createNodiCodeHighlighter,
});

const baseCodeBlockRender = baseCodeBlockSpec.implementation.render;

const nodiCodeBlockRender: typeof baseCodeBlockRender = function (
  block,
  editor,
) {
  const rendered = baseCodeBlockRender.call(this, block, editor);
  const fragment = rendered.dom as DocumentFragment;
  const toolbar = fragment.firstElementChild as HTMLDivElement | null;
  const code = rendered.contentDOM as HTMLElement | undefined;

  if (!toolbar || !code) return rendered;

  toolbar.className = "nodi-code-block-toolbar";
  const languageSelect = toolbar.querySelector("select");
  let languageTrigger: HTMLButtonElement | null = null;
  let languageMenu: HTMLDivElement | null = null;
  let closeLanguageMenu: (() => void) | null = null;
  const stopLanguagePickerEvent = (event: Event) => event.stopPropagation();

  if (languageSelect) {
    const selectedLanguage = CODE_BLOCK_LANGUAGES[block.props.language]
      ? block.props.language
      : "text";
    const languagePicker = document.createElement("div");
    languagePicker.className = "nodi-code-language-picker";
    languagePicker.contentEditable = "false";
    languageTrigger = document.createElement("button");
    languageTrigger.type = "button";
    languageTrigger.className =
      "shadcn-select-trigger nodi-code-language-trigger";
    languageTrigger.disabled = !editor.isEditable;
    languageTrigger.setAttribute("role", "combobox");
    languageTrigger.setAttribute("aria-label", "코드 언어");
    languageTrigger.setAttribute("aria-haspopup", "listbox");
    languageTrigger.setAttribute(
      "aria-controls",
      `nodi-code-language-menu-${block.id}`,
    );

    const languageLabel = document.createElement("span");
    languageLabel.textContent = CODE_BLOCK_LANGUAGES[selectedLanguage].name;
    const languageChevron = document.createElement("span");
    languageChevron.className = "nodi-code-language-chevron";
    languageChevron.setAttribute("aria-hidden", "true");
    languageTrigger.append(languageLabel, languageChevron);
    languagePicker.appendChild(languageTrigger);
    languageSelect.replaceWith(languagePicker);

    let searchTimer: number | undefined;
    const cancelSearch = () => {
      window.clearTimeout(searchTimer);
      searchTimer = undefined;
    };
    const removeLanguageMenu = () => {
      const menu = languageMenu;
      if (!menu) return;
      cancelSearch();
      languageMenu = null;
      if (closeActiveCodeLanguageMenu === closeLanguageMenu)
        closeActiveCodeLanguageMenu = null;
      document.removeEventListener(
        "pointerdown",
        handleLanguageMenuOutsidePointer,
        true,
      );
      document.removeEventListener("keydown", handleLanguageMenuKeyDown, true);
      window.removeEventListener("resize", removeLanguageMenu);
      window.removeEventListener("scroll", handleLanguageMenuScroll, true);
      menu.dataset.state = "closed";
      window.setTimeout(() => menu.remove(), 120);
    };
    const handleLanguageMenuOutsidePointer = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (
        target &&
        (languageMenu?.contains(target) || languageTrigger?.contains(target))
      )
        return;
      removeLanguageMenu();
    };
    const handleLanguageMenuKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        removeLanguageMenu();
        languageTrigger?.focus();
        return;
      }
      if (event.key === "Tab") {
        removeLanguageMenu();
        return;
      }
      if (event.target instanceof HTMLInputElement) return;
      if (
        !languageMenu ||
        !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
      )
        return;
      const items = Array.from(
        languageMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'),
      ).filter((item) => !item.hidden);
      if (items.length === 0) return;
      const currentIndex = items.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      const nextIndex =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : event.key === "ArrowUp"
              ? currentIndex <= 0
                ? items.length - 1
                : currentIndex - 1
              : (currentIndex + 1) % items.length;
      event.preventDefault();
      event.stopPropagation();
      items[nextIndex]?.focus();
    };
    const handleLanguageMenuScroll = (event: Event) => {
      if (event.target instanceof Node && languageMenu?.contains(event.target))
        return;
      removeLanguageMenu();
    };
    const positionLanguageMenu = (menu: HTMLDivElement) => {
      if (!languageTrigger) return;
      const triggerRect = languageTrigger.getBoundingClientRect();
      const viewportPadding = 10;
      const menuWidth = 188;
      menu.style.left = `${Math.min(
        window.innerWidth - menuWidth - viewportPadding,
        Math.max(viewportPadding, triggerRect.left),
      )}px`;
      menu.style.top = `${triggerRect.bottom + 5}px`;
      const menuRect = menu.getBoundingClientRect();
      if (
        menuRect.bottom > window.innerHeight - viewportPadding &&
        triggerRect.top > menuRect.height + viewportPadding
      ) {
        menu.style.top = `${triggerRect.top - menuRect.height - 5}px`;
        menu.dataset.side = "top";
      } else {
        menu.dataset.side = "bottom";
      }
    };
    const openLanguageMenu = () => {
      if (!languageTrigger || languageTrigger.disabled || languageMenu) return;
      closeActiveCodeLanguageMenu?.();

      const menu = document.createElement("div");
      menu.id = `nodi-code-language-menu-${block.id}`;
      menu.className = "shadcn-select-content nodi-code-language-menu";
      menu.contentEditable = "false";
      menu.dataset.state = "open";
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", "코드 언어 선택");
      const searchWrap = document.createElement("label");
      searchWrap.className = "ui-search-input nodi-code-language-search";
      const searchIcon = document.createElement("span");
      searchIcon.setAttribute("aria-hidden", "true");
      searchIcon.textContent = "⌕";
      const searchInput = document.createElement("input");
      searchInput.type = "search";
      searchInput.placeholder = "언어 검색";
      searchInput.setAttribute("aria-label", "코드 언어 검색");
      searchWrap.append(searchIcon, searchInput);
      const viewport = document.createElement("div");
      viewport.className = "shadcn-select-viewport";
      let selectedItem: HTMLButtonElement | null = null;

      CODE_BLOCK_LANGUAGE_OPTIONS.forEach((option) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "shadcn-select-item";
        item.dataset.search = [
          option.label,
          option.value,
          ...(CODE_BLOCK_LANGUAGES[option.value].aliases ?? []),
        ]
          .join(" ")
          .toLocaleLowerCase("ko-KR");
        item.setAttribute("role", "option");
        item.setAttribute(
          "aria-selected",
          String(option.value === selectedLanguage),
        );
        const itemLabel = document.createElement("span");
        itemLabel.className = "shadcn-select-item-label";
        itemLabel.textContent = option.label;
        const itemCheck = document.createElement("span");
        itemCheck.className = "nodi-code-language-check";
        itemCheck.setAttribute("aria-hidden", "true");
        itemCheck.textContent = "✓";
        item.append(itemLabel, itemCheck);
        if (option.value === selectedLanguage) selectedItem = item;
        item.addEventListener("pointerdown", stopLanguagePickerEvent);
        item.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (languageMenu !== menu) return;
          if (searchTimer !== undefined) filterLanguages();
          if (item.hidden) {
            searchInput.focus();
            return;
          }
          removeLanguageMenu();
          if (option.value !== selectedLanguage) {
            editor.updateBlock(block.id, { props: { language: option.value } });
          }
        });
        viewport.appendChild(item);
      });

      const emptyResult = document.createElement("span");
      emptyResult.className = "nodi-code-language-empty";
      emptyResult.textContent = "일치하는 언어가 없습니다.";
      emptyResult.hidden = true;
      const filterLanguages = () => {
        cancelSearch();
        const query = searchInput.value.trim().toLocaleLowerCase("ko-KR");
        let visibleCount = 0;
        viewport
          .querySelectorAll<HTMLButtonElement>('[role="option"]')
          .forEach((item) => {
            const visible = !query || item.dataset.search?.includes(query);
            item.hidden = !visible;
            if (visible) visibleCount += 1;
          });
        emptyResult.hidden = visibleCount > 0;
      };
      searchInput.addEventListener("input", () => {
        if (languageMenu !== menu) return;
        if (!searchInput.value.trim()) return filterLanguages();
        cancelSearch();
        searchTimer = window.setTimeout(filterLanguages, SEARCH_DELAY_MS);
      });
      searchInput.addEventListener("pointerdown", stopLanguagePickerEvent);
      searchInput.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (languageMenu !== menu || isComposingKey(event)) return;
        if (event.key === "Escape") {
          event.preventDefault();
          removeLanguageMenu();
          languageTrigger?.focus();
          return;
        }
        if (event.key !== "ArrowDown") return;
        if (searchTimer !== undefined) filterLanguages();
        const firstVisibleItem = Array.from(
          viewport.querySelectorAll<HTMLButtonElement>('[role="option"]'),
        ).find((item) => !item.hidden);
        if (firstVisibleItem) {
          event.preventDefault();
          firstVisibleItem.focus();
        }
      });
      menu.append(searchWrap, viewport, emptyResult);
      document.body.appendChild(menu);
      languageMenu = menu;
      closeLanguageMenu = removeLanguageMenu;
      closeActiveCodeLanguageMenu = removeLanguageMenu;
      document.addEventListener(
        "pointerdown",
        handleLanguageMenuOutsidePointer,
        true,
      );
      document.addEventListener("keydown", handleLanguageMenuKeyDown, true);
      window.addEventListener("resize", removeLanguageMenu);
      window.addEventListener("scroll", handleLanguageMenuScroll, true);
      positionLanguageMenu(menu);
      window.requestAnimationFrame(() => {
        if (languageMenu !== menu) return;
        searchInput.focus();
        selectedItem?.scrollIntoView({ block: "nearest" });
      });
    };
    const handleLanguageTriggerClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (languageMenu) removeLanguageMenu();
      else openLanguageMenu();
    };
    const handleLanguageTriggerKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      event.stopPropagation();
      if (
        event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown"
      ) {
        event.preventDefault();
        openLanguageMenu();
      } else if (event.key === "Escape") {
        removeLanguageMenu();
      }
    };
    languageTrigger.addEventListener("pointerdown", stopLanguagePickerEvent);
    languageTrigger.addEventListener("mousedown", stopLanguagePickerEvent);
    languageTrigger.addEventListener("click", handleLanguageTriggerClick);
    languageTrigger.addEventListener("keydown", handleLanguageTriggerKeyDown);
  }

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "nodi-code-copy-button";
  copyButton.contentEditable = "false";
  copyButton.setAttribute("aria-label", "코드 복사");
  copyButton.setAttribute("data-nodi-tooltip", "코드 복사");

  const copyIcon = document.createElement("span");
  copyIcon.className = "nodi-code-copy-icon";
  copyIcon.setAttribute("aria-hidden", "true");
  const copyLabel = document.createElement("span");
  copyLabel.textContent = "복사";
  copyButton.append(copyIcon, copyLabel);
  toolbar.appendChild(copyButton);

  const handleCopyPointerDown = (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const handleCopy = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await writeClipboardText(code.textContent ?? "");
      window.dispatchEvent(
        new CustomEvent(APP_NOTICE_EVENT, {
          detail: "코드를 클립보드에 복사했어요",
        }),
      );
    } catch {
      window.dispatchEvent(
        new CustomEvent(APP_NOTICE_EVENT, {
          detail: "이 환경에서는 코드 복사를 지원하지 않아요",
        }),
      );
    }
  };
  copyButton.addEventListener("pointerdown", handleCopyPointerDown);
  copyButton.addEventListener("click", handleCopy);

  const originalDestroy = rendered.destroy;
  return {
    ...rendered,
    destroy: () => {
      closeLanguageMenu?.();
      languageTrigger?.removeEventListener(
        "pointerdown",
        stopLanguagePickerEvent,
      );
      languageTrigger?.removeEventListener(
        "mousedown",
        stopLanguagePickerEvent,
      );
      copyButton.removeEventListener("pointerdown", handleCopyPointerDown);
      copyButton.removeEventListener("click", handleCopy);
      originalDestroy?.();
    },
  };
};

export const nodiCodeBlockSpec = {
  ...baseCodeBlockSpec,
  implementation: {
    ...baseCodeBlockSpec.implementation,
    render: nodiCodeBlockRender,
  },
};
