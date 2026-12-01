// Errors thrown entirely from scripts the browser injected into the page
// (Chrome iOS / WebKit autofill, translate, extensions). Sentry files their
// frames under the page URL (e.g. "/songs:514:344"), never a .js file. All
// of our own code ships as /_next/static/*.js, and the only inline scripts
// we render are two one-liners in app/layout.tsx that can't throw like this.
interface Frame { filename?: string }
interface SentryLikeEvent {
  exception?: { values?: Array<{ stacktrace?: { frames?: Frame[] } }> };
}

export function isInjectedScriptError(event: SentryLikeEvent): boolean {
  const frames = (event.exception?.values ?? []).flatMap(v => v.stacktrace?.frames ?? []);
  const located = frames.filter(f => f.filename && f.filename !== "<anonymous>");
  if (located.length === 0) return false;
  return located.every(f => !/\.m?js(\?|$)/.test(f.filename!.split("#")[0]));
}
