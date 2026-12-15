/** Move a popup from its title bar, keeping it within its own window. */
export function makeDialogDraggable(
  dialog: HTMLElement,
  header: HTMLElement,
): () => void {
  const win = dialog.ownerDocument.defaultView;
  if (!win) return () => {};
  let origin: { x: number; y: number; left: number; top: number } | undefined;
  let moved = false;

  const place = (left: number, top: number): void => {
    const { width, height } = dialog.getBoundingClientRect();
    dialog.style.left = `${Math.max(0, Math.min(left, win.innerWidth - width))}px`;
    dialog.style.top = `${Math.max(0, Math.min(top, win.innerHeight - height))}px`;
  };

  const move = (event: MouseEvent): void => {
    if (!origin) return;
    place(
      origin.left + event.clientX - origin.x,
      origin.top + event.clientY - origin.y,
    );
    moved = true;
  };

  const end = (): void => {
    origin = undefined;
    win.removeEventListener("mousemove", move, true);
    win.removeEventListener("mouseup", end, true);
    win.removeEventListener("blur", end);
  };

  const start = (event: MouseEvent): void => {
    if (
      event.button !== 0 ||
      origin ||
      (event.target as Element | null)?.closest(
        "button, input, textarea, select, a, [contenteditable=true]",
      )
    )
      return;
    event.preventDefault();
    const { left, top } = dialog.getBoundingClientRect();
    // Centered and bottom-aligned dialogs switch to explicit window coordinates.
    dialog.style.position = "fixed";
    dialog.style.inset = "auto";
    dialog.style.margin = "0";
    dialog.style.transform = "none";
    place(left, top);
    origin = { x: event.clientX, y: event.clientY, left, top };
    win.addEventListener("mousemove", move, true);
    win.addEventListener("mouseup", end, true);
    win.addEventListener("blur", end);
  };

  const resize = (): void => {
    if (moved) {
      const { left, top } = dialog.getBoundingClientRect();
      place(left, top);
    }
  };
  win.addEventListener("resize", resize);
  header.addEventListener("mousedown", start);
  return () => {
    end();
    win.removeEventListener("resize", resize);
    header.removeEventListener("mousedown", start);
  };
}
