pref-meta = 为新条目获取 INSPIRE 元数据
pref-citekey = 使用 INSPIRE 引用键
pref-extra-order = Extra 字段顺序
pref-arxiv-tag = arXiv 主分类标签
pref-refs-panel = 引用面板
pref-connections-graph = 关系图
pref-reader-history = 阅读器视图导航
pref-nofound = 未找到 INSPIRE 记录
pref-latex-label = 摘要 LaTeX：
pref-latex-mode-unicode = Unicode
    .tooltiptext = 使用 Unicode 字符显示简单公式，轻量渲染
pref-latex-mode-katex = KaTeX（默认）
    .tooltiptext = 使用 KaTeX 高保真渲染复杂 LaTeX 公式
pref-latex-mode-description = KaTeX 可渲染分数、积分、矩阵等复杂公式。仅在获取摘要时有效。

pref-enable =
    .label = 启用

meta-full =
    .label = 包含摘要
meta-noabstract =
    .label = 不含摘要
meta-citations =
    .label = 仅引用次数
meta-no =
    .label = 禁用

citekey-inspire =
    .label = INSPIRE 引用键
citekey-no =
    .label = 禁用

extra-order-citations-first =
    .label = 引用次数优先
extra-order-arxiv-first =
    .label = arXiv ID 优先

pref-cites-column-exclude-self =
    .label = Cites 列：不含自引
pref-cites-column-exclude-self-desc = 在可用时使用不含自引的引用次数。若主列表未刷新，可切换集合或重启 Zotero。

pref-arxiv-in-journal-abbrev =
    .label = （兼容）将 arXiv 号写入 Journal Abbr.
pref-arxiv-in-journal-abbrev-desc = 对未发表论文，将 `arXiv:...` 写入 Journal Abbreviation 字段。

pref-keep-preprint-type =
    .label = 未发表论文保留 Preprint 条目类型
pref-keep-preprint-type-desc = Preprint（及 Report）条目不再改为 Journal Article，直到 INSPIRE 给出期刊发表信息才转换；已存为 Journal Article 的未发表 arXiv 文章会在下次更新元数据时改回 Preprint，从面板导入的未发表文章也直接建为 Preprint。Preprint Watch 也会监测 Preprint 类型条目。上方兼容选项开启时本选项不可用，因为 Journal Abbr. 字段只存在于 Journal Article 类型。

pref-arxiv-tag1 =
    .label = 添加 arXiv 主分类作为标签（如 hep-ph、nucl-th）

pref-max-authors-label = 最大显示作者数：
pref-max-authors-desc = 引用面板中显示 "et al." 前的作者数量（默认：3）

pref-chart-enable =
    .label = 启用统计图表
pref-chart-enable-desc = 在面板顶部显示交互式统计图表（按年份/引用）。
pref-chart-default-collapsed =
    .label = 默认折叠

pref-related-papers-enable =
    .label = 启用“相关论文”标签页
pref-related-papers-enable-desc = 在面板中显示“相关”标签页，推荐与当前论文共享参考文献的论文。

pref-related-papers-exclude-reviews =
    .label = 排除综述论文
pref-related-papers-exclude-reviews-desc = 在“相关”推荐中隐藏综述论文（INSPIRE document_type 包含 review，或发表于 RMP / Phys. Rep. / PPNP / Rep. Prog. Phys. / Annual Reviews 等综述期刊）。

pref-related-papers-max-results-label = 相关论文显示数量：
pref-related-papers-max-results-desc = “相关”标签页最多显示多少条（默认：50）。

pref-citation-graph-max-results-label = 引用关系图显示数量：
pref-citation-graph-max-results-desc = 引用关系图中参考文献/被引文献最多显示多少条（默认：25）。
pref-academic-tree-supplement =
    .label = 用 Academic Family Tree 补充学术谱系
pref-academic-tree-supplement-desc = 从本地快照补充 INSPIRE 未列出的师生关系，以虚线箭头显示。已关联的人物可按所选代数继续展开 INSPIRE 记录。选择“全部关系”并重新加载谱系后生效。

pref-keyboard-shortcuts-title = 键盘快捷键
pref-keyboard-shortcuts-desc = 使用键盘导航和操作条目
pref-keyboard-shortcuts-nav = ↑/↓ 或 j/k：导航条目 · Home/End：跳转到首项/末项 · ←/→：后退/前进
pref-keyboard-shortcuts-action = Enter：打开 PDF 或选中条目 · Space/l：切换关联 · Ctrl+C：复制 BibTeX
pref-keyboard-shortcuts-tab = Tab/Shift+Tab：切换标签页 · Escape：清除焦点

pref-search-history-clear =
    .label = 清除搜索历史
