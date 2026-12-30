startup-begin = 插件正在加载
startup-finish = 插件已准备就绪
menuitem-label = 插件模板：辅助示例
menupopup-label = INSPIRE
menuitem-open-inspire = 在 INSPIRE 中查看
menuitem-submenulabel0 = 包含摘要
menuitem-submenulabel1 = 不含摘要
menuitem-submenulabel2 = 仅引用次数
menuitem-download-cache = 下载引用缓存
menuitem-citation-graph-merge = 关系图…
menuitem-cancel-update = 取消更新

download-cache-progress-title = 正在下载引用缓存
download-cache-start =
  { $total ->
    [one] 正在准备 1 条缓存...
   *[other] 正在准备 { $total } 条缓存...
  }
download-cache-progress = 已缓存 { $done } / { $total } 条
download-cache-success =
  { $success ->
    [one] 已缓存 1 条引用
   *[other] 已缓存 { $success } 条引用
  }
download-cache-failed =
  { $failed ->
    [one] 1 条缓存失败
   *[other] { $failed } 条缓存失败
  }
download-cache-no-selection = 请选择至少一条常规条目以下载引用缓存
download-cache-no-recid = 无法找到所选条目的 INSPIRE ID
download-cache-disabled = 请在「首选项 → INSPIRE」中启用本地缓存以使用此功能
download-cache-cancelled-title = 缓存下载已取消
download-cache-cancelled = 取消前已缓存 { $done } / { $total } 条

references-panel-tab-references = 引用
references-panel-tab-cited = 被引
references-panel-tab-related = 相关
references-panel-tab-entry-cited = 引用...
references-panel-tab-author-papers = 作者
connections-graph-title = 关系图
references-panel-citation-graph-button = 关系图
references-panel-citation-graph-tooltip = 显示关系图：引用关系图与学术谱系（左键打开，右键展开）
references-panel-citation-graph-title = 引用关系图
references-panel-citation-graph-hint = 左键打开 · 右键展开 · Cmd/Ctrl+左键添加种子
references-panel-citation-graph-title-multi = 引用关系图：{ $count } 个种子
references-panel-citation-graph-hint-multi = 左键打开 · 右键展开 · Cmd/Ctrl+左键添加种子
references-panel-citation-graph-back = 上一个引用关系图
references-panel-citation-graph-back-tooltip = 返回上一个引用关系图
references-panel-citation-graph-forward = 下一个引用关系图
references-panel-citation-graph-forward-tooltip = 前往下一个引用关系图
references-panel-citation-graph-close = 关闭
references-panel-citation-graph-disabled-pdg = 已为 PDG《Review of Particle Physics》禁用引用关系图
references-panel-citation-graph-add-seed = + 添加种子
references-panel-citation-graph-seeds-title = 种子（{ $count }）
references-panel-citation-graph-seeds-hint = 点击 × 移除 · Cmd/Ctrl+左键节点添加种子 · 右键节点打开为新图
references-panel-citation-graph-seed-remove = 移除种子
references-panel-citation-graph-seed-already-added = 该种子已添加
references-panel-citation-graph-nodes-label = 节点
references-panel-citation-graph-toggle-connections = 连接
references-panel-citation-graph-toggle-reviews = 含综述
references-panel-citation-graph-toggle-reviews-exclude = 不含综述
references-panel-citation-graph-toggle-reviews-tooltip = 切换是否包含综述/PDG
references-panel-citation-graph-connections-loading = 连接：加载中…
references-panel-citation-graph-connections-count = 连接：{ $count }
references-panel-citation-graph-connections-too-many = 节点过多无法计算连接，请降低“节点”滑块后再试。
references-panel-citation-graph-no-graph = 尚未加载引用关系图
references-panel-citation-graph-not-in-library = 论文“{ $title }”不在你的 Zotero 库中。请使用悬停预览在 INSPIRE 中打开。
references-panel-citation-graph-enrich-network-needed = 需要联网才能补全引用关系图；当前显示的是缓存结果。
references-panel-citation-graph-add-seed-title = 添加种子论文
references-panel-citation-graph-add-seed-search-placeholder = 搜索 INSPIRE…
references-panel-citation-graph-add-seed-zotero-search-placeholder = 搜索 Zotero…
references-panel-citation-graph-add-seed-search = 搜索
references-panel-citation-graph-add-seed-add = 添加
references-panel-citation-graph-add-seed-remove = 移除
references-panel-citation-graph-add-seed-from-zotero = 来自 Zotero
references-panel-citation-graph-add-seed-no-zotero = 请选择带有 INSPIRE ID 的 Zotero 条目作为种子。
references-panel-citation-graph-add-seed-zotero-search-hint = 输入以搜索 Zotero…
references-panel-citation-graph-add-seed-zotero-no-results = 未找到包含 INSPIRE ID 的 Zotero 条目。
references-panel-citation-graph-add-seed-from-inspire = 来自 INSPIRE 搜索
references-panel-citation-graph-add-seed-search-hint = 输入以搜索 INSPIRE…
references-panel-citation-graph-add-seed-no-results = 无结果
references-panel-citation-graph-save = 💾 保存▼
references-panel-citation-graph-export = 📤 导出▼
references-panel-citation-graph-load = 📥 加载
references-panel-citation-graph-save-to-data-dir = 保存到 Zotero 数据目录
references-panel-citation-graph-save-as = 另存为…
references-panel-citation-graph-save-file-title = 保存引用关系图
references-panel-citation-graph-save-no-data = 暂无可保存的数据
references-panel-citation-graph-save-dir-failed = 无法访问 Zotero 数据目录
references-panel-citation-graph-save-success = 已保存
references-panel-citation-graph-export-json = 导出 JSON（完整数据）…
references-panel-citation-graph-export-csv = 导出 CSV（节点）…
references-panel-citation-graph-export-svg = 导出 SVG…
references-panel-citation-graph-export-png = 导出 PNG…
references-panel-citation-graph-export-bibtex = 导出 BibTeX…
references-panel-citation-graph-export-file-title = 导出引用关系图
references-panel-citation-graph-export-success = 已导出
references-panel-citation-graph-export-failed = 导出失败
references-panel-citation-graph-export-bibtex-no-recid = 没有可导出的 INSPIRE recid
references-panel-citation-graph-load-from-file = 从文件加载…
references-panel-citation-graph-load-recent = 最近保存
references-panel-citation-graph-load-file-title = 加载引用关系图
references-panel-citation-graph-load-success = 已加载
references-panel-citation-graph-load-failed = 加载失败

