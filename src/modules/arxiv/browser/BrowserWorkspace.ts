import { getString } from "../../../utils/locale";
import { isDarkMode } from "../../inspire/styles";
import { applyPillButtonStyle } from "../../pickerUI";
import {
  ArxivBrowserView,
  type ArxivBrowserViewOptions,
} from "./ArxivBrowserView";
import { button, html } from "./dom";
import {
  InspireSearchPane,
  type InspireSearchPaneOptions,
} from "./InspireSearchPane";

/** The two sources keep their own state while the other one is visible. */
export class BrowserWorkspace {
  private readonly arxiv: ArxivBrowserView;
  private readonly arxivHost: HTMLElement;
  private readonly inspireHost: HTMLElement;
  private readonly arxivMode: HTMLButtonElement;
  private readonly inspireMode: HTMLButtonElement;
  private inspire?: InspireSearchPane;

  constructor(
    root: HTMLElement,
    arxivOptions: ArxivBrowserViewOptions,
    inspireOptions: InspireSearchPaneOptions = {},
  ) {
    const doc = root.ownerDocument;
    const modes = html(doc, "div", "arxiv-browser__mode-switch");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", getString("arxiv-browser-source"));
    this.arxivMode = button(doc, "arXiv", () => this.show(false));
    this.inspireMode = button(doc, "INSPIRE", () => this.show(true));
    modes.append(this.arxivMode, this.inspireMode);
    this.arxivHost = html(doc, "div", "arxiv-browser__mode-panel");
    this.inspireHost = html(doc, "div", "arxiv-browser__mode-panel");
    this.arxivHost.id = "arxiv-browser-source-arxiv";
    this.inspireHost.id = "arxiv-browser-source-inspire";
    this.arxivMode.setAttribute("aria-controls", this.arxivHost.id);
    this.inspireMode.setAttribute("aria-controls", this.inspireHost.id);
    root.replaceChildren(modes, this.arxivHost, this.inspireHost);
    this.arxiv = new ArxivBrowserView(this.arxivHost, arxivOptions);
    this.inspireOptions = {
      followLibrary: arxivOptions.followLibrary,
      followItems: arxivOptions.followItems,
      library: {
        pickTarget: arxivOptions.pickTarget,
        addRecord: arxivOptions.addRecord,
        pickRelated: arxivOptions.pickRelated
          ? (id) =>
              doc.defaultView
                ? arxivOptions.pickRelated!(doc.defaultView, id)
                : Promise.resolve([])
          : undefined,
      },
      ...inspireOptions,
    };
    this.show(false);
  }

  private readonly inspireOptions: InspireSearchPaneOptions;

  showHtml(paper: Parameters<ArxivBrowserView["showHtml"]>[0]): void {
    this.show(false);
    this.arxiv.showHtml(paper);
  }

  dispose(): void {
    this.arxiv.dispose();
    this.inspire?.dispose();
  }

  private show(inspire: boolean): void {
    this.arxiv.setActive(!inspire);
    if (!inspire) this.inspire?.hidePopups();
    this.inspireHost.hidden = !inspire;
    this.arxivMode.setAttribute("aria-pressed", String(!inspire));
    this.inspireMode.setAttribute("aria-pressed", String(inspire));
    const dark = isDarkMode(this.arxivHost.ownerDocument);
    applyPillButtonStyle(this.arxivMode, !inspire, dark);
    applyPillButtonStyle(this.inspireMode, inspire, dark);
    if (inspire && !this.inspire) {
      this.inspire = new InspireSearchPane(
        this.inspireHost,
        this.inspireOptions,
      );
      this.inspire.focus();
    }
  }
}
