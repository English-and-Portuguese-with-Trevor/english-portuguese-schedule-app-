// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell, LANDING_URL } from "@/components/app-shell";
import type { Role } from "@/lib/types";

const logout = vi.fn();
vi.mock("@/lib/actions/auth", () => ({ logout: () => logout() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/bookings" }));
vi.mock("@/components/notices", () => ({ Notices: () => null }));

function renderShell(role: Role, classPackage: number | null = null, learningLanguage: string | null = null) {
  render(
    <AppShell role={role} fullName="Trevor List" email="trevor@example.com" classPackage={classPackage} learningLanguage={learningLanguage}>
      <p>Page content</p>
    </AppShell>,
  );
  return userEvent.setup();
}

beforeEach(() => logout.mockClear());

describe("AppShell", () => {
  it("links the wordmark to the main website", () => {
    renderShell("student");
    expect(
      screen.getByRole("link", { name: /English & Portuguese With Trevor/ }),
    ).toHaveAttribute("href", LANDING_URL);
  });

  it("gives students no admin navigation", () => {
    renderShell("student");
    expect(
      screen.queryByRole("navigation", { name: /^Admin/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("gives admins every section without scrolling, on wide screens and phones", () => {
    renderShell("admin");
    const navs = screen.getAllByRole("navigation", { name: /^Admin/ });
    expect(navs).toHaveLength(2); // header tabs (wide) and bottom bar (phone)
    for (const nav of navs) {
      const links = within(nav).getAllByRole("link");
      expect(links.map((l) => l.textContent)).toEqual([
        "Today",
        "Overview",
        "Availability",
        "Bookings",
        "Calendar",
        "Users",
        "Notes",
      ]);
      expect(nav.className).not.toMatch(/overflow-x-auto/);
      expect(
        within(nav).getByRole("link", { name: "Bookings" }),
      ).toHaveAttribute("aria-current", "page");
    }
  });

  it("shows My notes only to private students", async () => {
    const user = renderShell("student");
    await user.click(await screen.findByRole("button", { name: "Hi, Trevor" }));
    expect(within(screen.getByRole("menu")).queryByRole("menuitem", { name: "My notes" })).not.toBeInTheDocument();
  });

  it("shows Tools to Portuguese learners only", async () => {
    const user = renderShell("student", null, "Portuguese");
    await user.click(await screen.findByRole("button", { name: "Hi, Trevor" }));
    expect(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Tools" })).toHaveAttribute(
      "href",
      "https://englishandportuguesewithtrevor.com/lessons/#/tools",
    );
  });

  it("hides Tools from English learners", async () => {
    const user = renderShell("student", null, "English");
    await user.click(await screen.findByRole("button", { name: "Hi, Trevor" }));
    expect(within(screen.getByRole("menu")).queryByRole("menuitem", { name: "Tools" })).not.toBeInTheDocument();
  });

  it("has the same account menu as the other sites", async () => {
    const user = renderShell("student", 8);
    expect(screen.queryByText("Log out")).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Hi, Trevor" }));
    const menu = screen.getByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Daily puzzles", "Articles", "Home", "My progress", "My notes", "Learn", "My Path", "Tools", "Schedule a class", "App start", "Settings", "Log out"]);
    expect(
      within(menu).getByRole("menuitem", { name: "Home" }),
    ).toHaveAttribute("href", LANDING_URL);
    expect(
      within(menu).getByRole("menuitem", { name: "My notes" }),
    ).toHaveAttribute("href", "https://englishandportuguesewithtrevor.com/notebook/");
    expect(
      within(menu).getByRole("menuitem", { name: "My progress" }),
    ).toHaveAttribute("href", "https://englishandportuguesewithtrevor.com/notebook/#/progress");
    expect(
      within(menu).getByRole("menuitem", { name: "Settings" }),
    ).toHaveAttribute("href", "/settings");

    expect(
      within(menu).getByRole("menuitem", { name: "Daily puzzles" }),
    ).toHaveAttribute("href", "https://englishandportuguesewithtrevor.com/dailies/");

    // Learn folds the learning sites into a sub-menu.
    await user.click(within(menu).getByRole("menuitem", { name: "Learn" }));
    await screen.findByRole("menuitem", { name: "Lessons" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(
      expect.arrayContaining(["Lessons", "Flashcards", "Activities", "Conversations"]),
    );

    await user.click(within(menu).getByRole("menuitem", { name: "Log out" }));
    expect(logout).toHaveBeenCalledOnce();
  });

  it("shows admins a bell with the number of new alerts", () => {
    render(
      <AppShell role="admin" fullName="Trevor List" email="trevor@example.com" unreadAlerts={3}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: "Alerts, 3 new" })).toHaveAttribute("href", "/admin/alerts");
  });

  it("shows students no bell", () => {
    renderShell("student");
    expect(screen.queryByRole("link", { name: /^Alerts/ })).not.toBeInTheDocument();
  });
});