citation-graph-merge-no-selection = 请选择至少两条带有 INSPIRE ID 的条目以合并引用关系图。
citation-graph-merge-truncated = 选择条目过多；仅使用前 { $count } 个种子。
references-panel-status-empty = 选择一条条目以加载 INSPIRE 数据
references-panel-reader-mode = 阅读器视图中不支持 INSPIRE 数据
references-panel-select-item = 请选择单个常规条目以查看 INSPIRE 数据
references-panel-no-recid = 未找到此条目的 INSPIRE 记录
references-panel-recid-found = INSPIRE 记录发现！正在加载引用...
references-panel-status-loading = 正在加载引用...
references-panel-status-loading-cited = 正在加载被引记录...
references-panel-status-loading-related = 正在发现相关论文...
references-panel-status-loading-related-progress = 正在发现相关论文... { $done }/{ $total }
references-panel-status-related-disabled-pdg = 已为 PDG《Review of Particle Physics》禁用“相关论文”
references-panel-status-loading-entry = 正在加载所选引用的被引记录...
references-panel-status-loading-author = 正在加载作者论文...
references-panel-status-error = 从 INSPIRE 加载数据失败
references-panel-status-stale-cache = 使用离线缓存（{ $hours }小时前）- 数据可能已过期
references-panel-empty-list = 暂无引用
references-panel-empty-cited = 未找到被引记录
references-panel-empty-related = 未找到相关论文
references-panel-empty-related-disabled-pdg = PDG《Review of Particle Physics》过于通用，已禁用“相关论文”推荐。
references-panel-entry-empty = 选择一条引用以查看被引记录
references-panel-author-empty = 未找到该作者的论文
references-panel-no-match = 没有条目符合当前筛选条件
references-panel-refresh = 刷新
references-panel-back = 后退
references-panel-back-tooltip = 返回上一条 Zotero 条目
references-panel-forward = 前进
references-panel-forward-tooltip = 前往下一条 Zotero 条目
references-panel-entry-back = 返回 { $tab }
references-panel-entry-back-tooltip = 返回上一视图
references-panel-entry-back-author = 返回 { $author }
references-panel-favorite-title = 收藏的作者
references-panel-favorite-empty = 暂无收藏的作者。点击作者资料中的 ☆ 添加。
references-panel-favorite-add = 添加到收藏
references-panel-favorite-remove = 从收藏中移除
references-panel-favorite-added = 已添加到收藏
references-panel-favorite-removed = 已从收藏中移除
references-panel-favorite-view = 查看所有收藏的作者
references-panel-favorite-papers-title = 收藏的论文
references-panel-favorite-papers-empty = 暂无收藏的论文。右键点击条目添加。
references-panel-favorite-paper-add = 收藏论文
references-panel-favorite-paper-remove = 取消收藏论文
references-panel-favorite-paper-added = 论文已收藏
references-panel-favorite-paper-removed = 论文已取消收藏
references-panel-favorite-presentations-title = 收藏的学术报告
references-panel-favorite-presentations-empty = 暂无收藏的报告。右键点击条目添加。
references-panel-favorite-presentation-add = 收藏报告
references-panel-favorite-presentation-remove = 取消收藏报告
references-panel-favorite-presentation-added = 报告已收藏
references-panel-favorite-presentation-removed = 报告已取消收藏
references-panel-filter-placeholder = 筛选条目
references-panel-quick-filters = 筛选
references-panel-quick-filter-high-citations = 高引用（>50）
references-panel-quick-filter-high-citations-tooltip = 显示引用次数超过 50 的论文
references-panel-quick-filter-recent-5y = 近 5 年
references-panel-quick-filter-recent-5y-tooltip = 仅显示最近 5 个日历年发表的论文
references-panel-quick-filter-recent-1y = 近 1 年
references-panel-quick-filter-recent-1y-tooltip = 仅显示当前日历年发表的论文
references-panel-quick-filter-non-review = 非综述论文
references-panel-quick-filter-non-review-tooltip = 隐藏综述论文（INSPIRE document_type 包含 review，或发表于 RMP / Phys. Rep. / PPNP / Rep. Prog. Phys. / Annual Reviews 等综述期刊）
references-panel-quick-filter-published = 已发表
references-panel-quick-filter-published-tooltip = 显示 INSPIRE 标记为经过同行评议且可引用的记录
references-panel-quick-filter-preprint = 仅 arXiv
references-panel-quick-filter-preprint-tooltip = 显示仅有 arXiv 的论文（无期刊信息）
references-panel-quick-filter-related = 关联条目
references-panel-quick-filter-related-tooltip = 显示已关联到当前 Zotero 条目的引用
references-panel-quick-filter-local-items = 本地条目
references-panel-quick-filter-local-items-tooltip = 显示已存在于 Zotero 文库中的引用
references-panel-quick-filter-online-items = 在线条目
references-panel-quick-filter-online-items-tooltip = 显示尚未存入 Zotero 文库的引用
references-panel-sort-label = 排序方式
references-panel-sort-related = 相关度
references-panel-sort-default = INSPIRE 顺序
references-panel-sort-mostrecent = 最新发表
references-panel-sort-mostcited = 最多引用
references-panel-count =
  { $count ->
    [one] 1 条引用
   *[other] { $count } 条引用
  }
references-panel-count-cited =
  { $count ->
    [one] 1 条被引记录
   *[other] { $count } 条被引记录
  }
references-panel-count-related =
  { $count ->
    [one] 1 篇相关论文
   *[other] { $count } 篇相关论文
  }
references-panel-count-entry =
  { $count ->
    [one] 引用 "{ $label }" 的 1 条记录
   *[other] 引用 "{ $label }" 的 { $count } 条记录
  }
references-panel-count-author =
  { $count ->
    [one] { $label } 的 1 篇论文
   *[other] { $label } 的 { $count } 篇论文
  }
references-panel-filter-count =
  { $visible } / { $total } 条引用
references-panel-filter-count-cited =
  { $visible } / { $total } 条被引记录
references-panel-filter-count-related =
  { $visible } / { $total } 篇相关论文
references-panel-filter-count-entry =
  引用 "{ $label }" 的 { $visible } / { $total } 条记录
references-panel-filter-count-author =
  { $label } 的 { $visible } / { $total } 篇论文
references-panel-dot-local = 条目已存在于文库中
references-panel-dot-add = 添加此引用到文库
references-panel-dot-local-several = 文库中有 { $count } 个条目与这篇论文匹配，点击选中第一个：
references-panel-dot-local-several-arxiv = 文库中有 { $count } 个条目带有这篇论文的 arXiv 编号，点击选中第一个：
references-panel-dot-unknown = 无法读取文库，不知道这篇论文是否在库中。点击重试。
references-panel-related-badge-tooltip = 与当前论文共享 { $count } 条参考文献
references-panel-link-existing = 点击取消关联条目
references-panel-link-missing = 关联为相关条目
references-panel-toast-linked = 相关条目已关联
references-panel-toast-link-other-library = 不同文库中的条目不能相互关联
references-panel-toast-link-target-gone = 未关联：要关联的条目已被删除或移入回收站
references-panel-toast-added = 引用已添加到文库
references-panel-toast-missing = 未在 INSPIRE-HEP 中找到文献
references-panel-library-lookup-failed = 无法读取文库，请重试。
references-panel-library-lookup-failed-add = 无法检查这篇论文是否已在文库中，未加入。请重试。
references-panel-toast-no-pdf = 此条目没有 PDF 附件
references-panel-toast-selected = 条目已在文库中选中
references-panel-toast-bibtex-success = BibTeX 已复制到剪贴板
references-panel-unknown-author = 未知作者
references-panel-year-unknown = 无日期
references-panel-no-title = 标题不可用
references-panel-picker-title = 保存到
references-panel-picker-filter = 筛选文献集
references-panel-picker-cancel = 取消
references-panel-picker-confirm = 完成
references-panel-picker-empty = 无可编辑的文献集
references-panel-picker-hint = 选择一个文库，然后切换一个或多个文献集。
references-panel-toast-unlinked = 已取消关联条目
references-panel-picker-tags = 标签（逗号分隔）
references-panel-picker-tags-title = 输入标签，用逗号或分号分隔
references-panel-picker-note = 笔记
references-panel-picker-note-title = 输入要添加到条目的笔记
references-panel-citation-count = 被引 { $count } 次
references-panel-citation-count-unknown = 查看被引记录
references-panel-entry-select = 选择一条引用条目以查看被引记录
references-panel-entry-label-default = 所选引用
references-panel-loading-abstract = 正在加载摘要...
references-panel-no-abstract = 暂无摘要
# Hover Preview Card (FTR-HOVER-PREVIEW)
references-panel-preview-loading = 正在加载详情...
references-panel-preview-abstract-truncated = [已截断]
references-panel-author-papers-label = { $author } 的论文
references-panel-author-click-hint = 点击查看 { $author } 的论文
references-panel-author-profile-loading = 正在加载作者信息...
references-panel-author-profile-unavailable = 暂无作者信息
references-panel-author-stats-loading = 正在加载统计数据...
references-panel-author-stats = { $papers } 篇论文 · { $citations } 次引用 · h-index：{ $h }
references-panel-author-stats-no-self = { $papers } 篇论文 · { $citations } 次引用（不含自引） · h-index：{ $h }
references-panel-author-stats-partial = 基于已加载 { $count } 篇论文
references-panel-author-advisors = 导师
references-panel-author-emails = 邮箱
references-panel-author-orcid-tooltip = 打开 ORCID 页面
references-panel-author-inspire-tooltip = 在 INSPIRE 中查看
references-panel-author-homepage-tooltip = 打开个人主页
references-panel-author-profile-collapse = 收起
references-panel-author-profile-expand = 展开
references-panel-author-preview-view-papers = 查看全部论文
references-panel-author-copied = 已复制
references-panel-author-library-count = 库中 { $count } 篇
references-panel-author-search-arxiv = 在 arXiv 检索该作者
references-panel-author-search-inspire = 在 INSPIRE 检索该作者
references-panel-author-orcid-label = ORCID
references-panel-author-bai-label = BAI
references-panel-author-recid-label = INSPIRE ID
references-panel-copy-bibtex = 复制 BibTeX
references-panel-copy-texkey = 复制 TeX Key
references-panel-pdf-open = 打开 PDF
references-panel-pdf-find = 查找全文
references-panel-pdf-finding = 正在查找全文...
references-panel-arxiv-html = arXiv 的 HTML 版
references-panel-arxiv-html-saved = arXiv 的 HTML 版（快照已保存到文库）
references-panel-arxiv-html-show = 在 arXiv 浏览器中显示
references-panel-pdf-not-found = 未找到全文
references-panel-bibtex-copied = BibTeX 已复制到剪贴板
references-panel-bibtex-failed = 获取 BibTeX 失败
references-panel-texkey-copied = TeX Key 已复制到剪贴板
references-panel-texkey-failed = 获取 TeX Key 失败
references-panel-copy-link = 复制链接
references-panel-open-link = 在浏览器中打开
references-panel-link-copied = 链接已复制到剪贴板
references-panel-copy-failed = 复制到剪贴板失败

