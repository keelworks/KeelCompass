import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { FaFileAlt, FaEye } from "react-icons/fa";
import { Category } from "../utils/types";
import { capitalizeWords } from "../utils/format";
import EmojiPicker, { EmojiClickData } from "emoji-picker-react";
import { marked } from "marked";
import {
  FiBold,
  FiItalic,
  FiUnderline,
  FiLink,
  FiList,
  FiTrash2,
  FiDroplet,
} from "react-icons/fi";
import { BsListOl } from "react-icons/bs";
import DiscardModal from "../components/DiscardModal";

/* SVG assets */
import EmojiIcon from "../assets/Emojiicon.svg";
import FileIcon from "../assets/Fileicon.svg";
import FormattingIcon from "../assets/Formatingicon.svg";
import FormattingIconLeft from "../assets/Formatingiconleft.png";
import ErrorIcon from "../../src/assets/ErrorIcon.svg";
import { getAllCategories, getKnownTags, getSimilarQuestions } from "../utils/store";
import { useTheme } from "../utils/theme";
import { useMentionAutocomplete } from "../utils/useMentionAutocomplete";
import MentionDropdown from "../components/ui/MentionDropdown";
import RichContent from "../components/ui/RichContent";
import PostPreviewModal from "../components/ui/PostPreviewModal";
import { getErrorMessage } from "../utils/getErrorMessage";
import { hasVisibleText } from "../utils/format";
import { usePageTitle } from "../utils/usePageTitle";

const SPACING = { sectionY: 48, labelGap: 16, helperGap: 16 };
const MAX_TITLE = 80;
const MIN_DESC_HEIGHT = 153;
const DRAFT_STORAGE_KEY = "keelcompass_question_draft";

type QuestionCreateNavigationState = {
  showQuestionPostedSnackbar?: boolean;
};

type QuestionCreateNavigateOptions = {
  state?: QuestionCreateNavigationState;
};

/* -------------------------------------------------------------------------- */
/* SUB COMPONENTS                              */
/* -------------------------------------------------------------------------- */

