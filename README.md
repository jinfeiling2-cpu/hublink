# Hublink

Hublink is a local prototype for organizing projects, experience, evidence, and reader-specific views in a connected graph. It includes public-facing graph and resume views, an administrator workspace, GitHub repository snapshots, and a structured public context endpoint.

The application uses Next.js, TypeScript, and SQLite. Private source material, drafts, personal profile files, and database files belong under the Git-ignored `data/` directory and are not part of this repository. Public pages read a versioned SQLite snapshot of the reviewed graph, the public profile in `src/content/profile.ts` and the saved résumé selection.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

The development server listens on port `43123`. The administrator workspace is at `/admin`. Configure a local administrator password before using it on a network; the development fallback is for local use only. SQLite data is stored under `data/`.

## Checks

```bash
npm test
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

## Privacy boundary

Only reviewed public graph content is returned by anonymous graph and context endpoints. Private drafts and local source material are read by server-side administrator routes. Do not place personal source documents, local databases, credentials, or private configuration in tracked files.

## 从语料到公开项目

在本地打开 [Hublink 项目页](http://localhost:43123/project/hublink)。项目概览、关系搜索、架构下钻、流程播放与成果使用正式图谱。Hublink 的历史里程碑取自仓库提交记录，其他项目按已登记的日期和决策生成时间线。没有时间或流程数据时，对应入口隐藏。

1. 进入 [语料审核](http://localhost:43123/admin/corpus) 添加一份 Markdown，或在 `data/material-text/project-*.md` 保存 UTF-8 文件并重新分析。每个项目使用单独文件、一个一级标题、标题下的简介、各有正文的不同小标题。要更新同一份材料，修改原文件并保留文件名。每次粘贴会创建新文件。
2. 核对每个节点和关系的原文、标题与公开表述，逐条批准。章节通常成为模块，子章节挂在上一级有正文的模块下。下面的四种前缀还可以标记步骤、成果、贡献和决策。只有在材料里有依据时才填写。
3. 在 `/admin/publish` 选择正式录入。在已有节点上合并时，只有勾选的文案会覆盖原字段。新节点默认个人可见。新贡献与归属关系须一起录入，并在节点页单独确认归属。编辑角色、阶段、时间和链接也在节点页进行。
4. 保存待发布范围。在 `/admin/resume` 选择简历项目和排序。选中的项目包括其直接关联的公开成果与已确认的公开贡献。三种岗位草稿按关键词抽取已有陈述，保留引用供核对，可独立修改、打印。私人草稿不会自动替换公开简历。
5. 在 `/admin/publish` 核对增删、交互项目预览、简历和完整公开字段，再发布。过期预览或已失效的来源会阻止发布。原文变化时请重新审核录入，或将受影响的内容移出范围。撤下项目也要确认发布。单独公开的子节点仍可作为独立内容访问，如需同时撤下请一并取消勾选。
6. 检查 `/projects`、`/project/<id>`、`/resume`、`/api/graph` 和 `/api/context`。两个 API 返回相同的 `publicationVersion` 和 `X-Publication-Version`。项目和简历的页面容器提供同值的 `data-version`。AI 接口输出公开 JSON，生成过程无需外部模型。

~~~markdown
# 海图
离线查看航行轨迹。

## 地图模块
本地矢量数据按区域加载。

### 轨迹图层
在画布上绘制采样点。

## 步骤：读取
读取本地记录。

## 步骤：绘制
把记录转换为坐标。

## 成果：离线原型
断开网络后仍能查看示例路线。

## 贡献：轨迹压缩
整理轨迹采样规则。

## 决策：离线优先
考虑到海上网络不稳定，优先加载本地数据。
~~~

## 运行与迁移

生产环境同时设置独立的 `ADMIN_PASSWORD` 和 `SESSION_SECRET`，使用 HTTPS，持久化整个 `data/` 目录。升级前停止写入并备份该目录，包括 SQLite 和语料审核文件。首次启动用原有公开范围和简历选材建立初始版本，之后保存后台编辑不会改变在线版本。发布会原子替换当前快照，历史恢复依赖备份。已发布正文属于公开数据，隐私检测只作提示，请人工核对每个字段。

独立验收无需个人材料。运行 `node --import tsx --test src/domain/publication.test.ts` 检查录入、回滚、可见性、岗位选材、版本失效和撤下。原有部分测试依赖本地私有样本或 POSIX 文件权限。
