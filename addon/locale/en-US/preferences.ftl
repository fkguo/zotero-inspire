pref-meta = Fetch INSPIRE Metadata for New Items
pref-citekey = Use INSPIRE Citekey
pref-extra-order = Field Order in Extra
pref-arxiv-tag = arXiv Primary Category Tag
pref-refs-panel = References Panel
pref-connections-graph = Connections Graph
pref-reader-history = Reader View Navigation
pref-nofound = INSPIRE Record Not Found
pref-latex-label = Abstract LaTeX:
pref-latex-mode-unicode = Unicode
    .tooltiptext = Use Unicode characters for simple formulas. Lightweight rendering.
pref-latex-mode-katex = KaTeX (default)
    .tooltiptext = Use KaTeX to render complex LaTeX formulas with high fidelity.
pref-latex-mode-description = KaTeX renders complex equations (fractions, integrals, matrices). Only applies when fetching abstracts.

pref-enable =
    .label = Enable

meta-full =
    .label = With abstracts
meta-noabstract =
    .label = Without abstracts
meta-citations =
    .label = Citation counts only
meta-no =
    .label = Disabled

citekey-inspire =
    .label = INSPIRE citekey
citekey-no =
    .label = Disabled

extra-order-citations-first =
    .label = Citations first
extra-order-arxiv-first =
    .label = arXiv ID first

pref-cites-column-exclude-self =
    .label = Cites column: exclude self-citations
pref-cites-column-exclude-self-desc = Use citation counts without self-citations (when available). If the items list doesn't update, switch collections or restart Zotero.

pref-arxiv-in-journal-abbrev =
    .label = Legacy: write arXiv ID into Journal Abbr.
pref-arxiv-in-journal-abbrev-desc = For unpublished papers, store `arXiv:...` in the Journal Abbreviation field.

pref-keep-preprint-type =
    .label = Keep Preprint item type for unpublished papers
pref-keep-preprint-type-desc = Preprint (and Report) items are not converted to Journal Article until INSPIRE reports a journal publication. Unpublished arXiv papers stored as Journal Article are turned back into Preprint on their next metadata update, and papers imported from the panel are created as Preprint. Preprint Watch also monitors Preprint items. Not available while the legacy option above is on, because the Journal Abbr. field only exists for Journal Article.

pref-arxiv-tag1 =
    .label = Add arXiv primary category as tag (e.g., hep-ph, nucl-th)

pref-max-authors-label = Maximum authors to display:
pref-max-authors-desc = Number of authors shown before "et al." in the references panel (default: 3)

pref-chart-enable =
    .label = Enable statistics chart
pref-chart-enable-desc = Show interactive statistics chart (by year/citations) at the top of the panel.
pref-chart-default-collapsed =
    .label = Collapsed by default

pref-related-papers-enable =
    .label = Enable Related Papers tab
pref-related-papers-enable-desc = Show a Related tab that recommends papers sharing references with the current paper.

pref-related-papers-exclude-reviews =
    .label = Exclude review articles
pref-related-papers-exclude-reviews-desc = Hide review articles (document type: review) and papers in major review journals (RMP, Phys. Rep., PPNP, Rep. Prog. Phys., Annual Reviews) in Related recommendations.

pref-related-papers-max-results-label = Related papers to show:
pref-related-papers-max-results-desc = Maximum number of items displayed in the Related tab (default: 50).

pref-citation-graph-max-results-label = Citation graph papers to show:
pref-citation-graph-max-results-desc = Maximum number of references and cited-by papers shown in the citation graph (default: 25).
pref-academic-tree-supplement =
    .label = Supplement Academic Tree with Academic Family Tree data
pref-academic-tree-supplement-desc = Dashed arrows show additional training links from the local snapshot. For linked authors, the tree follows INSPIRE records up to the selected depth. Select All relationships and reload the tree.

pref-keyboard-shortcuts-title = Keyboard Shortcuts
pref-keyboard-shortcuts-desc = Navigate and interact with entries using keyboard
pref-keyboard-shortcuts-nav = ↑/↓ or j/k: Navigate entries · Home/End: Jump to first/last · ←/→: Back/Forward
pref-keyboard-shortcuts-action = Enter: Open PDF or select item · Space/l: Toggle link · Ctrl+C: Copy BibTeX
pref-keyboard-shortcuts-tab = Tab/Shift+Tab: Switch tabs · Escape: Clear focus