# 摘要复制右键菜单
references-panel-abstract-copy = 复制
references-panel-abstract-copy-selection = 复制所选内容
references-panel-abstract-copy-latex = 复制为 LaTeX
references-panel-abstract-copied = 摘要已复制到剪贴板
references-panel-abstract-latex-copied = LaTeX 源码已复制到剪贴板

# 预览卡片操作按钮 (FTR-HOVER-PREVIEW)
references-panel-status-local = 本地库中
references-panel-status-online = 在线
references-panel-status-local-several = 本地库中（{ $count }）
references-panel-status-unknown = 文库状态未知
references-panel-button-add = 添加到库
references-panel-button-link = 关联
references-panel-button-unlink = 取消关联
references-panel-button-select = 定位
references-panel-button-open-pdf = 打开 PDF

update-cancelled = 用户取消更新
update-cancelled-stats = 已处理 { $completed }/{ $total } 条，其中 { $updated } 条已更新
update-request-failed =
  { $count ->
    [one] 1 条未得到 INSPIRE 的可用应答（网络、服务器或记录问题），未作改动
   *[other] { $count } 条未得到 INSPIRE 的可用应答（网络、服务器或记录问题），未作改动
  }

references-panel-bibtex-fetching = 正在获取条目...
references-panel-bibtex-all-failed = 获取条目失败
references-panel-no-recid-entries = 无 INSPIRE 记录可导出

# 导出菜单本地化字符串
references-panel-export-copy-header = 📋 复制到剪贴板
references-panel-export-file-header = 💾 导出到文件
references-panel-export-copy-texkey = 复制 citation key
references-panel-export-texkey-copying = 正在复制 citation key...
references-panel-export-texkey-copied = 已复制 { $count } 个 citation key
references-panel-export-texkey-failed = 复制 citation key 失败
references-panel-export-copied = 已复制 { $count } 条 { $format } 条目
references-panel-export-saved = 已保存 { $count } 条 { $format } 条目
references-panel-export-clipboard-failed = 复制到剪贴板失败（内容过大？）
references-panel-export-too-large = 内容过大（{ $size }KB）- 请改用「导出到文件」
references-panel-export-cancelled = 导出已取消
references-panel-export-save-title = 导出引用

# 引用样式导出（使用 Zotero 内置的参考文献对话框）
references-panel-export-citation-header = 📝 引用样式
references-panel-export-citation-copied = 已复制 { $count } 条格式化引用
references-panel-export-citation-no-local = 无可格式化的本地 Zotero 条目（仅支持本地库中的条目）
references-panel-export-citation-select-style = 选择引用样式...
references-panel-export-citation-import-needed = 需要先将 { $count } 条引用导入到 Zotero 库中。请选择目标文件夹。
references-panel-export-citation-importing = 正在导入 { $done } / { $total } 以供引用导出...
references-panel-export-citation-import-failed = 部分引用导入失败。{ $total } 条中仅 { $success } 条可格式化。

# 图表本地化字符串
references-panel-chart-collapse = 折叠图表
references-panel-chart-expand = 展开图表
references-panel-chart-by-year = 按年份
references-panel-chart-by-citation = 按引用
references-panel-chart-no-data = 无数据显示
references-panel-chart-clear-filter = 清除筛选
references-panel-chart-disabled-title = 图表已禁用
references-panel-chart-disabled-message = 统计图表已禁用。请在「Zotero 首选项 → INSPIRE」中启用。
references-panel-chart-author-filter = ≤10 作者
references-panel-chart-author-filter-tooltip = 筛选：仅显示作者数不超过 10 人的论文（排除大型合作组）
references-panel-chart-selfcite-filter = 排除自引
references-panel-chart-selfcite-filter-tooltip = 在「按引用」模式下使用不含自引的引用次数。
references-panel-chart-published-only = 已发表
references-panel-chart-published-only-tooltip = 显示 INSPIRE 标记为经过同行评议且可引用的记录

# 速率限制本地化字符串
references-panel-rate-limit-tooltip = INSPIRE API 速率限制状态
references-panel-rate-limit-queued = { $count } 个请求排队中（速率限制生效）
references-panel-rate-limit-label = INSPIRE 排队 { $count }

# 搜索功能本地化字符串
references-panel-tab-search = 🔍
references-panel-search-placeholder = INSPIRE 搜索查询...
references-panel-search-button-tooltip = 执行 INSPIRE 搜索
references-panel-search-history-tooltip = 显示搜索历史
references-panel-search-clear-history = 清除搜索历史
references-panel-search-prompt = 输入搜索查询以搜索 INSPIRE
references-panel-search-empty = 未找到搜索结果
references-panel-search-label-default = 搜索结果
references-panel-status-loading-search = 正在搜索 INSPIRE...
references-panel-count-search =
  { $count ->
    [one] "{ $query }" 的 1 条结果
   *[other] "{ $query }" 的 { $count } 条结果
  }
references-panel-filter-count-search =
  "{ $query }" 的 { $visible } / { $total } 条结果

# 缓存来源指示器字符串
references-panel-cache-source-api = 来自 INSPIRE
references-panel-cache-source-memory = 来自内存缓存
references-panel-cache-source-local = 来自本地缓存（{ $age } 小时前）
references-panel-cache-source-local-expired = 来自过期缓存（{ $age } 小时前）- 离线模式

# 右键菜单复制操作
menuitem-copy-bibtex = 复制 BibTeX
menuitem-copy-citation-key = 复制引用键
menuitem-copy-inspire-recid = 复制 INSPIRE recid
menuitem-copy-inspire-link = 复制 INSPIRE 链接
menuitem-copy-inspire-link-md = 复制 INSPIRE 链接（Markdown）
menuitem-copy-zotero-link = 复制 Zotero 链接
copy-success-bibtex =
  { $count ->
    [one] 已复制 1 条 BibTeX
   *[other] 已复制 { $count } 条 BibTeX
  }
copy-success-inspire-link = INSPIRE 链接已复制到剪贴板
copy-success-inspire-link-md = Markdown 链接已复制到剪贴板
copy-success-citation-key =
  { $count ->
    [one] 已复制 1 个引用键
   *[other] 已复制 { $count } 个引用键
  }
copy-success-inspire-recid =
  { $count ->
    [one] 已复制 1 个 INSPIRE recid
   *[other] 已复制 { $count } 个 INSPIRE recid
  }
copy-success-zotero-link = Zotero 链接已复制到剪贴板
copy-error-no-selection = 请选择单个条目以复制
copy-error-no-recid = 未找到此条目的 INSPIRE 记录 ID
copy-error-no-citation-key = 此条目未设置引用键
copy-error-clipboard-failed = 复制到剪贴板失败
copy-error-bibtex-failed = 从 INSPIRE 获取 BibTeX 失败