pref-search-history-cleared = 历史已清除
pref-search-history-days-label = 保留搜索历史（天）：

pref-pdf-fuzzy-citation =
    .label = 模糊引用检测（实验性）
pref-pdf-fuzzy-citation-desc = 当 PDF 文本层损坏时（如括号截断）启用激进模式匹配。可能导致误检。

pref-pdf-parse-refs-list =
    .label = 解析 PDF 引用列表（修复多引用对齐问题）
pref-pdf-parse-refs-list-desc = 当 INSPIRE 标签缺失时，扫描 PDF 的参考文献部分以确定引用边界。如果点击 [21] 跳转到 [20] 的第二篇论文，请启用此选项。
pref-pdf-native-overlay-reuse =
    .label = 复用 Zotero 10 引用分析结果
pref-pdf-native-overlay-reuse-desc = 在后台复用 Zotero 10 已完成的引用分析，使引用悬停与查询保持流畅。仅对经过源码审计的 Zotero 10.0 构建启用，重启 Zotero 后生效；其他文档继续使用原有匹配路径。
pref-pdf-force-mapping =
    .label = 当 INSPIRE 不同时强制使用 PDF 映射
pref-pdf-force-mapping-desc = 如果 PDF 和 INSPIRE 引用列表不一致（如 arXiv 版本与发表版本），优先使用 PDF 派生的映射，跳过索引回退以避免错误跳转。

pref-reader-auto-reopen =
    .label = 前进/后退导航时重新打开阅读器标签页
pref-reader-auto-reopen-desc = 启用后，如果阅读器标签页已关闭，在使用前进或后退导航时将自动重新打开。
pref-auto-find-fulltext =
    .label = 添加到文库后自动“查找全文”
pref-auto-find-fulltext-desc = 从面板将参考文献添加到文库时，自动对新条目执行 Zotero 的“查找全文”以获取 PDF（仅单条添加，不含面板的批量导入）。开启时，从 arXiv 浏览器加入的论文（单篇与批量）改附 arXiv 的 PDF。
pref-arxiv-pdf-skip-journal =
    .label = 从 arXiv 浏览器加入的期刊条目不附 arXiv PDF
pref-arxiv-pdf-skip-journal-desc = 开启上面的选项时，arXiv 浏览器作为期刊文章加入的论文（来自 INSPIRE 或按 DOI）不附 arXiv 预印本 PDF；期刊版本可用 Zotero 的“查找可用 PDF”获取。预印本条目照常附上。

pref-nofound-enable =
    .label = 为没有 INSPIRE 记录的条目添加标签
pref-nofound-tag-label = 标签名称：

pref-local-cache = 本地缓存
pref-local-cache-enable =
    .label = 启用本地缓存以支持离线访问
pref-local-cache-enable-desc = 将引用和被引数据缓存到磁盘。加快加载速度并支持离线浏览。
pref-local-cache-show-source =
    .label = 在面板中显示缓存来源指示器
pref-local-cache-ttl-label = 缓存过期时间（被引数据）：
pref-local-cache-ttl-unit = 小时
pref-local-cache-ttl-desc = 被引和作者论文数据的保留时间。引用数据永久缓存。
pref-local-cache-dir-label = 存储位置：
pref-local-cache-dir-browse =
    .label = 浏览...
pref-local-cache-dir-reset =
    .label = 重置
pref-local-cache-dir-desc = 留空则使用默认位置（Zotero 数据目录）。自定义目录不会与 Zotero 同步。
pref-local-cache-compression =
    .label = 压缩缓存文件（gzip）
pref-local-cache-compression-desc = 对大型缓存文件减少约 80% 的磁盘使用。建议引用较多的用户启用。
pref-local-cache-enrich-title = 元数据补全
pref-local-cache-enrich-desc = 控制补全引用元数据时并行获取的 INSPIRE 记录数量。
pref-local-cache-enrich-batch-label = 批量大小：
pref-local-cache-enrich-parallel-label = 并行请求：
pref-local-cache-enrich-hint = 较大的值更快但可能触发 INSPIRE 错误（HTTP 502/400）。允许范围：25-110 条，1-5 个请求。
pref-local-cache-enrich-info = 当前：{ $batch } 条 / { $parallel } 个请求。默认值：{ $defaultBatch } 条 / { $defaultParallel } 个请求。
pref-local-cache-clear =
    .label = 清除缓存
pref-local-cache-cleared = 缓存已清除（{ $count } 个文件）
pref-local-cache-stats = { $count } 个文件，{ $size }

pref-smart-update = 智能更新
pref-smart-update-enable =
    .label = 启用智能更新模式
pref-smart-update-enable-desc = 仅更新已变更的字段。保留用户编辑内容，更新前显示预览。
pref-smart-update-preview =
    .label = 更新前显示预览对话框