pref-search-history-clear =
    .label = Clear Search History
pref-search-history-cleared = History cleared
pref-search-history-days-label = Keep search history for (days):

pref-pdf-fuzzy-citation =
    .label = Fuzzy citation detection (experimental)
pref-pdf-fuzzy-citation-desc = Enable aggressive pattern matching when PDF text layer is broken (e.g., brackets truncated). May cause false positives.

pref-pdf-parse-refs-list =
    .label = Parse PDF reference list (fixes multi-citation alignment)
pref-pdf-parse-refs-list-desc = Scans the PDF's References section to determine citation boundaries when INSPIRE labels are missing. Enable this if clicking [21] jumps to [20]'s second paper.
pref-pdf-native-overlay-reuse =
    .label = Reuse Zotero 10 citation analysis
pref-pdf-native-overlay-reuse-desc = Reuses completed Zotero 10 citation results in the background to make citation hover and lookup responsive. Applies only to source-audited Zotero 10.0 builds and takes effect after restart; other documents keep the ordinary matching path.
pref-pdf-force-mapping =
    .label = Force PDF mapping when INSPIRE differs
pref-pdf-force-mapping-desc = If PDF and INSPIRE reference lists diverge (e.g., arXiv vs published version), prefer PDF-derived mapping and skip index fallback to avoid wrong jumps.

pref-reader-auto-reopen =
    .label = Reopen reader tab when navigating back/forward
pref-reader-auto-reopen-desc = When enabled, if the reader tab was closed, it will be reopened automatically when using Back or Forward navigation.
pref-auto-find-fulltext =
    .label = Auto "Find Full Text" after adding to library
pref-auto-find-fulltext-desc = When you add a reference to your library from the panel, automatically run Zotero's Find Full Text on the new item to fetch its PDF (single-item adds only, not the panel's batch import). When on, papers added from the arXiv browser, singly or in batches, get the arXiv PDF instead.
pref-arxiv-pdf-skip-journal =
    .label = No arXiv PDF for journal articles added from the arXiv browser
pref-arxiv-pdf-skip-journal-desc = With the option above on, a paper the arXiv browser adds as a journal article (from INSPIRE or by its DOI) gets no arXiv preprint PDF; use Zotero's Find Available PDF for the journal version. Preprints still get theirs.

pref-nofound-enable =
    .label = Add tag to items without INSPIRE record
pref-nofound-tag-label = Tag name:

pref-local-cache = Local Cache
pref-local-cache-enable =
    .label = Enable local cache for offline access
pref-local-cache-enable-desc = Cache references and cited-by data to disk. Speeds up loading and enables offline browsing.
pref-local-cache-show-source =
    .label = Show cache source indicator in panel
pref-local-cache-ttl-label = Cache expiry (cited-by data):
pref-local-cache-ttl-unit = hours
pref-local-cache-ttl-desc = How long to keep cited-by and author papers data. References are cached permanently.
pref-local-cache-dir-label = Storage location:
pref-local-cache-dir-browse =
    .label = Browse...
pref-local-cache-dir-reset =
    .label = Reset
pref-local-cache-dir-desc = Leave empty to use default location (Zotero Data Directory). Custom directory will NOT sync with Zotero.
pref-local-cache-compression =
    .label = Compress cache files (gzip)
pref-local-cache-compression-desc = Reduces disk usage by ~80% for large cache files. Recommended for users with many references.
pref-local-cache-enrich-title = Metadata enrichment
pref-local-cache-enrich-desc = Controls how many INSPIRE records are fetched in parallel when completing reference metadata.
pref-local-cache-enrich-batch-label = Batch size:
pref-local-cache-enrich-parallel-label = Parallel requests:
pref-local-cache-enrich-hint = Larger values are faster but may trigger INSPIRE errors (HTTP 502/400). Allowed range: 25–110 entries, 1–5 requests.
pref-local-cache-enrich-info = Current: { $batch } entries / { $parallel } requests. Defaults: { $defaultBatch } entries / { $defaultParallel } requests.
pref-local-cache-clear =
    .label = Clear Cache
pref-local-cache-cleared = Cache cleared ({ $count } files)
pref-local-cache-stats = { $count } files, { $size }

pref-smart-update = Smart Update
pref-smart-update-enable =
    .label = Enable smart update mode
pref-smart-update-enable-desc = Only update fields that have changed. Preserves user edits and shows a preview before updating.
pref-smart-update-preview =
    .label = Show preview dialog before updating