# 批量导入功能本地化字符串 (FTR-BATCH-IMPORT)
references-panel-batch-selected =
  { $count ->
    [one] 已选择 1 条
   *[other] 已选择 { $count } 条
  }
references-panel-batch-select-all = 全选
references-panel-batch-clear = 清除
references-panel-batch-import = 导入
references-panel-batch-importing = 正在导入 { $done } / { $total }...
references-panel-batch-attaching-pdfs = 正在附加 PDF { $done } / { $total }...
references-panel-batch-import-success =
  { $count ->
    [one] 已导入 1 条引用
   *[other] 已导入 { $count } 条引用
  }
references-panel-batch-import-partial = 已导入 { $success } / { $total } 条引用（{ $failed } 条失败）
references-panel-batch-import-cancelled = 导入已取消（已完成 { $done } / { $total }）
references-panel-batch-no-selection = 请选择至少一条引用以导入
references-panel-batch-duplicate-title = 重复检测
references-panel-batch-duplicate-message =
  { $count ->
    [one] 1 条引用已存在于文库中：
   *[other] { $count } 条引用已存在于文库中：
  }
references-panel-batch-duplicate-match-recid = （按 INSPIRE ID 匹配）
references-panel-batch-duplicate-match-arxiv = （按 arXiv ID 匹配）
references-panel-batch-duplicate-match-doi = （按 DOI 匹配）
references-panel-batch-duplicate-items = （{ $count } 个条目）
references-panel-batch-duplicate-libraries = 位于：{ $libraries }
references-panel-batch-duplicate-skip-all = 跳过所有重复
references-panel-batch-duplicate-import-all = 仍然全部导入
references-panel-batch-duplicate-confirm = 确认选择
references-panel-batch-duplicate-cancel = 取消
references-panel-batch-duplicate-check-failed = 无法检查这些论文是否已在文库中，未导入任何条目。请重试。

# PDF 引用查找 (FTR-PDF-ANNOTATE)
pdf-annotate-lookup-button = 在引用中查找
pdf-annotate-not-found = 引用 [{ $label }] 不在此论文的 INSPIRE 引用列表中。如果它存在于 PDF 中但不在这里，请考虑向 INSPIRE 提交更正。
pdf-annotate-no-text-layer = 此 PDF 没有文本层，无法检测引用。

# 多标签匹配 (FTR-PDF-ANNOTATE-MULTI-LABEL)
pdf-annotate-multi-match =
  { $count ->
    [one] 找到 [{ $label }] 的 1 条记录
   *[other] 找到 [{ $label }] 的 { $count } 条记录
  }
pdf-annotate-multi-match-truncated = 找到 [{ $label }] 的 { $count } 条记录（显示前 { $shown } 条）
pdf-annotate-fallback-warning = INSPIRE 引用可能与 PDF 不同（标签匹配率：{ $rate }%）。使用位置匹配；请考虑向 INSPIRE 提交更正。
pdf-annotate-parse-success = 已解析 PDF 引用：{ $total } 条（{ $multi } 条多论文引用）

# 智能更新功能 (FTR-SMART-UPDATE)
smart-update-untitled = （无标题）
smart-update-value-empty = （空）
smart-update-field-title = 标题
smart-update-field-date = 日期
smart-update-field-journal = 期刊
smart-update-field-volume = 卷
smart-update-field-pages = 页码
smart-update-field-issue = 期号
smart-update-field-abstract = 摘要
smart-update-field-doi = DOI
smart-update-field-arxiv = arXiv
smart-update-field-citations = 引用次数
smart-update-field-citations-wo-self = 引用次数（不含自引）
smart-update-field-citekey = 引用键
smart-update-field-collaboration = 合作组
smart-update-field-authors = 作者
smart-update-authors-lost = INSPIRE 的作者名单缺少本条目中的部分作者；勾选则仍然替换。

# 智能更新预览对话框
smart-update-preview-title = 智能更新预览
smart-update-preview-header = { $title } 的变更
smart-update-preview-info = 选择要更新的字段。取消勾选可跳过该字段。
smart-update-preview-current = 当前值
smart-update-preview-new = 新值
smart-update-preview-apply = 应用
smart-update-preview-cancel = 取消
smart-update-preview-no-changes = 未检测到此条目的变更。

# 自动检查更新通知 (FTR-SMART-UPDATE-AUTO-CHECK)
smart-update-auto-check-available = INSPIRE 有可用更新
smart-update-auto-check-view = 查看变更
smart-update-auto-check-dismiss = 忽略
smart-update-auto-check-changes =
  { $count ->
    [one] 1 个字段有新数据
   *[other] { $count } 个字段有新数据
  }

# 多义引用选择器 (FTR-AMBIGUOUS-AUTHOR-YEAR)
pdf-annotate-ambiguous-title = "{ $citation }" 有多个匹配
pdf-annotate-ambiguous-message = 此引用匹配多篇论文。请选择正确的一篇：
pdf-annotate-ambiguous-cancel = 取消
pdf-annotate-ambiguous-preview-hint = 仅作者-年份匹配；点击选择

# 预印本监控功能 (FTR-PREPRINT-WATCH)
preprint-check-menu = 检查预印本状态
preprint-check-collection-menu = 检查该分类中的预印本
preprint-check-all-menu = 检查全部预印本
preprint-check-progress = 正在检查预印本... ({ $current }/{ $total })
preprint-check-scanning = 正在扫描库中的预印本...
preprint-check-cancelled = 检查已取消
preprint-found-published =
  { $count ->
    [one] 发现 1 篇预印本已正式发表！
   *[other] 发现 { $count } 篇预印本已正式发表！
  }
preprint-check-summary = 已检查 { $total } 篇预印本：已发表 { $published }，未发表 { $unpublished }，INSPIRE 未覆盖（无法判断是否已发表）{ $notInInspire }，查询出错 { $errors }
preprint-no-preprints = 未找到未发表的预印本。
preprint-update-success =
  { $count ->
    [one] 成功更新 1 个条目。
   *[other] 成功更新 { $count } 个条目。
  }
preprint-update-selected = 更新所选
preprint-select-all = 全选
preprint-cancel = 取消
preprint-doi-updated = DOI 已更新: { $oldDoi } → { $newDoi }
preprint-results-published = 已发表
preprint-results-unpublished = 未发表
preprint-results-not-in-inspire = INSPIRE 未覆盖（无法判断是否已发表）
preprint-results-errors = 查询出错
preprint-found-records = { $count } 篇预印本在 INSPIRE 已有记录，条目尚无 INSPIRE 编号
preprint-section-published = 已发表：更新书目信息
preprint-section-records = INSPIRE 已收录、尚未发表：只写入 INSPIRE 编号（编号、空着的引用键、被引数；不改书目信息）
preprint-record-line = INSPIRE { $recid }：{ $title }（{ $author }）
preprint-mismatch = 可能是另一篇论文：{ $reasons }
preprint-mismatch-title = 标题不同
preprint-mismatch-firstAuthor = 第一作者不同
preprint-mismatch-recordIncomplete = INSPIRE 记录缺标题或第一作者
preprint-records-written = 已为 { $count } 篇写入 INSPIRE 编号。
preprint-records-shown = { $count } 篇未写入：正在条目栏或阅读器中显示（选中其他条目后重新检查）
preprint-records-changed = { $count } 篇未写入：检查后已改动或删除，或有未保存的改动
preprint-records-archive-conflict = { $count } 篇未写入编号：“存档”或“存档位置”已有其他值

# Collaboration Tags feature (FTR-COLLAB-TAGS)
collab-tag-menu-add = 添加合作组标签
collab-tag-menu-reapply = 重新应用合作组标签
collab-tag-progress = 正在添加合作组标签...
collab-tag-result =
  { $added ->
    [0] { $updated ->
      [0] 无更改
      [one] 更新了 1 个标签
     *[other] 更新了 { $updated } 个标签
    }
    [one] 添加了 1 个标签{ $updated ->
      [0] {""}
     *[other] ，更新了 { $updated } 个
    }
   *[other] 添加了 { $added } 个标签{ $updated ->
      [0] {""}
     *[other] ，更新了 { $updated } 个
    }
  }{ $skipped ->
    [0] {""}
   *[other] ，跳过 { $skipped } 个
  }
