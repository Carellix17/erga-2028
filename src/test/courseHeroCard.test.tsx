import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CourseHeroCard } from "@/components/home/CourseHeroCard";

describe("CourseHeroCard title contrast", () => {
  it("uses the action material with readable type and no cover image", () => {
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

    expect(article).toHaveClass("materia-surface", "materia-course");
    expect(article).toHaveAttribute("data-material", "action");
    expect(article.querySelector("img")).toBeNull();
    expect(title).toHaveClass("materia-course-title");
    const cta = screen.getByRole("button", { name: "Riprendi" });
    expect(cta).toHaveClass("materia-control");
    expect(cta).toHaveAttribute("data-emphasis", "primary");
    expect(title).not.toHaveClass("text-contrast");
    expect(article.style.getPropertyValue("--contrast-ink")).toBe("");
    expect(article).not.toHaveAttribute("data-auto-contrast");
  });

  it("uses the same material for the empty state", () => {
    const { container } = render(
      <CourseHeroCard emptyTitle="Scegli un percorso" emptyCtaLabel="Aggiungi materiale" />,
    );
    const article = container.querySelector("article")!;
    const title = screen.getByRole("heading", { level: 2, name: "Scegli un percorso" });
    const cta = screen.getByRole("button", { name: /aggiungi materiale/i });

    expect(article).toHaveAttribute("data-material", "action");
    expect(title).toHaveClass("materia-course-title");
    expect(title).not.toHaveClass("text-contrast");
    expect(article).not.toHaveAttribute("data-auto-contrast");
    expect(cta).toHaveAttribute("data-emphasis", "primary");
  });
});