pref-smart-update-preview-desc = 查看检测到的变更并选择要更新的字段。
pref-smart-update-auto-check =
    .label = 选中条目时自动检查更新
pref-smart-update-auto-check-desc = 选中条目时自动从 INSPIRE 检查新元数据。如发现变更则显示更新通知。
pref-smart-update-protect-title = 受保护字段
pref-smart-update-protect-desc = 如果您已输入数据，则跳过这些字段（不会覆盖您的编辑）。
pref-smart-update-protect-field-title =
    .label = 标题
pref-smart-update-protect-field-authors =
    .label = 作者
pref-smart-update-protect-field-abstract =
    .label = 摘要
pref-smart-update-protect-field-journal =
    .label = 期刊
pref-smart-update-protected-names-title = 受保护的作者姓名
pref-smart-update-protected-names-desc = 此列表中的作者姓名在更新时将被保留。带变音符号的姓名（如 ä、ö、ü、ß 等）会自动检测。
pref-smart-update-protected-names-input =
    .placeholder = 例如：Meißner, Müller, O'Brien

pref-preprint-watch = 预印本监控
pref-preprint-watch-enable =
    .label = 启用预印本发表状态监控
pref-preprint-watch-enable-desc = 检测库中未正式发表的 arXiv 预印本，并检查它们是否已正式发表。
pref-preprint-watch-startup =
    .label = Zotero 启动时自动检查
pref-preprint-watch-startup-desc = 每天首次启动时检查一次。如果 24 小时内已检查过，则跳过。
pref-preprint-watch-notify =
    .label = 发现已发表时显示通知
pref-preprint-watch-notify-desc = 当发现预印本已正式发表时显示通知。

pref-collab-tags = 合作组标签
pref-collab-tag-enable =
    .label = 启用合作组标签
pref-collab-tag-enable-desc = 根据 INSPIRE 合作组信息自动添加标签（如 ATLAS、CMS、LHCb）。
pref-collab-tag-auto =
    .label = 更新/导入时添加标签
pref-collab-tag-auto-desc = 从 INSPIRE 更新条目或导入时自动添加合作组标签。
pref-collab-tag-template-label = 标签格式：
pref-collab-tag-template-desc = 使用 {"{name}"} 作为合作组名称占位符。示例：{"{name}"}、#collab/{"{name}"}、collab:{"{name}"}

pref-funding-extraction = 基金提取
pref-funding-mode-all =
    .label = 提取所有资助机构
pref-funding-mode-china =
    .label = 仅中国资助机构（国自然、中科院、科技部等）
pref-funding-mode-nsfc =
    .label = 仅提取国自然（NSFC）基金号
pref-funding-mode-custom =
    .label = 自定义资助机构列表
pref-funding-mode-desc = 选择保留哪些资助者。“仅国自然”会涵盖致谢中各种写法（NSFC、NNSFC、National Natural Science Foundation of China、国家自然科学基金等）。“所有”包含 DOE、NSF、ERC 等。
pref-funding-custom-label = 资助机构：
pref-funding-custom-placeholder =
    .placeholder = 例如 NSFC, MoST, CAS
pref-funding-custom-desc = 仅在“自定义列表”模式下生效。填写简称或全称，用逗号或换行分隔（例如 NSFC、科技部、DOE）。不区分大小写。

pref-dev = 开发者
pref-dev-panel-layout =
    .label = 启用面板布局调试（Citing…）
pref-dev-panel-layout-desc = 输出 [PANEL-LAYOUT] 调试日志，并在面板状态栏显示“Copy layout”按钮（用于定位溢出/遮挡问题）。

pref-arxiv-browser = arXiv 浏览器
pref-arxiv-browser-default-subscription = 打开时的订阅：
pref-arxiv-browser-first-subscription =
    .label = 第一个订阅
pref-arxiv-browser-no-subscription = 尚无订阅：请在 arXiv 浏览器中新建（查看 → arXiv 浏览器）。
pref-arxiv-browser-open-days = 打开时显示：
pref-arxiv-browser-open-newest =
    .label = 最新一日
pref-arxiv-browser-open-recent =
    .label = 最近 5 个公告日
pref-arxiv-browser-open-week =
    .label = 本周
pref-arxiv-browser-abstracts =
    .label = 在列表中显示摘要（所选论文的摘要总在详情栏中）
pref-arxiv-browser-page-size = 每页篇数：
pref-arxiv-browser-page-size-desc = 10 至 500；也可在列表中更改。
pref-arxiv-browser-open-on-startup =
    .label = 启动 Zotero 时打开 arXiv 浏览器

pref-help = { $name } 版本 { $version } { $time }
