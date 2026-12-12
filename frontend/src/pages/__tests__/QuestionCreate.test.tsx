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