collab-tag-no-selection = 请至少选择一个条目以添加合作组标签
collab-tag-disabled = 请在 首选项 → INSPIRE 中启用合作组标签功能

# 基金信息提取 - 主窗口菜单
menuitem-copy-funding = 复制基金信息

# 收藏论文 - 主窗口菜单 (FTR-FAVORITE-PAPERS)
menuitem-favorite-paper = 切换收藏论文
references-panel-favorite-paper-select-one = 请选择一个条目以切换收藏状态
references-panel-favorite-paper-no-recid = 无法收藏：未找到 INSPIRE ID

# 基金信息提取 - 进度消息
funding-extraction-progress = 正在从 PDF 提取基金信息...
funding-extraction-complete = 找到 { $count } 个基金号，来自 { $funders } 个资助机构
funding-extraction-none = 未找到基金信息
funding-no-selection = 未选择条目
funding-no-entries = 没有可导出的条目
funding-no-pdf = 未找到 PDF 附件
funding-no-linked-items = 没有条目链接到 Zotero 库
funding-some-unlinked = { $count } 个条目未链接（已跳过）

# 基金信息提取 - 引用面板导出菜单
references-panel-export-funding-header = — 基金信息 —
references-panel-export-funding-copy = 复制基金表格
references-panel-export-funding-csv = 导出基金信息 (CSV)
references-panel-export-funding-saved = 已保存基金表格（{ $count } 条）
references-panel-export-funding-copied = 已复制基金表格（{ $count } 条）

# Academic genealogy
academic-tree-title = 学术谱系
academic-tree-back = ← 后退
academic-tree-forward = 前进 →
academic-tree-maximize = 最大化／还原窗口
academic-tree-search-placeholder = 作者姓名或 INSPIRE BAI
academic-tree-search = 搜索作者
academic-tree-searching = 正在搜索作者…
academic-tree-choose = 请选择作者以查看学术谱系。
academic-tree-no-authors = 未找到作者，请换用其他姓名或 BAI。
academic-tree-search-error = 作者搜索失败，请重试。
academic-tree-select = 选择作者
academic-tree-up = 上溯代数
academic-tree-down = 下溯代数
academic-tree-depth-limit = 已达到 { $count } 代上限；可点击此人的姓名，以其为中心继续追溯。
academic-tree-degree = 培养类型
academic-tree-all = 全部关系
academic-tree-phd = 博士
academic-tree-master = 硕士
academic-tree-bachelor = 本科
academic-tree-other = Other（其他）
academic-tree-diploma = Diploma
academic-tree-habilitation = Habilitation
academic-tree-laurea = Laurea
academic-tree-specified = 已注明学位／资格
academic-tree-unknown = 未注明
academic-tree-refresh = 刷新 INSPIRE
academic-tree-refresh-hint = 从 INSPIRE 重新获取当前谱系（包括已展开分支）的数据，并更新缓存。
academic-tree-retry = 重试
academic-tree-continue = 继续加载
academic-tree-refreshing = 正在从 INSPIRE 刷新，原谱系图保持显示…
academic-tree-refresh-error = { $count } 个请求失败，原谱系图已保留；可重试完成刷新。
academic-tree-profile-error = { $count } 位作者的资料加载失败，可重试补全。
academic-tree-stop = 停止
academic-tree-more = 加载更多
academic-tree-fit = 适应全图
academic-tree-fit-page = 页面内排布
academic-tree-fit-page-hint = 按窗口宽度将过长的一代分成多排，不缩小姓名。从左到右，再读同一代的下一排。滚轮或拖动可纵向浏览，Ctrl/⌘＋滚轮缩放；关闭可恢复树形排布。
academic-tree-generation = 第 { $generation } 代
academic-tree-generation-row = 第 { $row } / { $rows } 排
academic-tree-center = 定位中心作者
academic-tree-zoom-in = 放大
academic-tree-zoom-out = 缩小
academic-tree-loading = 正在逐层加载…
academic-tree-load-error = 无法加载作者，请重试或选择其他作者。
academic-tree-partial-error = { $count } 个分支加载失败，可重试。
academic-tree-limit = 展开已暂停（节点预算：{ $count }），可加载更多或选取分支查看。
academic-tree-count = { $count } 人 · { $links } 条关系
academic-tree-aft-graduate = 研究生指导（AFT）
academic-tree-aft-link = 查看 Academic Family Tree
academic-tree-aft-person = Academic Family Tree · 研究生指导，未区分具体学位
academic-tree-aft-legend = 虚线箭头表示 Academic Family Tree（2026 年 4 月）收录的研究生指导关系，未区分具体学位。
academic-tree-aft-error = 无法读取本地 Academic Family Tree 快照，仅显示 INSPIRE 记录。
academic-tree-unlinked = INSPIRE 未关联此姓名的作者记录，无法自动继续展开。
academic-tree-no-advisors = INSPIRE 中未找到符合当前筛选的导师记录。
academic-tree-no-students = INSPIRE 中未找到符合当前筛选的学生记录。
academic-tree-node-error = 此分支加载失败，可点击展开或重试。
academic-tree-expand-up = 展开一代导师
academic-tree-expand-down = 展开一代学生
academic-tree-reroot = 设为中心作者
academic-tree-inspire = INSPIRE 作者页面
academic-tree-papers = 查看论文
academic-tree-stopped = 加载已停止，已加载的师承关系仍保留。
academic-tree-canvas-help = 点击姓名追溯其学术谱系，同时在侧边栏显示作者页面；悬浮姓名显示作者预览卡。点击卡片空白处选择分支操作。拖动平移，滚轮缩放。页面内排布模式下，滚轮纵向浏览，Ctrl/⌘＋滚轮缩放；方向键、+/− 和 0 也可操作。
academic-tree-source-note = 来源：INSPIRE 公开作者记录。箭头由导师指向学生；虚线人物卡片尚未关联作者 ID。缺少记录不代表不存在师承关系。 蓝色连线突出所选师承路径；未启用路径时突出选中或悬浮作者的师承关系。

academic-tree-view-menu = 查找 / 路径
academic-tree-expand-menu = 分支
academic-tree-co-advisors = 显示共同导师
academic-tree-co-advisors-hint = 隐藏中心人物谱系和已展开祖先分支以外的共同导师；保留中心人物自己的导师。
academic-tree-find-placeholder = 在已加载谱系中查找姓名、ID、单位
academic-tree-find-empty = 已加载的谱系中没有匹配人物。
academic-tree-locate = 定位（不更换谱系中心）
academic-tree-path-from = 路径起点人物…
academic-tree-path-to = 路径终点人物…
academic-tree-show-path = 显示师承路径
academic-tree-clear-path = 清除路径
academic-tree-path-empty = 请选择已加载谱系中相互连通的两个人物。未找到路径。
academic-tree-expand-ancestors = 展开所有已显示祖先的学生
academic-tree-collapse-ancestors = 收起新增的祖先学生分支
academic-tree-collapse-ancestors-hint = 隐藏本次展开新增的学生分支，保留原有谱系和中心人物的祖先链。再次展开可恢复已加载分支。
academic-tree-expand-ancestors-hint = 对所有已显示代数的祖先，分别加载其直接学生。每人只向下一代，本次新出现的人物不继续递归展开。
academic-tree-collapse = 收起所选人物的学生分支
academic-tree-restore-branch = 恢复所选人物的学生分支
academic-tree-restore-branches = 恢复所有已收起分支
academic-tree-export = 导出
academic-tree-export-scope = 导出范围
academic-tree-export-view = 当前视图
academic-tree-export-full = 全部已加载谱系
academic-tree-export-hint = SVG/PNG 导出所选范围的完整排布，当前视图包含窗口外仍处于显示状态的人物；JSON/CSV 导出所选范围内的人物与关系。完整谱系包含隐藏分支，不额外获取数据。大型谱系建议使用 SVG 保留细节。
academic-tree-export-success = 学术谱系已导出。
academic-tree-export-error = 导出失败，请重试。
academic-tree-visible-count = 显示 { $count } 人

