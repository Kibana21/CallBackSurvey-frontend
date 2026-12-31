// AC-F001-023: runtime error pages (route error boundary and global error) are accessible.
import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import GlobalError from "@/app/global-error";
import ProtectedError from "@/app/(protected)/error";

async function serious(container: Element) {
  const r = await axe.run(container, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] });
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => v.id);
}

it("route error boundary has a heading, an alert and a focusable retry control", async () => {
  const { container } = render(<ProtectedError error={new Error("x")} reset={() => {}} />);
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Try again" });
  retry.focus();
  expect(retry).toHaveFocus();
  expect(await serious(container)).toEqual([]);
});

it("global error page is accessible and does not render error details", async () => {
  const { container } = render(
    <GlobalError error={new Error("SENTINEL-7f3c internal")} reset={() => {}} />,
    { container: document.documentElement },
  );
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  expect(container.textContent).not.toContain("SENTINEL-7f3c");
  expect(await serious(document.body)).toEqual([]);
});
