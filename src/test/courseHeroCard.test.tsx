import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CourseHeroCard } from "@/components/home/CourseHeroCard";

describe("CourseHeroCard title contrast", () => {
  it("uses the dark gradient, white text and an ivory button without a cover image", () => {
    const { container } = render(
      <CourseHeroCard
        courseTitle="Evoluzione"
        lessonTitle="Selezione naturale"
        primaryCtaLabel="Riprendi"
        onPrimaryCta={() => {}}
      />,
    );
    const article = container.querySelector("article")!;
    const title = screen.getByRole("heading", { level: 2, name: "Evoluzione" });

    expect(article).toHaveClass("home-feature-card", "home-feature-card--lesson", "rounded-[24px]");
    expect(article.querySelector("img")).toBeNull();
    expect(title).toHaveClass("text-white");
    const cta = screen.getByRole("button", { name: "Riprendi" });
    expect(cta).toHaveClass(
      "bg-[#FFFBF4]",
      "text-[#0a0a0a]",
      "border-[#FFFBF4]",
      "hover:bg-[#e9e3da]",
      "hover:text-[#0a0a0a]",
      "focus-visible:ring-[#FFFBF4]",
      "focus-visible:ring-offset-[#47242e]",
    );
    expect(cta.className).not.toMatch(/bg-transparent|text-foreground|border-foreground/);
    expect(title).not.toHaveClass("text-contrast");
    expect(article.style.getPropertyValue("--contrast-ink")).toBe("");
    expect(article).not.toHaveAttribute("data-auto-contrast");
  });

  it("uses the same white text and ivory button in the empty state", () => {
    const { container } = render(
      <CourseHeroCard emptyTitle="Scegli un percorso" emptyCtaLabel="Aggiungi materiale" />,
    );
    const article = container.querySelector("article")!;
    const title = screen.getByRole("heading", { level: 2, name: "Scegli un percorso" });
    const cta = screen.getByRole("button", { name: /aggiungi materiale/i });

    expect(article).toHaveClass("home-feature-card", "home-feature-card--lesson", "rounded-[24px]");
    expect(title).toHaveClass("text-white");
    expect(title).not.toHaveClass("text-contrast");
    expect(article).not.toHaveAttribute("data-auto-contrast");
    expect(cta).toHaveClass("bg-[#FFFBF4]", "text-[#0a0a0a]");
  });
});