academic-tree-selection = 当前选择：{ $name }
academic-tree-revealed = 已恢复显示相关的隐藏分支。
academic-tree-find-more = 另有 { $count } 个匹配，请缩小搜索范围。

academic-tree-legend = INSPIRE · 导师 → 学生 · 灰底：补充共同导师 · 虚线：无作者链接 · 中心链对齐；每位导师的学生按姓氏或教育年份排序 · 悬浮连线追踪关系 · 缺少记录不代表不存在师承关系。

academic-tree-sort = 组内排序
academic-tree-sort-name = 姓氏 A–Z
academic-tree-sort-year = 教育年份 ↑
academic-tree-sort-hint = 同一导师在同一代的所有学生统一排序，包括有共同导师的学生。年份按该条师生关系的学位类型读取；未知年份排末尾，同年按姓氏排序。不同师生组的顺序矛盾时，优先满足离中心最近的导师。
academic-tree-education-year = 教育经历结束于 { $year } 年（INSPIRE）

## arXiv browser window

arxiv-browser-window =
    .title = arXiv 浏览器
arxiv-browser-empty = 新建或选择一个订阅以浏览 arXiv 列表。
arxiv-browser-subscription = 订阅
arxiv-browser-chip-hint = 单击：只看此分类。Ctrl/Cmd+单击：增减一个。Shift+单击：一段。再单击唯一选中的：全部。
arxiv-browser-subscription-new = 新建…
arxiv-browser-subscription-edit = 编辑…
arxiv-browser-subscription-delete = 删除
arxiv-browser-subscription-delete-confirm = 删除订阅“{ $name }”？
arxiv-browser-subscription-default-name = 订阅 { $number }
arxiv-browser-editor-title-new = 新建订阅
arxiv-browser-editor-title-edit = 编辑订阅
arxiv-browser-editor-name = 名称
arxiv-browser-editor-search = 搜索分类（名称或代号）
arxiv-browser-editor-selected = 已选（各分类的列表按此顺序排列）
arxiv-browser-editor-none-selected = 尚未选择分类。
arxiv-browser-editor-whole-archive = 整个 { $archive }（{ $count } 个分类，一个列表页）
arxiv-browser-editor-alias = 与 { $canonical } 为同一列表
arxiv-browser-editor-move-up = 上移
arxiv-browser-editor-move-down = 下移
arxiv-browser-editor-remove = 移除
arxiv-browser-editor-sections = 显示：
arxiv-browser-section-new = 新投稿
arxiv-browser-section-cross = 交叉列表
arxiv-browser-section-replace = 替换稿
arxiv-browser-editor-estimate =
    首次加载需向 arXiv 发出：new { $new ->
        [1] 1 次请求
       *[other] { $new } 次请求（至少 { $newTime }）
    }；recent { $recent } 次请求（至少 { $recentTime }）；catch-up 每个公告日 { $catchup } 次请求。arXiv 要求两次请求间隔 15 秒；已加载过的日子取自缓存。
