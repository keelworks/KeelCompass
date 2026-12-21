import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import QuestionCreate from "../QuestionCreate";

const createQuestion = vi.fn();

vi.mock("../../utils/store", () => ({
  getAllCategories: vi.fn().mockResolvedValue([{ id: 1, name: "general" }]),
  getKnownTags: vi.fn().mockResolvedValue([]),
  getSimilarQuestions: vi.fn().mockResolvedValue([]),
  createQuestion: (...args: unknown[]) => createQuestion(...args),
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <QuestionCreate />
    </MemoryRouter>
  );

const enterTitle = (value: string) =>
  fireEvent.change(document.getElementById("questionTitle")!, { target: { value } });

// typing into the contentEditable box is simulated by setting its HTML and
// firing input, which is what the browser does for a typed space
const typeDescription = (html: string) => {
  const editable = document.getElementById("descriptionEditable")!;
  editable.innerHTML = html;
  fireEvent.input(editable);
};

describe("QuestionCreate - description validation", () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no matchMedia, so pin the theme instead of letting it detect one
    localStorage.setItem("theme", "light");
    createQuestion.mockReset().mockResolvedValue(1);
  });

  it("blocks posting when the rich text description is only spaces", async () => {
    renderPage();
    enterTitle("A real title");
    typeDescription("&nbsp; &nbsp;");
    fireEvent.click(screen.getByRole("button", { name: /^post$/i }));

    expect(await screen.findByText(/description is required/i)).toBeInTheDocument();
    expect(createQuestion).not.toHaveBeenCalled();
  });

  it("blocks posting when the markdown description is only spaces", async () => {
    renderPage();
    enterTitle("A real title");
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));
    fireEvent.change(document.querySelector("textarea")!, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /^post$/i }));

    expect(await screen.findByText(/description is required/i)).toBeInTheDocument();
    expect(createQuestion).not.toHaveBeenCalled();
  });

  it("still gets past the description check when there's real text", async () => {
    renderPage();
    enterTitle("A real title");
    typeDescription("Some&nbsp;details");
    fireEvent.click(screen.getByRole("button", { name: /^post$/i }));

    // no category picked, so it stops at the next check instead
    await waitFor(() => expect(screen.getByText(/select at least one category/i)).toBeInTheDocument());
    expect(screen.queryByText(/description is required/i)).toBeNull();
  });
});

describe("QuestionCreate - switching between rich text and markdown", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("theme", "light");
    createQuestion.mockReset().mockResolvedValue(1);
  });

  it("doesn't carry the rich text editor's content into the markdown box", () => {
    renderPage();
    typeDescription("<p>typed in rich text</p>");
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));

    // the leftover paragraph sat above the textarea and pushed it down a line
    const textarea = document.querySelector("textarea")!;
    expect(textarea.parentElement!.querySelector("p")).toBeNull();
    expect(screen.queryByText("typed in rich text")).toBeNull();
  });

  it("keeps the rich text when switching to markdown and back", () => {
    renderPage();
    typeDescription("<p>typed in rich text</p>");
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));
    fireEvent.click(screen.getByRole("button", { name: "Rich Text" }));

    const editable = document.getElementById("descriptionEditable")!;
    expect(editable.innerHTML).toBe("<p>typed in rich text</p>");
    expect(editable.getAttribute("contenteditable")).toBe("true");
  });

  it("saves the selected mode's content as the draft description after switching back", () => {
    renderPage();
    enterTitle("A real title");
    typeDescription("<p>typed in rich text</p>");
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));
    fireEvent.change(document.querySelector("textarea")!, { target: { value: "**markdown**" } });
    fireEvent.click(screen.getByRole("button", { name: "Rich Text" }));

    // the draft (and Post) read the shared description, so it has to follow the mode
    const draft = JSON.parse(localStorage.getItem("keelcompass_question_draft") ?? "{}");
    expect(draft).toMatchObject({ useMarkdown: false, description: "<p>typed in rich text</p>" });
  });

  it("keeps the markdown text and none of the rich text after switching back and forth", () => {
    renderPage();
    typeDescription("<p>typed in rich text</p>");
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));
    fireEvent.change(document.querySelector("textarea")!, { target: { value: "**markdown**" } });
    fireEvent.click(screen.getByRole("button", { name: "Rich Text" }));
    fireEvent.click(screen.getByRole("button", { name: "Markdown" }));

    expect(document.querySelector("textarea")!.value).toBe("**markdown**");
    expect(screen.queryByText("typed in rich text")).toBeNull();
  });
});
