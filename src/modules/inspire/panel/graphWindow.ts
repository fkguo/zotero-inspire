/** Shared chrome for graph views, independent of paper/author data. */
export function createGraphWindow(doc: Document, classPrefix: string) {
  const backdrop = doc.createElement("div");
  backdrop.className = `${classPrefix}-backdrop`;
  backdrop.style.cssText =
    "position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box";
  const dialog = doc.createElement("div");
  dialog.className = `${classPrefix}-dialog`;
  dialog.setAttribute("role", "dialog");
  dialog.style.cssText =
    "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1100px,92vw);height:min(720px,82vh);min-width:min(560px,96vw);min-height:min(420px,92vh);max-width:96vw;max-height:92vh;background:var(--material-background,#fff);color:var(--fill-primary,#1e293b);border:1px solid var(--fill-quinary,#d1d5db);border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;overflow:hidden;resize:both";
  let saved: string | undefined;
  return {
    backdrop,
    dialog,
    toggleMaximized() {
      if (saved !== undefined) {
        dialog.style.cssText = saved;
        saved = undefined;
      } else {
        saved = dialog.style.cssText;
        Object.assign(dialog.style, {
          left: "2vw",
          top: "4vh",
          transform: "none",
          width: "96vw",
          height: "92vh",
        });
      }
    },
  };
}
