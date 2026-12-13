// strip HTML tags (question/comment content can contain rich-text markup)
// and collapse whitespace, then truncate to a snippet suitable for a
// notification message
const snippet = (html, maxLen = 80) => {
  const plain = (html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trimEnd()}...`;
};

// true when there's real text left after dropping tags and &nbsp; - an
// "empty" rich text box with spaces typed in still sends "<p>&nbsp;</p>"
const hasVisibleText = (html) =>
  (html || "").replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/gi, " ").trim().length > 0;

module.exports = { snippet, hasVisibleText };
