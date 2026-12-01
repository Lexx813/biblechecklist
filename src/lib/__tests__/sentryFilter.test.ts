import { describe, it, expect } from "vitest";
import { isInjectedScriptError } from "../sentryFilter";

const ev = (...filenames: (string | undefined)[]) => ({
  exception: { values: [{ stacktrace: { frames: filenames.map(filename => ({ filename })) } }] },
});

describe("isInjectedScriptError", () => {
  it("flags stacks made only of inline page-URL frames", () => {
    expect(isInjectedScriptError(ev("https://jwstudy.org/songs", "https://jwstudy.org/songs/even-if-not"))).toBe(true);
  });

  it("keeps errors with any bundled .js frame", () => {
    expect(isInjectedScriptError(ev("https://jwstudy.org/songs", "https://jwstudy.org/_next/static/chunks/1255-9ebec20f.js"))).toBe(false);
    expect(isInjectedScriptError(ev("https://jwstudy.org/_next/static/chunks/a.js?v=1"))).toBe(false);
  });

  it("keeps errors with no usable stack", () => {
    expect(isInjectedScriptError({})).toBe(false);
    expect(isInjectedScriptError(ev(undefined, "<anonymous>"))).toBe(false);
  });
});
