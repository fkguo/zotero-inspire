const adding = new Set<string>();

/** One import per INSPIRE record across the library picker, sidebar and browser. */
export function beginReferenceImport(recid: string): (() => void) | null {
  if (adding.has(recid)) return null;
  adding.add(recid);
  return () => {
    adding.delete(recid);
  };
}
