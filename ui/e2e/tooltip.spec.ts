import { expect, test, type Page } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function openNote(page: Page) {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  return {
    focus: page.locator(".topbar .focus-trigger"),
    favorite: page.locator('.topbar button[aria-label^="즐겨찾기"]'),
    settings: page.locator(".topbar .page-settings-trigger"),
    tip: page.locator(".nodi-tooltip"),
  };
}

test("each adjacent icon fades in and out, including the last one", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { focus, favorite, settings, tip } = await openNote(page);
  // Observe the browser's transitions instead of taking a timed screenshot.
  const events = await page.evaluateHandle(() => {
    const changes: string[] = [];
    document.addEventListener("transitionstart", (event) => {
      const el = event.target;
      if (
        event.propertyName !== "opacity" ||
        !(el instanceof HTMLElement) ||
        !el.matches(".nodi-tooltip")
      )
        return;
      changes.push(
        (el.ariaHidden === "true" ? "out " : "in ") + el.textContent,
      );
    });
    return changes;
  });
  const expected: string[] = [];
  for (const trigger of [focus, favorite, settings]) {
    const text = await trigger.getAttribute("data-nodi-tooltip");
    await trigger.hover();
    await expect(tip).toHaveText(text!);
    await expect(tip).toHaveCSS("opacity", "1");
    await expect(trigger).toHaveAttribute(
      "aria-describedby",
      "nodi-global-tooltip",
    );
    expected.push("in " + text, "out " + text);
  }
  await page.mouse.move(500, 230);
  await expect(tip).toHaveCount(0);
  await expect(settings).not.toHaveAttribute("aria-describedby");
  expect(await events.jsonValue()).toEqual(expected);
});

test("rapid re-entry cancels a pending switch and restores the original description", async ({
  page,
}) => {
  const { focus, settings, tip } = await openNote(page);
  await focus.evaluate((el) => el.setAttribute("aria-describedby", "existing"));
  await focus.hover();
  await expect(tip).toHaveCSS("opacity", "1");
  await expect(focus).toHaveAttribute(
    "aria-describedby",
    "existing nodi-global-tooltip",
  );
  await page.evaluate(() => {
    const first = document.querySelector<HTMLElement>(
      ".topbar .focus-trigger",
    )!;
    const second = document.querySelector<HTMLElement>(
      ".topbar .page-settings-trigger",
    )!;
    for (const [from, to] of [
      [first, second],
      [second, first],
    ]) {
      from.dispatchEvent(
        new MouseEvent("mouseout", { bubbles: true, relatedTarget: to }),
      );
      to.dispatchEvent(
        new MouseEvent("mouseover", { bubbles: true, relatedTarget: from }),
      );
    }
  });
  // Both the old exit and the scheduled switch would have finished by now.
  await page.waitForTimeout(360);
  await expect(tip).toHaveText("집중 모드");
  await expect(tip).toHaveCSS("opacity", "1");
  await expect(settings).not.toHaveAttribute("aria-describedby");
  await page.keyboard.press("Escape");
  await expect(focus).toHaveAttribute("aria-describedby", "existing");
  await expect(tip).toHaveCount(0);
});

test("reduced motion skips transitions and clears keyboard tooltips", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { focus, settings, tip } = await openNote(page);
  await focus.focus();
  await expect(tip).toHaveText("집중 모드");
  await settings.focus();
  await expect(tip).toHaveText("페이지 설정");
  expect(await tip.evaluate((el) => el.getAnimations().length)).toBe(0);
  await settings.blur();
  await expect(tip).toHaveCount(0);
});