arxiv-browser-editor-many = 分类较多：首次加载 recent 至少需要 { $time }。若所选分类集中在一个大类中，可改为订阅整个大类（每日只需一次请求，其列表包括该大类的全部分类）；或拆成几个订阅。
arxiv-browser-editor-save = 保存
arxiv-browser-editor-cancel = 取消
arxiv-browser-duration-seconds = { $count } 秒
arxiv-browser-duration-minutes = { $count } 分钟
arxiv-browser-duration-minutes-seconds = { $minutes } 分 { $seconds } 秒
arxiv-browser-days = 选择要列出的日子
arxiv-browser-days-newest = 最新一日
arxiv-browser-days-recent = 最近 5 个公告日
arxiv-browser-days-week = 本周
arxiv-browser-days-unread = 未读的日子
arxiv-browser-days-unread-none = 没有未读的日子
arxiv-browser-days-unread-legend = 蓝点：未读。
arxiv-browser-days-day-unread = { $date }，未读
arxiv-browser-days-mark-read = 标为已读
arxiv-browser-days-mark-unread = 标为未读
arxiv-browser-days-mark-all-read = 全部标为已读
arxiv-browser-reading-file-unreadable = 无法读取记录已读日子的文件（{ $path }）。现在所作的标记只保留到 Zotero 关闭。
arxiv-browser-reading-file-kept = 记录已读日子的文件无法读取，已保留为 { $path }，已读标记从头记起。
arxiv-browser-days-range = { $first } – { $last }（{ $count } 日）
arxiv-browser-days-previous-month = 上个月
arxiv-browser-days-next-month = 下个月
arxiv-browser-days-hint = 单击选一日；Ctrl/⌘+单击增删一日；Shift+单击选一段。
arxiv-browser-days-none = 未选日子。
arxiv-browser-days-picked = 已选 { $days } 日；未缓存时需 { $requests } 次请求，至少 { $time }。
arxiv-browser-days-estimate = 未缓存时需 { $requests } 次请求，至少 { $time }
arxiv-browser-days-load = 加载
arxiv-browser-reload = 重新加载
arxiv-browser-reload-tooltip = 重新加载所选日子：其中若有最新一日则重新获取，其余日子取自缓存
arxiv-browser-cancel = 取消
arxiv-browser-continue = 继续
arxiv-browser-status-waiting = 遵守 arXiv 访问间隔，{ $seconds } 秒后继续。
arxiv-browser-status-paused = arXiv 暂时不可用，将于 { $time } 重试。
arxiv-browser-status-sending = 正在从 arXiv 获取……
arxiv-browser-status-queued = （另有 { $count } 个请求排队）
arxiv-browser-status-loading = 正在加载……
arxiv-browser-status-loaded = { $days } 日，{ $papers } 篇。
arxiv-browser-status-stopped = 加载已停止：{ $reason }。
arxiv-browser-status-cancelled = 加载已取消。
arxiv-browser-status-previous-issue = 最新公告列表仍是上一期，请稍后重新加载。
arxiv-browser-early-papers = arXiv 已公开，公告列表待同步
arxiv-browser-status-checking-early = 正在查找已公开的论文……
arxiv-browser-source = 文献来源
arxiv-browser-inspire-search = 搜索
arxiv-browser-inspire-search-running = 正在搜索 INSPIRE……
arxiv-browser-inspire-search-failed = 无法加载 INSPIRE 搜索结果，请重试。
arxiv-browser-inspire-search-page = 第 { $page } / { $pages } 页，共 { $total } 条结果
arxiv-browser-inspire-search-progress = 已加载 { $scanned } / { $total } 条 INSPIRE 记录
arxiv-browser-inspire-search-stopped = 搜索已停止，显示已加载的 { $count } 条结果。
arxiv-browser-inspire-search-partial = 部分 INSPIRE 结果加载失败，已显示收到的记录。
arxiv-browser-inspire-stats-all = 全部搜索结果
arxiv-browser-inspire-stats-filtered = 筛选后的结果
arxiv-browser-inspire-stats-loaded = 已加载结果
arxiv-browser-inspire-stats-loading = { $papers } 条结果 · 正在加载引用统计……
arxiv-browser-inspire-stats-error = { $papers } 条结果 · 无法加载引用统计
arxiv-browser-inspire-stats-citeable = 引用统计涵盖 { $papers } 条可引用记录
arxiv-browser-inspire-chart-error = 无法加载年份分布。
arxiv-browser-inspire-stats = { $papers } 篇论文 · { $citations } 次被引 · h 指数 { $hIndex } · 篇均 { $average }
arxiv-browser-inspire-stats-no-self = { $papers } 篇论文 · { $citations } 次被引（有数据时排除自引）· h 指数 { $hIndex } · 篇均 { $average }
arxiv-browser-inspire-open = 在 INSPIRE 中打开
arxiv-browser-inspire-open-arxiv = 在 arXiv 中打开
arxiv-browser-easy-search = Easy Search…
arxiv-browser-easy-author = 作者
arxiv-browser-easy-title = 标题关键词
arxiv-browser-easy-collaboration = 合作组
arxiv-browser-easy-year = 年份
arxiv-browser-easy-arxiv-id = arXiv 编号
arxiv-browser-easy-fill = 填入搜索框
arxiv-browser-easy-empty = 请至少填写一项条件。
arxiv-browser-easy-invalid-year = 请输入四位数的年份。
arxiv-browser-easy-invalid-arxiv-id = 请输入有效的 arXiv 编号或链接。
arxiv-browser-easy-affiliation = 作者机构
arxiv-browser-easy-affiliation-hint = 可输入机构名称或简称。可再加城市或上级机构缩小范围。
arxiv-browser-easy-affiliation-refine = 匹配的机构过多，请加上城市或上级机构。
arxiv-browser-easy-citation = 被引论文
arxiv-browser-easy-report = 报告编号
arxiv-browser-easy-keywords = 关键词
arxiv-browser-easy-country = 机构所在国家
arxiv-browser-easy-country-active = 国家 { $country } ×
arxiv-browser-easy-country-clear = 移除机构所在国家筛选
arxiv-browser-easy-filtered-page = 第 { $page } 页 · 还有匹配结果
arxiv-browser-easy-filtered-limit = 已筛选 INSPIRE 的前 { $limit } 条结果。
arxiv-browser-inspire-sorted-limit = 排除自引后的排序涵盖 INSPIRE 的前 { $limit } 条结果。
arxiv-browser-easy-eprint-type = 预印本类别
arxiv-browser-easy-any-type = 不限类别
arxiv-browser-easy-topcite = 最低被引次数
arxiv-browser-easy-rpp = RPP 收录
arxiv-browser-easy-rpp-coverage = 按 { $edition } 年版《粒子物理评述》测量列表中的 INSPIRE 编号匹配。
arxiv-browser-easy-rpp-active = RPP { $edition } ×
arxiv-browser-easy-rpp-clear = 移除 RPP 收录筛选
arxiv-browser-easy-journal = 期刊
arxiv-browser-easy-any-journal = 不限期刊
arxiv-browser-easy-other-journal = 其他期刊…
arxiv-browser-easy-custom-journal = INSPIRE 期刊缩写
arxiv-browser-easy-custom-journal-required = 请输入 INSPIRE 使用的期刊缩写。
arxiv-browser-easy-volume-page = 卷号，起始页或文章号
arxiv-browser-easy-published = 已发表
arxiv-browser-easy-date = 日期条件
arxiv-browser-easy-during = 当年
arxiv-browser-easy-before = 早于
arxiv-browser-easy-after = 晚于
arxiv-browser-easy-any = 不限
arxiv-browser-easy-yes = 是
arxiv-browser-easy-clear = 清空
arxiv-browser-easy-resolving = 正在 INSPIRE 中查找搜索条件……
arxiv-browser-easy-resolve-failed = 无法在 INSPIRE 中查找搜索条件，请重试。
arxiv-browser-easy-country-unresolved = INSPIRE 中未找到对应国家的机构，请输入英文国名或两字母国家代码。
arxiv-browser-easy-citation-unresolved = 请输入一篇论文的 arXiv 编号、DOI、INSPIRE 记录号，或期刊、卷号和页码。
arxiv-browser-easy-invalid-volume-page = 请选择或输入期刊并填写卷号，可在逗号后填写起始页或文章号。
arxiv-browser-easy-invalid-title = 请输入至少一个可匹配的标题关键词。
arxiv-browser-paper-notes-button = 添加笔记或标签…
arxiv-browser-paper-notes = 添加笔记或标签
arxiv-browser-paper-notes-copy = 文库条目
arxiv-browser-paper-notes-note = 新建子笔记
arxiv-browser-paper-notes-tags = 要添加的标签（用逗号分隔）
arxiv-browser-paper-notes-save = 保存
arxiv-browser-paper-notes-saved = 已保存到文库条目。
arxiv-browser-paper-notes-unavailable = 找不到可编辑的文库条目，或该条目有尚未保存的改动。
arxiv-browser-paper-notes-failed = 无法保存笔记或标签，请重试。
arxiv-browser-status-no-announcement = { $dates } 没有公告。
arxiv-browser-nothing-loaded = 尚未加载。
arxiv-browser-reason-cancelled = 已取消
arxiv-browser-reason-timeout = arXiv 未及时回应
arxiv-browser-reason-offline = Zotero 处于离线状态
arxiv-browser-reason-network = 无法连接 arXiv
arxiv-browser-reason-unavailable = arXiv 暂时不可用
arxiv-browser-reason-forbidden = arXiv 拒绝了请求
arxiv-browser-reason-stopped = 因先前的请求被拒，未再请求
arxiv-browser-reason-http = arXiv 的回应异常
arxiv-browser-reason-out-of-range = 早于 arXiv 保留的 90 天 catch-up 列表
arxiv-browser-reason-parse = 页面无法读取
arxiv-browser-reason-check = 该日各页核对不符
arxiv-browser-reason-mixed-dates = 各页显示的日期不一
arxiv-browser-day-count = { $count } 篇
arxiv-browser-day-filtered = { $count } 篇中的 { $shown } 篇
arxiv-browser-continued = （续）
arxiv-browser-day-empty = 该日所订阅的分类中没有论文。
arxiv-browser-day-none-shown = 所显示的栏目中没有论文。
arxiv-browser-day-none-chosen = 所选分类当天没有论文。
arxiv-browser-day-no-match = 没有论文符合过滤条件。
arxiv-browser-day-failed = 该日未能获取。
arxiv-browser-day-incomplete = 该日未完整获取。
arxiv-browser-day-loading = 仍在获取：{ $specs }……
arxiv-browser-day-spec-failed = { $spec }：{ $reason }
arxiv-browser-day-spec-stale = { $spec }：arXiv 仍显示 { $date }
arxiv-browser-day-spec-cached = { $spec }：缓存副本（获取失败：{ $reason }）
arxiv-browser-retry = 重试
arxiv-browser-sort = 排序
arxiv-browser-sort-announcement = 公告顺序
arxiv-browser-sort-id-asc = arXiv 号 ↑
arxiv-browser-sort-id-desc = arXiv 号 ↓
arxiv-browser-sort-primary = 主分类
arxiv-browser-filter = 过滤：词语或"短语"
arxiv-browser-search = 搜索 arXiv
arxiv-browser-search-tooltip = 搜索整个 arXiv，按提交时间由新到旧排列（按 Enter）。多个词须全部匹配，在所有字段中查找；也可用 arXiv 的语法：au:witten、ti:tetraquark、abs:"chiral perturbation"、cat:hep-ph、AND、OR、ANDNOT、( )、submittedDate:[202601010000 TO 202612312359]
arxiv-browser-search-clear = 清除搜索，回到所列日子
arxiv-browser-search-running = 正在搜索 arXiv…
arxiv-browser-search-none = arXiv 没有找到论文。
arxiv-browser-search-found = arXiv 找到 { $total } 篇，已获取 { $fetched } 篇。
arxiv-browser-search-limit = arXiv 只给出前 { $limit } 篇。
arxiv-browser-search-refused = arXiv 不接受此搜索：{ $message }
arxiv-browser-quick-filter-local-tooltip = 显示已存在于 Zotero 文库中的论文
arxiv-browser-quick-filter-online-tooltip = 显示尚未存入 Zotero 文库的论文
arxiv-browser-quick-filter-journal = 有期刊信息
arxiv-browser-quick-filter-journal-tooltip = 显示 arXiv 公告中附有期刊信息的论文
arxiv-browser-page-size = 每页
arxiv-browser-abstracts = 摘要
arxiv-browser-abstract-show = 摘要 ▸
arxiv-browser-abstract-hide = 摘要 ▾
arxiv-browser-page-previous = ‹ 上一页
arxiv-browser-page-next = 下一页 ›
arxiv-browser-papers = { $count } 篇
arxiv-browser-section-tag-cross = 交叉列表
arxiv-browser-section-tag-replace = 替换稿
arxiv-browser-open-pdf = 在网页浏览器中打开 arXiv 上的 PDF
arxiv-browser-divider = 拖动（或按 ← 与 →）以调整列表与详情栏的宽度
arxiv-browser-detail-empty = 选择一篇论文以在此查看。
arxiv-browser-detail-fetching = 正在从 arXiv 获取 { $id }…
arxiv-browser-copied-id = 已复制 { $id }
arxiv-browser-bibtex-waiting = 正在从 arXiv 获取 BibTeX（遵守其访问间隔）……
arxiv-browser-bibtex-copied-inspire = 已复制 { $id } 的 INSPIRE BibTeX
arxiv-browser-bibtex-copied-arxiv = 已复制 { $id } 的 arXiv BibTeX（INSPIRE 未收录）
arxiv-browser-bibtex-copied-arxiv-unreachable = 已复制 { $id } 的 arXiv BibTeX（无法连接 INSPIRE）
arxiv-browser-bibtex-failed = 无法获取 { $id } 的 BibTeX：{ $reason }
arxiv-browser-version-failed = 无法获取 { $id } 的第 { $version } 版：{ $reason }
arxiv-browser-paper-failed = 无法从 arXiv 获取 { $id }：{ $reason }
arxiv-browser-inspire-link-not-found = INSPIRE 未收录 { $id }，未复制链接
arxiv-browser-inspire-link-unreachable = 无法连接 INSPIRE，未复制 { $id } 的链接
arxiv-browser-detail-section-new = { $category }：新投稿
arxiv-browser-detail-section-cross = { $category }：交叉列表
arxiv-browser-detail-section-replace = { $category }：替换稿
arxiv-browser-detail-authors-limit = arXiv 列表页最多列出 100 位作者，完整名单见 arXiv 页面。
arxiv-browser-detail-version = 第 { $version } 版
arxiv-browser-detail-version-choose = 查看论文的其他版本（旧版本从 arXiv 获取）
arxiv-browser-detail-version-loading = 正在从 arXiv 获取……
arxiv-browser-detail-announced = 公告于 { $date }
arxiv-browser-detail-submitted = 提交于 { $date }
arxiv-browser-detail-comments = 备注：
arxiv-browser-detail-journal-ref = 期刊信息：
arxiv-browser-detail-in-library = ✓ 已在文库中
arxiv-browser-show-in-library = 在文库中显示
arxiv-browser-copy-id = 复制 arXiv 编号
arxiv-browser-copy-bibtex = 复制 BibTeX
arxiv-browser-menu-select-all = 全选
arxiv-browser-menu-open-link = 在网页浏览器中打开链接
arxiv-browser-menu-copy-link = 复制链接地址
arxiv-browser-menu-copy-title = 复制标题
arxiv-browser-menu-copy-abs-link = 复制 arXiv 页面链接
arxiv-browser-copied-text = 已复制
arxiv-browser-open-pdf-button = PDF
arxiv-browser-open-html = 在本窗口右侧显示 arXiv 的 HTML 版
arxiv-browser-open-html-button = HTML
arxiv-browser-open-html-snapshot = 在 Zotero 中打开已保存的 HTML 快照
arxiv-browser-html-menu = HTML 版的更多操作
arxiv-browser-html-menu-here = 在本窗口右侧显示
arxiv-browser-html-menu-browser = 在浏览器中打开
arxiv-browser-html-menu-save = 将 HTML 快照保存到文库
arxiv-browser-html-menu-open = 在 Zotero 中打开快照
arxiv-browser-html-pane-back = ‹ 详情
arxiv-browser-html-pane-back-tip = 返回论文详情
arxiv-browser-back = 后退（{ $key }）
arxiv-browser-forward = 前进（{ $key }）
arxiv-browser-html-pane-loading = 正在加载…
arxiv-browser-html-saving = 正在保存 { $id } 的 HTML 版…
arxiv-browser-html-saved = 已保存 { $id } 的 HTML 版（v{ $version }）
arxiv-browser-html-there = { $id } 的 HTML 版（v{ $version }）已保存过
arxiv-browser-html-failed = { $id } 的 HTML 版未保存：{ $reason }
arxiv-browser-html-no-html = arXiv 没有它的 HTML 版
arxiv-browser-html-capture = Zotero 未能保存该网页
arxiv-browser-html-no-version = arXiv API 未给出其版本，请稍后再试
arxiv-browser-dot-add = 点击加入文库
arxiv-browser-dot-local = 已在文库中；点击在主窗口中选中它
arxiv-browser-row-related = 已与 { $count } 个条目相关（点击再关联其他条目；取消关联请在条目的“相关”栏中操作）：
arxiv-browser-row-link = 点击选择要与这篇论文关联的条目（不在文库中的先加入）
arxiv-browser-add = 加入…
arxiv-browser-add-journal = 按期刊版本加入…
arxiv-browser-link = 关联到条目…
arxiv-browser-adding = 正在加入 { $id }…
arxiv-browser-added = 已将 { $id } 加入 { $target }
arxiv-browser-note-journal-mismatch = arXiv 上给出的期刊 DOI 属于另一篇论文，已按 arXiv 预印本加入。
arxiv-browser-note-journal-not-found = 期刊 DOI 查不到，已按 arXiv 预印本加入。
arxiv-browser-note-no-pdf = arXiv 接口无应答：已按 INSPIRE 记录加入，未附 PDF。
arxiv-browser-note-no-journal-doi = arXiv 未给出这篇论文的期刊 DOI：已按 arXiv 预印本加入。
arxiv-browser-pdf-failed = { $id } 的 PDF 未附上：{ $reason }
arxiv-browser-pdf-not-pdf = arXiv 返回的不是 PDF
arxiv-browser-pdf-files-not-editable = 该文库不允许存放文件
arxiv-browser-pdf-save = Zotero 未能保存文件
arxiv-browser-in-library-already = { $id } 已在 { $library } 中
arxiv-browser-doi-only = { $library } 中有期刊 DOI 与 { $id } 在 arXiv 上给出的相同的条目：{ $titles }。它是这篇论文吗？
arxiv-browser-doi-only-add = 不是这篇：加入本文
arxiv-browser-inspire-unknown = 无法连接 INSPIRE，不知道 INSPIRE 是否已收录 { $id }。
arxiv-browser-add-from-arxiv = 按 arXiv 数据加入
arxiv-browser-add-from-arxiv-count = 按 arXiv 数据加入这 { $count } 篇
arxiv-browser-try-later = 稍后再试
arxiv-browser-not-added = { $id } 未加入：{ $reason }
arxiv-browser-not-added-in-library = 已在文库中
arxiv-browser-not-added-inspire-unknown = 无法连接 INSPIRE
arxiv-browser-not-added-arxiv-unavailable = arXiv 接口暂无应答，请稍后再试
arxiv-browser-not-added-not-on-arxiv = arXiv 接口查不到这篇论文
arxiv-browser-not-added-library-unreadable = 无法读取文库
arxiv-browser-not-added-not-editable = 该文库不可编辑
arxiv-browser-linked = 已关联到《{ $title }》
arxiv-browser-linked-several = 已关联到 { $count } 个条目
arxiv-browser-undo-hint = （可用“编辑 → 撤销”或 Ctrl/Cmd+Z 撤回）
arxiv-browser-notice-close = 关闭
arxiv-browser-batch-added = 已将 { $added } 篇（共 { $total } 篇）加入 { $target }
arxiv-browser-batch-not-added = 未加入：
arxiv-browser-batch-none-added = { $total } 篇论文均未加入
arxiv-browser-batch-pdf-failed = 未附 PDF：
arxiv-browser-completion = 近期加入的 { $count } 篇预印本尚无 INSPIRE 编号
arxiv-browser-completion-check = 现在检查
arxiv-browser-completion-checking = 正在向 INSPIRE 查询近期加入的预印本…
arxiv-browser-completion-none-found = INSPIRE 尚未收录其中任何一篇。
arxiv-browser-completion-failed = 有 { $count } 篇无法向 INSPIRE 查询，请稍后再查。
arxiv-browser-completion-unreachable = 无法连接 INSPIRE，请稍后再查。
arxiv-browser-batch-cancelled = 已取消：{ $count } 篇未加入
arxiv-pdf-attachment-title = arXiv 预印本 PDF v{ $version }
arxiv-html-snapshot-title = arXiv HTML v{ $version }
