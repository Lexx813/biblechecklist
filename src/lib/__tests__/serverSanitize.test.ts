import { describe, expect, it } from "vitest";
import { sanitizeServerRichHtml } from "../serverSanitize";

describe("sanitizeServerRichHtml", () => {
  it("keeps ordinary rich text tags", () => {
    expect(sanitizeServerRichHtml("<p>Hello <strong>world</strong></p>")).toBe("<p>Hello <strong>world</strong></p>");
  });

  it("removes script blocks and inline handlers", () => {
    const out = sanitizeServerRichHtml('<p onclick="steal()">Hi</p><script>alert(1)</script>');
    expect(out).toBe("<p>Hi</p>");
  });

  it("removes unsafe URL protocols, including encoded javascript", () => {
    expect(sanitizeServerRichHtml('<a href="javascript:alert(1)">bad</a>')).toBe("<a>bad</a>");
    expect(sanitizeServerRichHtml('<a href="java&#x73;cript:alert(1)">bad</a>')).toBe("<a>bad</a>");
  });

  it("keeps safe links and curated inline styles", () => {
    const out = sanitizeServerRichHtml(
      '<a href="https://example.com" target="_blank" rel="noopener" style="color: red; width: 999px">ok</a>',
    );
    expect(out).toBe('<a href="https://example.com" target="_blank" rel="noopener" style="color:red">ok</a>');
  });

  it("blocks known regex-sanitizer bypasses", () => {
    // Parsed as one quoted src value (as browsers do), never an onerror attribute
    expect(sanitizeServerRichHtml("<img/src=x/onerror=alert(document.cookie)>")).not.toMatch(/\sonerror\s*=/i);
    expect(sanitizeServerRichHtml("<img src=x onerror=alert(1)>")).toBe('<img src="x" />');
    expect(sanitizeServerRichHtml("<a href=javascript:alert(1)>x</a>")).toBe("<a>x</a>");
    expect(sanitizeServerRichHtml('<svg><script>alert(1)</script></svg><p>t</p>')).toBe("<p>t</p>");
    expect(sanitizeServerRichHtml('<p>a</p><iframe src="https://evil.com"></iframe>')).toBe("<p>a</p>");
    expect(sanitizeServerRichHtml('<img src="data:text/html;base64,PHNjcmlwdD4=">')).not.toMatch(/data:/);
  });

  it("keeps escaped payloads as inert text", () => {
    const out = sanitizeServerRichHtml("<p>\"&gt;&lt;sCript&gt; new Image()</p>");
    expect(out).not.toMatch(/<script/i);
    expect(out).toContain("&lt;sCript&gt;");
  });
});
