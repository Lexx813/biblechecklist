import sanitizeHtml from "sanitize-html";

/**
 * Server-only rich HTML sanitizer for SSR pages (forum threads, blog posts).
 *
 * Browser/app rendering uses DOMPurify. On the server we use sanitize-html,
 * which parses real HTML (htmlparser2) without needing jsdom — the previous
 * regex sanitizer could be bypassed with `<img/onerror=…>` or an unquoted
 * `href=javascript:…`. Policy mirrors sanitizeRich(): rich-text tags, safe
 * URL schemes, and the same four inline style properties.
 */
const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^hsla?\([\d\s.,%deg]+\)$/i, /^[a-z]+$/i];

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "div", "span",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "mark", "small", "sub", "sup",
    "blockquote", "code", "pre", "kbd",
    "ul", "ol", "li",
    "a", "img", "figure", "figcaption",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
  ],
  allowedAttributes: {
    "*": ["class", "style", "data-verse-ref", "dir", "lang"],
    a: ["href", "target", "rel", "title"],
    img: ["src", "alt", "title", "width", "height", "loading"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    ol: ["start"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  allowedStyles: {
    "*": {
      color: COLOR,
      "background-color": COLOR,
      "text-align": [/^(left|right|center|justify|start|end)$/i],
      "text-decoration": [/^[a-z\s-]+$/i],
    },
  },
  disallowedTagsMode: "discard",
};

export function sanitizeServerRichHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, OPTIONS);
}