function Chevron({ open }: { open: boolean }) {
  return (
    <span
      className={`ml-2 inline-flex items-center justify-center rounded-full w-6 h-6 bg-[#F2F4F5] dark:bg-gray-700 transition-transform duration-200 ${
        open ? "rotate-180" : "rotate-0"
      }`}
      aria-hidden
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path
          d="M6 9l6 6 6-6"
          stroke="#0CA3A6"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

// Custom Resize Handle Icon (Diagonal Lines)
function ResizeHandleIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path
        d="M6 9L9 6"
        stroke="#929898"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M2 9L9 2"
        stroke="#929898"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* ---------------- CUSTOM TOOLTIP COMPONENT ---------------- */
function CustomTooltip({
  text,
  children,
}: {
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group/tooltip relative flex items-center justify-center h-full">
      {children}
      {/* Tooltip Bubble */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-[10px] hidden group-hover/tooltip:flex flex-col items-center z-50 whitespace-nowrap">
        {/* Text Container */}
        <div
          className="text-white text-[13px] px-3 py-1.5 rounded-[4px] shadow-md font-normal leading-none"
          style={{ backgroundColor: "#7E578A" }} // Purple color from image
        >
          {text}
        </div>
        {/* Arrow (Triangle) */}
        <div
          className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px]"
          style={{ borderTopColor: "#7E578A" }}
        ></div>
      </div>
    </div>
  );
}

/* ---------------- Icon Button ---------------- */
function IconButton({
  selected,
  onClick,
  src,
  activeSrc,
  alt,
  title,
  className = "rounded-md",
}: {
  selected?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  src: string;
  activeSrc?: string;
  alt: string;
  title: string;
  className?: string;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const iconSrc = selected && activeSrc ? activeSrc : src;

  // TEAL COLOR FILTER (#0CA3A6)
  const tealFilter =
    "invert(48%) sepia(50%) saturate(2264%) hue-rotate(148deg) brightness(93%) contrast(88%)";

  const isGenericIcon =
    [FileIcon, EmojiIcon].includes(src) ||
    (src === FormattingIcon && !selected);

  const shouldShowTeal = isGenericIcon && isHovered;

  return (
    <button
      type="button"
      title={title} // Standard title for non-custom tooltips
      aria-pressed={!!selected}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`
        flex items-center justify-center w-11 h-11
        transition-all duration-200 outline-none select-none
        focus-visible:ring-2 focus-visible:ring-[#8DBFC7]
        ${className}
        ${
          selected
            ? "bg-[#C8E9E9]"
            : isHovered
            ? "bg-[#EFF7F8]"
            : "bg-transparent"
        }
        active:scale-95 active:bg-[#C8E9E9]
      `}
    >
      <img
        src={iconSrc}
        alt={alt}
        className={`
          pointer-events-none transition-all duration-200
          ${iconSrc === FormattingIconLeft ? "w-8 h-5" : "w-10 h-10"}
        `}
        style={{
          filter: shouldShowTeal ? tealFilter : "none",
        }}
      />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* MAIN COMPONENT                              */
/* -------------------------------------------------------------------------- */

function QuestionCreate({
  navigate,
  onTitleChange,
  onQuestionCreated,
  showDiscardModal: externalShowDiscardModal,
  setShowDiscardModal: externalSetShowDiscardModal,
}: {
  navigate?: (path: string, options?: QuestionCreateNavigateOptions) => void;
  onTitleChange?: (title: string) => void;
  onQuestionCreated?: (questionId: number) => void;
  showDiscardModal?: boolean;
  setShowDiscardModal?: (show: boolean) => void;
}) {
  usePageTitle("Ask a Question");
  const defaultNavigate = useNavigate();
  const finalNavigate =
    navigate ||
    ((path: string, options?: QuestionCreateNavigateOptions) =>
      defaultNavigate(path, options));

  /* Refs */
  const descriptionEditableRef = useRef<HTMLDivElement | null>(null);
  // rich text html kept aside while the markdown editor is showing
  const richTextHtmlRef = useRef("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const formattingPanelRef = useRef<HTMLDivElement | null>(null);
  const formattingToggleRef = useRef<HTMLDivElement | null>(null);
  const emojiPanelRef = useRef<HTMLDivElement | null>(null);
  const emojiToggleRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const catMenuRef = useRef<HTMLDivElement | null>(null);
  const isResizingRef = useRef(false);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  const { theme } = useTheme();

  /* State */
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const [description, setDescription] = useState("");
  const [isDescriptionFocused, setIsDescriptionFocused] = useState(false);
  const [boxHeight, setBoxHeight] = useState<number>(MIN_DESC_HEIGHT);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState<
    string | null
  >(null);
  const [attachmentError, setAttachmentError] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showFormattingPanel, setShowFormattingPanel] = useState(false);

  const [internalShowDiscardModal, setInternalShowDiscardModal] =
    useState(false);
  const showDiscardModal = externalShowDiscardModal ?? internalShowDiscardModal;
  const setShowDiscardModal =
    externalSetShowDiscardModal ?? setInternalShowDiscardModal;

  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [catOpen, setCatOpen] = useState(false);

  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagOpen, setTagOpen] = useState(false);
  const [visibilityTouched, setVisibilityTouched] = useState(false);
  const [visibilityError, setVisibilityError] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const tagMenuRef = useRef<HTMLDivElement | null>(null);

  const [similarQuestions, setSimilarQuestions] = useState<{ id: number; title: string; score: number }[]>([]);
  const [draftRestored, setDraftRestored] = useState(false);
  const [useMarkdown, setUseMarkdown] = useState(false);
  const [markdownText, setMarkdownText] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const markdownMention = useMentionAutocomplete<HTMLTextAreaElement>(markdownText, (value) => {
    setMarkdownText(value);
    setDescription(value);
  });

  const [activeFormatting, setActiveFormatting] = useState({
    bold: false,
    italic: false,
    underline: false,
    bullet: false,
    number: false,
    link: false,
  });

  useEffect(() => {
    let isMounted = true;

    const loadCategories = async () => {
      try {
        const fetchedCategories = await getAllCategories();
        if (isMounted) setCategories(fetchedCategories);
      } catch {
        if (isMounted) setCategories([]);
      }
    };

    loadCategories();

    const loadTags = async () => {
      try {
        const fetchedTags = await getKnownTags();
        if (isMounted) setKnownTags(fetchedTags);
      } catch {
        if (isMounted) setKnownTags([]);
      }
    };

    loadTags();

    return () => {
      isMounted = false;
    };
  }, []);

  const remainingTitle = Math.max(0, MAX_TITLE - title.length);

  /* Autofocus title */
  useEffect(() => {
    const titleField = document.getElementById(
      "questionTitle"
    ) as HTMLTextAreaElement | null;
    titleField?.focus();
  }, []);

  useEffect(() => {
    if (!attachmentError) return;
    const timer = window.setTimeout(() => {
      setAttachmentError("");
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [attachmentError]);

  useEffect(() => {
    if (!attachment || !attachment.type.startsWith("image/")) {
      setAttachmentPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(attachment);
    setAttachmentPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [attachment]);

  /* ---------------- Resize Logic ---------------- */
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.addEventListener("mousemove", handleResizeMove);
    document.addEventListener("mouseup", handleResizeEnd);
  };

  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!isResizingRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const newHeight = e.clientY - rect.top;
    if (newHeight >= MIN_DESC_HEIGHT) {
      setBoxHeight(newHeight);
    }
  }, []);

  const handleResizeEnd = useCallback(() => {
    isResizingRef.current = false;
    document.removeEventListener("mousemove", handleResizeMove);
    document.removeEventListener("mouseup", handleResizeEnd);
  }, [handleResizeMove]);

  /* ---------------- File Attach ---------------- */
  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError(
        "This file is too big (limit 10 MB). Try uploading a smaller one"
      );
      return;
    }
    setAttachment(file);
    setAttachmentError("");
  };

  const handleRemoveAttachment = () => {
    setAttachment(null);
    setAttachmentError("");
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
  };

  /* ---------------- Submit ---------------- */
  const handleSubmitCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setTitleError(
        "Question title field is required. Add your question."
      );
      const field = document.getElementById(
        "questionTitle"
      ) as HTMLTextAreaElement | null;
      field?.focus();
      return;
    }

    const descriptionHtml = useMarkdown
      ? (marked.parse(markdownText, { async: false }) as string)
      : description || descriptionEditableRef.current?.innerHTML || "";
    if (!hasVisibleText(descriptionHtml)) {
      setDescriptionError("Description is required. Add some details for your question.");
      descriptionEditableRef.current?.focus();
      return;
    }
    setDescriptionError("");

    if (selectedCategoryIds.length === 0) {
      setCategoryError("Please select at least one category.");
      return;
    }
    setCategoryError("");


    try {
      const res = await import("../utils/store");
      const questionId = await res.createQuestion({
        title,
        description: descriptionHtml,
        attachment,
        tags: selectedTags,
        categoryIds: selectedCategoryIds,
        mentionedUserIds: useMarkdown ? markdownMention.getMentionedUserIds(markdownText) : [],
      });
      onQuestionCreated?.(questionId);

      setTitleError("");
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      finalNavigate("/dashboard", {
        state: { showQuestionPostedSnackbar: true },
      });
    } catch (err: unknown) {
      setAttachmentError(getErrorMessage(err, "Failed to post question."));
    }
  };

  /* ---------------- Cancel / Discard ---------------- */
  const handleCancelCreateQuestion = () => {
    if (!title.trim()) {
      finalNavigate("/dashboard");
      return;
    }
    setShowDiscardModal(true);
  };

  const confirmDiscard = () => {
    setTitle("");
    setTitleError("");
    setDescription("");
    if (descriptionEditableRef.current) {
      descriptionEditableRef.current.innerHTML = "";
    }
    setAttachment(null);
    setShowEmojiPicker(false);
    setShowFormattingPanel(false);
    setSelectedCategoryIds([]);
    setSelectedTags([]);
    setVisibilityTouched(false);
    setVisibilityError("");
    setMarkdownText("");
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setShowDiscardModal(false);
    finalNavigate("/dashboard");
  };

  const cancelDiscard = () => {
    setShowDiscardModal(false);
  };

  /* ---------------- Description Editor Bootstrap + Draft Restore ---------------- */
  useEffect(() => {
    const el = descriptionEditableRef.current;

    const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (saved) {
      try {
        const draft = JSON.parse(saved) as {
          title?: string;
          description?: string;
          selectedCategoryIds?: string[];
          useMarkdown?: boolean;
        };
        if (draft.title) setTitle(draft.title);
        if (draft.selectedCategoryIds) setSelectedCategoryIds(draft.selectedCategoryIds);
        if (draft.description) {
          if (draft.useMarkdown) {
            setUseMarkdown(true);
            setMarkdownText(draft.description);
            setDescription(draft.description);
          } else if (el) {
            el.innerHTML = draft.description;
            setDescription(draft.description);
          }
        }
        setDraftRestored(true);
      } catch {
        // corrupt draft - ignore it
      }
    }

    if (el && (!el.innerHTML || el.innerHTML === "<br>")) {
      el.innerHTML = "<p><br></p>";
    }
  }, []);

  // the rich text editor is remounted empty when coming back from markdown,
  // so put back what was typed there before
  useEffect(() => {
    const el = descriptionEditableRef.current;
    if (useMarkdown || !el || el.innerHTML) return;
    el.innerHTML = richTextHtmlRef.current || "<p><br></p>";
  }, [useMarkdown]);

  const switchEditorMode = (toMarkdown: boolean) => {
    if (toMarkdown === useMarkdown) return;
    if (toMarkdown) {
      richTextHtmlRef.current = descriptionEditableRef.current?.innerHTML ?? "";
    }
    // description is shared by both editors, so it follows the selected one
    setDescription(toMarkdown ? markdownText : richTextHtmlRef.current);
    setUseMarkdown(toMarkdown);
  };

  /* ---------------- Draft Auto-Save ---------------- */
  useEffect(() => {
    if (!title.trim() && !description.trim()) return;
    const draft = { title, description, selectedCategoryIds, useMarkdown };
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  }, [title, description, selectedCategoryIds, useMarkdown]);

  /* ---------------- Duplicate-question nudge ---------------- */
  useEffect(() => {
    if (title.trim().length < 6) {
      setSimilarQuestions([]);
      return;
    }
    const handle = window.setTimeout(() => {
      getSimilarQuestions(title.trim())
        .then(setSimilarQuestions)
        .catch(() => setSimilarQuestions([]));
    }, 500);
    return () => window.clearTimeout(handle);
  }, [title]);

  /* ---------------- Range / Selection Helpers ---------------- */
  function createRangeAtEnd(host: HTMLElement) {
    const range = document.createRange();
    const lastChild = host.lastChild;

    if (!lastChild) {
      range.selectNodeContents(host);
      range.collapse(false);
      return range;
    }

    if (lastChild.nodeType === Node.TEXT_NODE) {
      range.setStart(lastChild, lastChild.textContent?.length ?? 0);
      range.collapse(true);
      return range;
    }

    range.selectNodeContents(lastChild);
    range.collapse(false);
    return range;
  }

  function restoreRange(rangeToRestore?: Range | null) {
    const host = descriptionEditableRef.current;
    const sel = window.getSelection();
    const nextRange =
      rangeToRestore ??
      savedRangeRef.current?.cloneRange() ??
      (host ? createRangeAtEnd(host) : null);

    if (!sel || !nextRange) return null;

    sel.removeAllRanges();
    sel.addRange(nextRange);
    savedRangeRef.current = nextRange.cloneRange();
    return nextRange;
  }

  function closest<K extends keyof HTMLElementTagNameMap>(
    el: Node | null,
    tag: K
  ): HTMLElementTagNameMap[K] | null {
    while (el && el !== descriptionEditableRef.current) {
      if ((el as HTMLElement).nodeName === tag.toUpperCase()) {
        return el as HTMLElementTagNameMap[K];
      }
      el = (el as Node).parentNode as Node | null;
    }
    return null;
  }

  function unwrapList(li: HTMLLIElement) {
    const list = li.parentElement as HTMLUListElement | HTMLOListElement;
    const parent = list.parentNode!;
    const frag = document.createDocumentFragment();

    Array.from(list.children).forEach((child) => {
      const p = document.createElement("p");
      while (child.firstChild) p.appendChild(child.firstChild);
      frag.appendChild(p);
    });

    parent.replaceChild(frag, list);
  }

  function toggleList(kind: "ul" | "ol") {
    const host = descriptionEditableRef.current;
    if (!host) return;

    host.focus();
    restoreRange();

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    const currentLi = closest(range.startContainer, "li");
    const currentUl = closest(range.startContainer, "ul");
    const currentOl = closest(range.startContainer, "ol");

    if (currentLi && (currentUl || currentOl)) {
      unwrapList(currentLi);
      return;
    }

    const list = document.createElement(kind);
    const li = document.createElement("li");

    if (range.collapsed) li.appendChild(document.createTextNode(""));
    else li.appendChild(range.cloneContents());

    list.appendChild(li);
    range.deleteContents();
    range.insertNode(list);

    const newRange = document.createRange();
    newRange.selectNodeContents(li);
    newRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(newRange);
    savedRangeRef.current = newRange.cloneRange();
  }

  /* ---------------- Formatting State ---------------- */
  const updateActiveFormattingOnSelection = useCallback(() => {
    const res = {
      bold: false,
      italic: false,
      underline: false,
      bullet: false,
      number: false,
      link: false,
    };
    try {
      res.bold = document.queryCommandState("bold");
    } catch {
      // queryCommandState throws in some browsers when there's no selection
    }
    try {
      res.italic = document.queryCommandState("italic");
    } catch {
      // see above
    }
    try {
      res.underline = document.queryCommandState("underline");
    } catch {
      // see above
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const node = sel.focusNode;
      res.bullet = !!closest(node, "ul");
      res.number = !!closest(node, "ol");
      res.link = !!closest(node, "a");
    }

    setActiveFormatting((prev) =>
      JSON.stringify(prev) === JSON.stringify(res) ? prev : res
    );
  }, []);

  const applyFormatting = useCallback(
    (
      type:
        | "bold"
        | "italic"
        | "underline"
        | "bulletList"
        | "numberedList"
        | "link"
        | "foreColor"
        | "fontName",
      value?: string
    ) => {
      const host = descriptionEditableRef.current;
      if (!host) return;

      host.focus();
      restoreRange();

      try {
        switch (type) {
          case "bulletList":
            toggleList("ul");
            break;
          case "numberedList":
            toggleList("ol");
            break;
          case "bold":
            document.execCommand("bold");
            break;
          case "italic":
            document.execCommand("italic");
            break;
          case "underline":
            document.execCommand("underline");
            break;
          case "link": {
            const url = prompt("Enter URL:", "https://");
            if (url) {
              document.execCommand("createLink", false, url);
            }
            break;
          }
          case "foreColor":
            if (value) {
              document.execCommand("foreColor", false, value);
            }
            break;
          case "fontName":
            if (value) {
              document.execCommand("fontName", false, value);
            }
            break;
        }
      } catch {
        // execCommand is deprecated and can throw for an unsupported
        // command/browser - formatting just silently doesn't apply then
      }

      setDescription(host.innerHTML);
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      }
      updateActiveFormattingOnSelection();
    },
    [updateActiveFormattingOnSelection]
  );

  const handleDescriptionInput = (e: React.FormEvent<HTMLDivElement>) => {
    setDescription(e.currentTarget.innerHTML);
    if (descriptionError) setDescriptionError("");
  };

  /* Track selection */
  useEffect(() => {
    function handleSelectionChange() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (descriptionEditableRef.current?.contains(range.startContainer)) {
          savedRangeRef.current = range.cloneRange();
        }
      }
      updateActiveFormattingOnSelection();
    }
    document.addEventListener("selectionchange", handleSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", handleSelectionChange);
  }, [updateActiveFormattingOnSelection]);

  /* Close panels */
  useEffect(() => {
    function onDown(e: MouseEvent) {
      const target = e.target as Node;

      if (catMenuRef.current && !catMenuRef.current.contains(e.target as Node))
        setCatOpen(false);

      if (tagMenuRef.current && !tagMenuRef.current.contains(e.target as Node))
        setTagOpen(false);

      if (
        formattingPanelRef.current &&
        !formattingPanelRef.current.contains(target) &&
        !formattingToggleRef.current?.contains(target)
      )
        setShowFormattingPanel(false);

      if (
        emojiPanelRef.current &&
        !emojiPanelRef.current.contains(target) &&
        !emojiToggleRef.current?.contains(target)
      )
        setShowEmojiPicker(false);
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCatOpen(false);
        setTagOpen(false);
        setShowFormattingPanel(false);
        setShowEmojiPicker(false);
        setShowDiscardModal(false);
      }
    }

    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  /* ---------------- Category ---------------- */
  const toggleCategory = (id: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedLabel =
    selectedCategoryIds.length === 0
      ? ""
      : categories
          .filter((c) => selectedCategoryIds.includes(String(c.id)))
          .map((c) => c.name)
          .join(", ");

  const hasSelection = selectedCategoryIds.length > 0;

  /* ---------------- Tags (visibility restriction) ---------------- */
  const toggleTag = (tag: string) => {
    setVisibilityTouched(true);
    setVisibilityError("");
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const selectEveryone = () => {
    setVisibilityTouched(true);
    setVisibilityError("");
    setSelectedTags([]);
  };

  const hasTagSelection = selectedTags.length > 0;

  // same derivation used at actual submit time (handleSubmitCreateQuestion
  // above) so the preview can never drift from what really gets posted
  const openPreview = () => {
    const descriptionHtml = useMarkdown
      ? (marked.parse(markdownText, { async: false }) as string)
      : description || descriptionEditableRef.current?.innerHTML || "";
    setPreviewHtml(descriptionHtml);
    setPreviewOpen(true);
  };

  /* ---------------- RETURN UI ---------------- */
  return (
    <div className="w-full h-screen overflow-y-auto bg-[#F9F9F9] dark:bg-[#0F1113]">
      <DiscardModal
        isOpen={showDiscardModal}
        onCancel={cancelDiscard}
        onConfirm={confirmDiscard}
      />

      <PostPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={title}
        html={previewHtml}
        initialTheme={theme}
      />

      <div className="p-8">
        <h1
          className="text-2xl font-semibold text-[#111] dark:text-gray-100 mb-10"
          style={{ fontFamily: "Raleway," }}
        >
          Ask Question
        </h1>

        <form onSubmit={handleSubmitCreateQuestion} className="pb-20">
          {/* ---------------------- Question ---------------------- */}
          <div style={{ marginBottom: SPACING.sectionY }}>
            <label className="block mb-4 font-medium text-gray-700 dark:text-gray-300">
              Question <span className="text-red-600">*</span>{" "}
              <span className="text-gray-500 dark:text-gray-400 font-normal">(required)</span>
            </label>

            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Begin with who, what, where, when, why, or how.
            </p>

            <input
              type="text"
              id="questionTitle"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                onTitleChange?.(e.target.value);
              }}
              maxLength={MAX_TITLE}
              className={`w-full  rounded-[10px] px-3 py-2 border outline-none transition
                border-[#D1DBDD] dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100
                hover:border-[#929898] focus:border-[#929898] active:border-[#929898]
                focus-visible:[box-shadow:0_0_0_2px_#A77CB2]
                ${titleError ? "border-red-500" : ""}
              `}
            />
            {titleError && (
              <div
                className="mt-3 flex items-center bg-[#FCE2E2] dark:bg-red-950/40"
                style={{
                  width: "100%",
                  height: 32,
                  borderRadius: 2,
                  paddingTop: 10,
                  paddingRight: 8,
                  paddingBottom: 10,
                  paddingLeft: 8,
                  gap: 17,
                  opacity: 1,
                }}
              >
                <img
                  src={ErrorIcon}
                  alt="error icon"
                  className="w-5 h-5"
                  style={{ display: "inline-block" }}
                />

                <span
                  className="text-[#404955] dark:text-red-200"
                  style={{
                    fontFamily: "Lato",
                    fontWeight: 500,
                    fontSize: "16px",
                  }}
                >
                  {titleError}
                </span>
              </div>
            )}
            <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {remainingTitle} characters allowed
            </div>

            {draftRestored && (
              <div className="mt-3 text-xs px-3 py-2 rounded-md bg-brand-50 dark:bg-teal-900/30 text-brand-600 dark:text-teal-300 flex items-center justify-between">
                <span>We restored your last unsaved draft.</span>
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setDraftRestored(false);
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}

            {similarQuestions.length > 0 && (
              <div className="mt-3 text-xs px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
                <p className="font-medium mb-1">This might already be answered:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {similarQuestions.map((q) => (
                    <li key={q.id}>{q.title}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* ---------------------- Description ---------------------- */}
          <div style={{ marginBottom: SPACING.sectionY }}>
            <div className="flex items-center justify-between mb-4">
              <label className="block text-gray-700 dark:text-gray-300 font-medium">
                Description <span className="text-red-600">*</span>{" "}
                <span className="text-gray-500 dark:text-gray-400 font-normal">(required)</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded-md w-fit p-0.5 border border-gray-300 dark:border-gray-600">
                  {(["Rich Text", "Markdown"] as const).map((mode) => {
                    const isMarkdownMode = mode === "Markdown";
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => switchEditorMode(isMarkdownMode)}
                        className={`px-3 py-1 text-xs font-medium rounded transition ${
                          useMarkdown === isMarkdownMode
                            ? "bg-white dark:bg-gray-900 text-brand-550 dark:text-teal-300 shadow-sm"
                            : "bg-transparent text-[#5F6C7B] dark:text-gray-300"
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={openPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md border border-gray-300 dark:border-gray-600 text-[#5F6C7B] dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors duration-150"
                >
                  <FaEye size={12} /> Preview
                </button>
              </div>
            </div>

            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Provide more details and context to help others answer.
            </p>

            {/* keyed so React doesn't reuse the rich text box's div (and the
                html typed into it) as the markdown editor's wrapper */}
            {useMarkdown ? (
              <div key="markdown-editor" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="relative">
                {/* Plain, visible textarea (no transparent-text MentionOverlay
                    here): the overlay's text drifted out of line with the
                    textarea's and the textarea's own text was transparent, so
                    typed text was invisible or showed up doubled (KC-BUG-03/04).
                    The side-by-side preview already renders the result. */}
                <textarea
                  ref={markdownMention.inputRef}
                  value={markdownText}
                  onChange={(e) => {
                    markdownMention.handleChange(e.target.value, e.target.selectionStart ?? e.target.value.length);
                    if (descriptionError) setDescriptionError("");
                  }}
                  onKeyDown={(e) => markdownMention.handleKeyDown(e)}
                  placeholder="Write in Markdown... **bold**, _italic_, [links](https://...), lists, @mention someone, etc."
                  className={`relative w-full rounded-[10px] px-3 py-3 border outline-none transition bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 caret-gray-900 dark:caret-gray-100 placeholder:text-gray-400 ${
                    descriptionError ? "border-red-500" : "border-[#D1DBDD] dark:border-gray-600"
                  }`}
                  style={{ minHeight: MIN_DESC_HEIGHT }}
                />
                {markdownMention.isOpen && (
                  <MentionDropdown
                    anchorRef={markdownMention.inputRef}
                    results={markdownMention.results}
                    activeIndex={markdownMention.activeIndex}
                    onHover={markdownMention.setActiveIndex}
                    onSelect={markdownMention.selectMention}
                  />
                )}
                </div>
                <RichContent
                  html={marked.parse(markdownText, { async: false }) as string}
                  className="post-content rounded-[10px] px-3 py-3 border border-[#D1DBDD] dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 overflow-y-auto"
                  style={{ minHeight: MIN_DESC_HEIGHT }}
                />
              </div>
            ) : (
            /* WRAPPER (Resizable) */
            <div
              key="rich-text-editor"
              ref={containerRef}
              className={`
                group/desc relative rounded-[10px] border bg-white dark:bg-gray-800 transition
                overflow-visible
                ${
                  descriptionError
                    ? "border-red-500"
                    : isDescriptionFocused
                    ? "border-brand-400 hover:border-brand-400 active:border-brand-400"
                    : "border-[#D1DBDD] dark:border-gray-600 hover:border-[#929898] active:border-[#929898]"
                }
              `}
              style={{
                minHeight: boxHeight,
                boxShadow: isDescriptionFocused
                  ? `0 0 0 2px ${theme === "dark" ? "#0F1113" : "#F9F9F9"}, 0 0 0 4px #007c88`
                  : "none",
              }}
            >
              {/* Editable Textbox */}
              <div
                id="descriptionEditable"
                ref={descriptionEditableRef}
                contentEditable
                role="textbox"
                aria-label="Description"
                tabIndex={0}
                onInput={handleDescriptionInput}
                onFocus={() => setIsDescriptionFocused(true)}
                onBlur={() => setIsDescriptionFocused(false)}
                className="px-3 pt-3 pb-16 outline-none text-[#063E53] dark:text-gray-100 bg-white dark:bg-gray-800 rounded-[10px] [&_a]:text-[#05808F] [&_a]:underline [&_a:hover]:text-[#04606B]"
                style={{
                  minHeight: "100%", // Expands to fill wrapper
                }}
              />

              {/* RESIZE HANDLE (Extender) */}
              <div
                onMouseDown={handleResizeStart}
                className="absolute right-0 bottom-0 cursor-nwse-resize p-1 z-20"
                style={{ userSelect: "none" }}
              >
                <ResizeHandleIcon />
              </div>

              {/* Icon Row */}
              <div className="absolute left-3 bottom-2 flex items-center gap-4 z-10">
                {/* Attach */}
                <CustomTooltip text="Attach file">
                  <label htmlFor="attachment" className="cursor-pointer">
                    <span className="sr-only">Attach file</span>
                    <IconButton
                      selected={!!attachment}
                      title="Attach file"
                      src={FileIcon}
                      alt="Attach file"
                      onClick={() => {
                        attachmentInputRef.current?.click();
                      }}
                    />
                  </label>
                </CustomTooltip>
                <input
                  id="attachment"
                  ref={attachmentInputRef}
                  type="file"
                  onChange={handleAttachmentChange}
                  className="hidden"
                />

                {/* Emoji */}
                <div className="relative">
                  <div ref={emojiToggleRef}>
                    <IconButton
                      selected={showEmojiPicker}
                      title="Attach emoji"
                      src={EmojiIcon}
                      alt="Emoji"
                      onClick={() => setShowEmojiPicker((s) => !s)}
                    />
                  </div>
                  {showEmojiPicker && (
                    <div
                      ref={emojiPanelRef}
                      className="absolute z-20"
                      style={{ left: -100, bottom: 50 }}
                    >
                      <EmojiPicker
                        onEmojiClick={(data: EmojiClickData) => {
                          const host = descriptionEditableRef.current;
                          if (!host) return;

                          const savedRange = savedRangeRef.current?.cloneRange();

                          host.focus();

                          const range = restoreRange(savedRange);
                          const sel = window.getSelection();
                          if (!range || !sel) return;

                          range.deleteContents();
                          const node = document.createTextNode(data.emoji);
                          range.insertNode(node);

                          const cursorRange = document.createRange();
                          cursorRange.setStartAfter(node);
                          cursorRange.collapse(true);
                          sel.removeAllRanges();
                          sel.addRange(cursorRange);
                          savedRangeRef.current = cursorRange.cloneRange();

                          setDescription(host.innerHTML);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Formatting - JOINED LOOK & CUSTOM TOOLTIPS */}
                <div className="relative flex items-center">
                  <div ref={formattingToggleRef}>
                    <IconButton
                      selected={showFormattingPanel}
                      title="Formatting"
                      src={FormattingIcon}
                      activeSrc={FormattingIconLeft}
                      alt="Formatting"
                      className={
                        showFormattingPanel
                          ? "rounded-l-md rounded-r-none"
                          : "rounded-md"
                      }
                      onClick={() => setShowFormattingPanel((s) => !s)}
                    />
                  </div>

                  {showFormattingPanel && (
                    <div
                      ref={formattingPanelRef}
                      className="absolute z-20 shadow-md flex items-center rounded-r-md rounded-l-none bg-[#F2F4F5] dark:bg-gray-700 border border-[#D1D5DB] dark:border-gray-600 border-l-0"
                      style={{
                        left: "100%",
                        top: 0,
                        height: "44px",
                      }}
                    >
                      <div className="flex items-center gap-0 h-full px-3">
                        {/* Bold */}
                        <CustomTooltip text="Bold">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("bold");
                            }}
                            className={`relative px-3 py-3 rounded transition ${
                              activeFormatting.bold ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <FiBold
                              size={18}
                              color={activeFormatting.bold ? "#" : "#616161"}
                            />
                          </button>
                        </CustomTooltip>

                        {/* Italic */}
                        <CustomTooltip text="Italics">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("italic");
                            }}
                            className={`relative px-3 py-3 rounded transition ${
                              activeFormatting.italic ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <FiItalic
                              size={18}
                              color={activeFormatting.italic ? "#" : "#616161"}
                            />
                          </button>
                        </CustomTooltip>

                        {/* Underline */}
                        <CustomTooltip text="Underline">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("underline");
                            }}
                            className={`relative px-3 py-3 rounded transition  ${
                              activeFormatting.underline ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <FiUnderline
                              size={18}
                              color={
                                activeFormatting.underline ? "#" : "#6B7280"
                              }
                            />
                          </button>
                        </CustomTooltip>

                        {/* Bullet List */}
                        <CustomTooltip text="Bulleted list">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("bulletList");
                            }}
                            className={`relative px-3 py-3 rounded transition  ${
                              activeFormatting.bullet ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <FiList
                              size={18}
                              color={activeFormatting.bullet ? "#" : "#6B7280"}
                            />
                          </button>
                        </CustomTooltip>

                        {/* Numbered List */}
                        <CustomTooltip text="Numbered list">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("numberedList");
                            }}
                            className={`relative px-3 py-3 rounded transition  ${
                              activeFormatting.number ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <BsListOl
                              size={18}
                              color={activeFormatting.number ? "#" : "#6B7280"}
                            />
                          </button>
                        </CustomTooltip>

                        {/* Link */}
                        <CustomTooltip text="Insert link">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyFormatting("link");
                            }}
                            className={`relative px-3 py-3 rounded transition  ${
                              activeFormatting.link ? "bg-[#C8E9E9]" : ""
                            }`}
                          >
                            <FiLink
                              size={18}
                              color={activeFormatting.link ? "#" : "#6B7280"}
                            />
                          </button>
                        </CustomTooltip>

                        {/* Text Color */}
                        <CustomTooltip text="Text color">
                          <label className="relative px-3 py-3 rounded transition cursor-pointer flex items-center justify-center hover:bg-[#EFF7F8]">
                            <FiDroplet size={18} color="#6B7280" />
                            <input
                              type="color"
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              onChange={(e) => applyFormatting("foreColor", e.target.value)}
                              onMouseDown={(e) => e.stopPropagation()}
                            />
                          </label>
                        </CustomTooltip>

                        {/* Font Family */}
                        <CustomTooltip text="Font">
                          <select
                            className="text-sm border-0 bg-transparent text-[#6B7280] px-2 py-2 rounded hover:bg-[#EFF7F8] focus:outline-none cursor-pointer"
                            defaultValue=""
                            onMouseDown={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              if (e.target.value) applyFormatting("fontName", e.target.value);
                              e.target.value = "";
                            }}
                          >
                            <option value="" disabled>
                              Font
                            </option>
                            <option value="Arial">Arial</option>
                            <option value="Georgia">Georgia</option>
                            <option value="Times New Roman">Times New Roman</option>
                            <option value="Courier New">Courier New</option>
                            <option value="Verdana">Verdana</option>
                          </select>
                        </CustomTooltip>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            )}

            {descriptionError && (
              <div className="mt-2 text-xs text-red-600 dark:text-red-400" aria-live="polite">
                {descriptionError}
              </div>
            )}

            {/* Attachment preview + errors */}
            <div className="mt-4">
              {attachment && (
                <div className="flex items-center gap-2 rounded-md border border-[#D1DBDD] dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 w-fit">
                  <FaFileAlt className="mr-1 text-[#404955]" />
                  {attachmentPreviewUrl && (
                    <img
                      src={attachmentPreviewUrl}
                      alt="Attachment thumbnail"
                      className="h-8 w-8 rounded object-cover border border-[#D1DBDD] dark:border-gray-600"
                    />
                  )}
                  <div className="text-sm text-gray-700 dark:text-gray-300">
                    <span className="font-semibold">{attachment.name}</span>
                    <span>
                      {" "}
                      ({(attachment.size / 1024 / 1024).toFixed(2)} MB){" "}

                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveAttachment}
                    className="ml-1 inline-flex items-center gap-1 rounded px-2 py-1 text-[#616161] hover:bg-[#FCEAEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8DBFC7]"
                    aria-label="Remove attachment"
                    title="Remove attachment"
                  >
                    <FiTrash2 size={16} className="text-[#C62828]" />
                    <span className="text-sm font-medium">Remove</span>
                  </button>
                </div>
              )}

              {attachmentError && (
                <div className="mt-1 text-xs text-red-600 dark:text-red-400" aria-live="polite">
                  {attachmentError}
                </div>
              )}
            </div>
          </div>

          {/* ---------------------- Category ---------------------- */}
          <div className="mb-12">
            <label className="block mb-4 font-medium text-gray-800 dark:text-gray-100">
              Category <span className="text-red-500">*</span>
            </label>

            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Select one or more categories to get your question better
              visibility.
            </p>

            <div
              ref={catMenuRef}
              className="relative inline-block"
              style={{ width: 280 }}
            >
              {/* Select Box */}
              <button
                type="button"
                onClick={() => {
                  setCatOpen((s) => !s);
                  if (categoryError) setCategoryError("");
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-[3px] border
                  outline-none transition bg-white dark:bg-gray-800 text-[#063E53] dark:text-teal-300 ${
                    categoryError
                      ? "border-red-500"
                      : catOpen || hasSelection
                      ? "border-[#A77CB2]"
                      : "border-[#D1DBDD] dark:border-gray-600"
                  } hover:border-[#929898] focus:border-[#A77CB2]
                  active:border-[#A77CB2] focus-visible:[box-shadow:0_0_0_2px_#A77CB2]`}
                style={{ height: 48 }}
              >
                <span
                  className={`${
                    selectedLabel ? "text-[#063E53] dark:text-teal-300" : "text-gray-400"
                  } whitespace-nowrap overflow-hidden text-ellipsis block`}
                  style={{ maxWidth: "210px" }}
                >
                  {selectedLabel || "Select categories"}
                </span>

                <Chevron open={catOpen} />
              </button>

              {/* Dropdown */}
              {catOpen && (
                <div
                  className="absolute z-20 rounded-[10px] bg-white dark:bg-gray-800 shadow-md"
                  style={{
                    width: "100%",
                    border: "1px solid #D1DBDD",
                    bottom: "calc(100% + 8px)",
                    maxHeight: "250px",
                    overflowY: "auto",
                  }}
                >
                  {categories.map((c) => {
                    const checked = selectedCategoryIds.includes(String(c.id));
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${
                          checked ? "bg-[#C7C7C7] dark:bg-gray-700" : "hover:bg-[#C7C7C7] dark:hover:bg-gray-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(String(c.id))}
                          className="w-4 h-4 accent-[#A77CB2]"
                        />
                        <span className="text-gray-800 dark:text-gray-100">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            {categoryError && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400" aria-live="polite">
                {categoryError}
              </p>
            )}
          </div>

          {/* ---------------------- Visibility Tags ---------------------- */}
          <div className="mb-12">
            <label className="block mb-4 font-medium text-gray-800 dark:text-gray-100">
              Visibility
            </label>

            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Optionally restrict this post to one or more groups. Only
              people whose own tag matches will be able to see it. Leave
              empty to make it visible to everyone.
            </p>

            <div
              ref={tagMenuRef}
              className="relative inline-block"
              style={{ width: 280 }}
            >
              {/* Select Box */}
              <button
                type="button"
                onClick={() => setTagOpen((s) => !s)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[3px] border
                  outline-none transition bg-white dark:bg-gray-800 text-[#063E53] dark:text-teal-300 ${
                    visibilityError
                      ? "border-red-500"
                      : tagOpen || hasTagSelection
                      ? "border-[#A77CB2]"
                      : "border-[#D1DBDD] dark:border-gray-600"
                  } hover:border-[#929898] focus:border-[#A77CB2]
                  active:border-[#A77CB2] focus-visible:[box-shadow:0_0_0_2px_#A77CB2]`}
                style={{ minHeight: 48 }}
              >
                <div
                  className="flex items-center gap-1.5 flex-wrap"
                  style={{ maxWidth: "210px" }}
                >
                  {hasTagSelection ? (
                    selectedTags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-brand-50 dark:bg-teal-900/40 text-brand-600 dark:text-teal-300 whitespace-nowrap"
                      >
                        {capitalizeWords(tag)}
                      </span>
                    ))
                  ) : visibilityTouched ? (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-brand-50 dark:bg-teal-900/40 text-brand-600 dark:text-teal-300 whitespace-nowrap">
                      Everyone
                    </span>
                  ) : (
                    <span className="text-sm text-gray-400">Select visibility...</span>
                  )}
                </div>

                <Chevron open={tagOpen} />
              </button>

              {visibilityError && (
                <div className="mt-2 text-xs text-red-600 dark:text-red-400" aria-live="polite">
                  {visibilityError}
                </div>
              )}

              {/* Dropdown */}
              {tagOpen && (
                <div
                  className="absolute z-20 rounded-[10px] bg-white dark:bg-gray-800 shadow-md"
                  style={{
                    width: "100%",
                    border: "1px solid #D1DBDD",
                    bottom: "calc(100% + 8px)",
                    maxHeight: "250px",
                    overflowY: "auto",
                  }}
                >
                  <label
                    className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${
                      !hasTagSelection ? "bg-[#C7C7C7] dark:bg-gray-700" : "hover:bg-[#C7C7C7] dark:hover:bg-gray-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!hasTagSelection}
                      onChange={selectEveryone}
                      className="w-4 h-4 accent-[#A77CB2]"
                    />
                    <span className="text-gray-800 dark:text-gray-100">Everyone</span>
                  </label>

                  {knownTags.map((tag) => {
                    const checked = selectedTags.includes(tag);
                    return (
                      <label
                        key={tag}
                        className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${
                          checked ? "bg-[#C7C7C7] dark:bg-gray-700" : "hover:bg-[#C7C7C7] dark:hover:bg-gray-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTag(tag)}
                          className="w-4 h-4 accent-[#A77CB2]"
                        />
                        <span className="text-gray-800 dark:text-gray-100">{capitalizeWords(tag)}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ---------------------- Actions ---------------------- */}
          <div className="flex items-center gap-4 mt-12">
            <button
              type="submit"
              style={{
                minWidth: 96,
                height: 44,
                padding: "0 18px",
                backgroundColor: "#05808F",
                color: "#FFFFFF",
                border: "none",
                borderRadius: 10,
                fontWeight: 600,
              }}
            >
              Post
            </button>

            <button
              type="button"
              onClick={handleCancelCreateQuestion}
              style={{
                height: 44,
                background: "transparent",
                color: "#05808F",
                border: "none",
                textDecoration: "underline",
                fontWeight: 500,
              }}
            >
              Discard
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}

export default QuestionCreate;