pref-smart-update-preview-desc = Review detected changes and choose which fields to update.
pref-smart-update-auto-check =
    .label = Auto-check for updates when item is selected
pref-smart-update-auto-check-desc = Automatically check INSPIRE for new metadata when you select an item. Shows update notification if changes are found.
pref-smart-update-protect-title = Protected fields
pref-smart-update-protect-desc = Skip these fields if you have already entered data (won't overwrite your edits).
pref-smart-update-protect-field-title =
    .label = Title
pref-smart-update-protect-field-authors =
    .label = Authors
pref-smart-update-protect-field-abstract =
    .label = Abstract
pref-smart-update-protect-field-journal =
    .label = Journal
pref-smart-update-protected-names-title = Protected author names
pref-smart-update-protected-names-desc = Author names in this list will be preserved even when updating. Diacritics (ä, ö, ü, ß, etc.) are auto-detected.
pref-smart-update-protected-names-input =
    .placeholder = e.g., Meißner, Müller, O'Brien

pref-preprint-watch = Preprint Watch
pref-preprint-watch-enable =
    .label = Enable preprint publication monitoring
pref-preprint-watch-enable-desc = Detect unpublished arXiv preprints in your library and check if they have been published.
pref-preprint-watch-startup =
    .label = Check automatically on Zotero startup
pref-preprint-watch-startup-desc = Checks once per day on the first startup. Skips if already checked within the last 24 hours.
pref-preprint-watch-notify =
    .label = Show notification when publications found
pref-preprint-watch-notify-desc = Display a notification when preprints are found to have been published.

pref-collab-tags = Collaboration Tags
pref-collab-tag-enable =
    .label = Enable collaboration tags
pref-collab-tag-enable-desc = Automatically add tags based on INSPIRE collaboration information (e.g., ATLAS, CMS, LHCb).
pref-collab-tag-auto =
    .label = Add tags when updating/importing
pref-collab-tag-auto-desc = Automatically add collaboration tags when items are updated from INSPIRE or imported.
pref-collab-tag-template-label = Tag format:
pref-collab-tag-template-desc = Use {"{name}"} for collaboration name. Examples: {"{name}"}, #collab/{"{name}"}, collab:{"{name}"}

pref-funding-extraction = Funding Extraction
pref-funding-mode-all =
    .label = Extract all funding agencies
pref-funding-mode-china =
    .label = Chinese funding agencies only (NSFC, CAS, MoST, ...)
pref-funding-mode-nsfc =
    .label = NSFC grant numbers only
pref-funding-mode-custom =
    .label = Custom list of funding agencies
pref-funding-mode-desc = Choose which funders to keep. "NSFC only" captures every way the acknowledgment writes it (NSFC, NNSFC, National Natural Science Foundation of China, 国家自然科学基金, ...). "All" includes DOE, NSF, ERC, etc.
pref-funding-custom-label = Funders:
pref-funding-custom-placeholder =
    .placeholder = e.g. NSFC, MoST, CAS
pref-funding-custom-desc = Used only for "Custom list". Enter abbreviations or full names, separated by commas or new lines (e.g. NSFC, Ministry of Science and Technology of China, DOE). Case-insensitive.

pref-dev = Developer
pref-dev-panel-layout =
    .label = Enable panel layout debug (Citing…)
pref-dev-panel-layout-desc = Logs [PANEL-LAYOUT] lines and shows a "Copy layout" button in the panel header (for debugging).

pref-arxiv-browser = arXiv Browser
pref-arxiv-browser-default-subscription = Opens with the subscription:
pref-arxiv-browser-first-subscription =
    .label = The first one
pref-arxiv-browser-no-subscription = No subscription yet: make one in the arXiv browser (View → arXiv Browser).
pref-arxiv-browser-open-days = Opens with:
pref-arxiv-browser-open-newest =
    .label = The newest day
pref-arxiv-browser-open-recent =
    .label = The last 5 announcement days
pref-arxiv-browser-open-week =
    .label = This week
pref-arxiv-browser-abstracts =
    .label = Show the abstracts in the list (the chosen paper's abstract is always in the detail pane)
pref-arxiv-browser-page-size = Papers per page:
pref-arxiv-browser-page-size-desc = From 10 to 500; the list can also change it.
pref-arxiv-browser-open-on-startup =
    .label = Open the arXiv browser when Zotero starts

pref-help = { $name } Build { $version } { $time }
