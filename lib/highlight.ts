import { tagHighlighter, tags as t } from "@lezer/highlight";

/** Class names for syntax colours, shared by the editor and the reading view. The colours are in globals.css. */
export const highlighter = tagHighlighter([
  { tag: t.heading, class: "hl-heading" },
  { tag: t.heading1, class: "hl-heading hl-h1" },
  { tag: t.heading2, class: "hl-heading hl-h2" },
  { tag: t.strong, class: "hl-strong" },
  { tag: t.emphasis, class: "hl-em" },
  { tag: t.strikethrough, class: "hl-strike" },
  { tag: t.link, class: "hl-link" },
  { tag: t.url, class: "hl-url" },
  { tag: t.monospace, class: "hl-mono" },
  { tag: t.quote, class: "hl-quote" },
  { tag: [t.processingInstruction, t.contentSeparator, t.labelName], class: "hl-mark" },
  { tag: [t.comment, t.meta], class: "hl-comment" },
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.self, t.tagName], class: "hl-keyword" },
  { tag: [t.string, t.special(t.string), t.regexp, t.attributeValue, t.inserted], class: "hl-string" },
  { tag: [t.number, t.bool, t.null, t.atom, t.escape, t.unit, t.color], class: "hl-number" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.standard(t.name), t.macroName], class: "hl-function" },
  { tag: [t.typeName, t.className, t.namespace], class: "hl-type" },
  { tag: [t.propertyName, t.attributeName, t.definition(t.propertyName)], class: "hl-property" },
  { tag: [t.deleted, t.invalid], class: "hl-bad" },
]);
