const NS = "http://www.w3.org/2000/svg";

/** Keep the attribution below the original image, even for a single narrow chain. */
function appendCredit(
  doc: Document,
  svg: SVGSVGElement,
  credit: string,
  width: number,
  height: number,
) {
  const words = credit.split(" ");
  const cell = 6;
  width = Math.max(width, ...words.map((word) => word.length * cell + 24));
  const lines: string[] = [];
  for (const word of words) {
    const previous = lines.at(-1);
    if (previous && (previous.length + 1 + word.length) * cell <= width - 24)
      lines[lines.length - 1] += " " + word;
    else lines.push(word);
  }
  const footer = doc.createElementNS(NS, "rect");
  footer.setAttribute("y", String(height));
  footer.setAttribute("width", String(width));
  footer.setAttribute("height", String(lines.length * 14 + 12));
  footer.setAttribute("fill", "#fff");
  const text = doc.createElementNS(NS, "text");
  text.setAttribute("font-family", "monospace");
  text.setAttribute("font-size", "10");
  text.setAttribute("fill", "#475569");
  for (const [i, line] of lines.entries()) {
    const span = doc.createElementNS(NS, "tspan");
    span.setAttribute("x", String(width / 2));
    span.setAttribute("text-anchor", "middle");
    span.setAttribute("y", String(height + 16 + i * 14));
    span.setAttribute("textLength", String(line.length * cell));
    span.textContent = line + (i === lines.length - 1 ? "" : " ");
    text.append(span);
  }
  svg.append(footer, text);
  return { width, height: height + lines.length * 14 + 12 };
}

/** Resolve theme styles for portable, standalone SVG export. */
export function serializeAcademicSVG(
  doc: Document,
  element: SVGSVGElement,
  full: boolean,
  width: number,
  height: number,
  credit?: string,
) {
  const clone = element.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute("style");
  if (credit)
    ({ width, height } = appendCredit(doc, clone, credit, width, height));
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
  if (full) clone.querySelector("g")?.removeAttribute("transform");
  const colors: Record<string, string> = {
    "--color-accent": "#0060df",
    "--fill-primary": "#1e293b",
    "--fill-secondary": "#64748b",
    "--fill-tertiary": "#94a3b8",
    "--fill-quaternary": "#cbd5e1",
    "--material-background": "#ffffff",
  };
  for (const hit of Array.from(
    clone.querySelectorAll("[data-edge-hit]"),
  ) as Element[])
    hit.remove();
  for (const el of [
    clone,
    ...Array.from(clone.querySelectorAll("*")),
  ] as Element[]) {
    el.removeAttribute("tabindex");
    for (const attribute of [...el.attributes]) {
      if (attribute.value.includes("color-mix("))
        el.setAttribute(
          attribute.name,
          attribute.value.includes("--color-accent")
            ? "#ebf2fc"
            : attribute.name === "stroke"
              ? "#dde4ec"
              : "#f8f9f9",
        );
      else if (attribute.value.includes("var("))
        el.setAttribute(
          attribute.name,
          attribute.value.replace(
            /var\((--[\w-]+),[^)]+\)/g,
            (_, key: string) => colors[key] || "#64748b",
          ),
        );
    }
  }
  const background = doc.createElementNS(NS, "rect");
  background.setAttribute("width", "100%");
  background.setAttribute("height", "100%");
  background.setAttribute("fill", "#fff");
  clone.prepend(background);
  return { svg: new XMLSerializer().serializeToString(clone), width, height };
}
