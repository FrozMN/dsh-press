# dsh-PreSS

dsh-PreSS 是面向 DeepSeek Harness（DSH）的插件工具（npm 包名 `dsh-press`）。当前版本实现**插件清单同步**：用同步密钥在多台设备之间对齐「装了哪些插件、哪些开、哪些关」。Session 互通尚未实现。

> 派生说明：本项目基于 [Wystan68/dsh-plugin-sync](https://github.com/Wystan68/dsh-plugin-sync)（MIT，原作者 Wystan）改写，由 FrozMN 独立维护。当前 0.1.2 支持 DSH 0.3 与 0.4 系列，已在 DSH 0.3.0-rc.4 和 0.4.0-rc.1 上验证。原始版权与许可保留在 [LICENSE](LICENSE)。

## 当前支持

- 插件清单同步：包名、版本、启用/停用。
- 两种传输方式：
  - **同步码**：离线交换加密快照（`DSHSYNC1:` 前缀），不需要服务器或账号。
  - **加密中转**：可选的 Cloudflare Worker + KV 中转，端到端加密，支持自动拉取（新插件仍需手动确认）。
- 明确不同步：插件配置（`cordis.patch.yml` 的 `config`）、插件源码、API 凭据、会话数据。

## 环境要求

- DSH `^0.3.0-rc.2 || ^0.4.0-rc.1`（已在 `engines.dsh` 声明；0.3.0-rc.4、0.4.0-rc.1 已验证）
- Node.js ≥ 20

> 从旧版本升级：如果 DSH 已升级到 0.4.0-rc.1，但插件页把旧版 `dsh-press` 标为不兼容，请更新到 0.1.2 并重启 DSH。旧版声明的 `engines.dsh` 不覆盖 0.4，不是同步数据或凭据损坏。升级不会改变已有同步码、远端快照或本机凭据格式。

> 关于 DSH 0.4：dsh-press 只通过插件管理器读取和调整插件清单，不直接读写 Workspace 存储，因此 0.4 的 Workspace v3 迁移不需要转换 dsh-press 的任何数据。

## 安装

**在 DSH 里添加**

打开 设置 → 插件 → 添加插件，粘贴：

```text
github:FrozMN/dsh-press
```

如果从本仓库的本地目录开发，也可以粘贴目录的绝对路径。

**或在终端添加（需要 `dsh` 命令可用）**

```bash
dsh plugin --profile desktop add github:FrozMN/dsh-press
```

本地开发时改用：

```bash
dsh plugin --profile desktop add /absolute/path/to/dsh-press
```

`desktop` 换成你正在用的 profile 名（不填 profile 时默认是 `web`）。桌面版可用完整路径调用：

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add /absolute/path/to/dsh-press
```

装完重启 DSH，左侧栏会出现「插件同步」图标。

## 使用

1. **设同步密钥**：打开面板，输入一把至少 8 位的密钥（例如 `correct horse battery staple`），点「设置」。密钥只在本机派生，明文不上传、不写入同步数据。
2. **两台设备用同一把密钥**，面板上会显示相同的同步组码（如 `qvi2a-jwfkq`），表示它们在同一个组。
3. 之后任选一种方式：

   - **同步码**：A 点「生成同步码」复制，B 点「导入同步码」粘贴 → 预览差异 → 应用。
   - **中转**：在「加密中转」里部署或填写地址 → A 点「推送」，B 点「拉取」→ 预览差异 → 应用。也可勾选「自动拉取并应用（新插件需手动确认）」。

4. **差异预览**会列出：要安装的插件及其实际安装来源（spec）、要切换的启用状态、跳过项（本地链接插件、无安装来源、缺少活动条目），以及版本差异提示。确认后再点「应用变更」。

### 同步语义

- **谁推送，以谁为准**：同一同步组的远端只有一份最新快照，后推送的会覆盖先前的；应用后本机也变成这份清单的副本。
- **最小改动**：只安装缺失的插件、只切换与远端不同的启用状态；未列出的插件不会被卸载。版本不同只提示，不自动升降级。
- **不会同步自己**：插件同步自己的停用状态会被忽略，避免应用后界面消失。
- **安装来源**：待安装项会显示实际安装来源，应用时校验安装结果的包名和版本与预览一致；`link:` / `file:` / 本地路径插件不会从远程快照安装，会列入「跳过」并提示手动安装。
- **自动同步边界**：自动拉取只应用启用/停用等非安装变更；安装新插件始终需要在本机确认。
- **账号通道**：当前同步由同步密钥驱动；面板会显示已登录的 DeepSeek 账号信息，但不会通过账号上传数据。

## 加密中转

### 一键部署（推荐）

在「加密中转」里填一个 Cloudflare API Token，点「自动部署」。Token 需要：

- Account Settings: Read
- Workers Scripts: Edit
- Workers KV Storage: Edit

插件会创建 `dsh-press` KV 命名空间、上传 Worker（绑定 `SYNC`）、尝试开启 `*.workers.dev` 子域，最后把地址填回面板。每一步的结果都会显示。

### 手动部署

在面板里打开「手动部署」，复制 Worker 脚本，或在仓库里取 [`worker.mjs`](worker.mjs)：

1. Cloudflare 控制台 → Workers & Pages → 创建 Worker，粘贴脚本。
2. 绑定 KV 命名空间，变量名必须是 `SYNC`。
3. 部署后把 `https://<worker>.<子域>.workers.dev` 填回面板。

### 中转协议

```
GET    /health
GET    /v1/snapshots/{group}    → 密文信封 JSON，或 404
PUT    /v1/snapshots/{group}    → 写入信封
DELETE /v1/snapshots/{group}
Authorization: Bearer <由密钥派生的令牌>
```

- 载荷是端到端加密的 AES-256-GCM 密文；中转只保存同步组 id、协议版本和密文，无法解密。
- 除本机回环地址外，中转地址必须使用 HTTPS；插件会拒绝 HTTP 重定向并限制响应大小。
- 同一同步组第一次写入时，中转会把令牌的 SHA-256 钉在 KV 里；换成另一把密钥既读不到也覆盖不了这个组。
- 单次请求体上限 200 KB。

## 安全

- 密钥 → PBKDF2-SHA256（210,000 次）→ 32 字节主密钥；同步组码、中转令牌、加密密钥都由主密钥 HMAC 派生。
- 本机只保存派生后的主密钥（DSH 凭据库 `dsh-press/settings`），明文口令不会落盘。
- 同步载荷在加密前先 gzip，使用随机 12 字节 IV 与 AAD（绑定同步组），防止跨组重放；解压结果有大小上限。
- 同步码和中转信封不携带明文设备名或 DSH 版本，这些信息只在加密载荷内部。
- 删除同步组会同时删除令牌哈希。

## 卸载

在 设置 → 插件 里停用或移除「dsh-PreSS」，或：

```bash
dsh plugin --profile desktop remove dsh-press
```

## 开发

纯 ESM，无运行时依赖，要求 Node.js ≥ 20。

```bash
npm run check
npm test
```

结构：

```
index.js        Host 插件：/dsh-press/api/state 与 /api/action（仅 owner 可访问）
client.js       Client 插件：侧栏入口与面板 UI
lib/crypto.js   密钥派生、信封加解密、同步码编解码
lib/snapshot.js 读取并规范化本机插件清单
lib/diff.js     远端 vs 本机 → 差异计划
lib/apply.js    按计划执行安装与开关
lib/relay.js    中转读写、Worker 部署
worker.mjs      Cloudflare Worker（中转服务端）
```

## DSH 兼容性自动化

- [`check.yml`](.github/workflows/check.yml) 在 Node 24.22.3 运行语法检查和 53 项测试，并在隔离
  `DSH_HOME` 中真实启动 npm 安装的 DSH `0.3.0-rc.5` 与 `0.4.0-rc.1`，以登录 cookie 请求
  `/dsh-press/api/state` 验证插件已激活。
- [`dsh-upstream-watch.yml`](.github/workflows/dsh-upstream-watch.yml) 每六小时检查 npm 的
  **`latest` dist-tag（稳定通道）**。通道值可能仍是带 `rc` 后缀的版本且会变化，因此只按官方
  dist-tag 判断、不猜版本名；截至编写时 `latest` 与 `next` 均指向 `0.4.0-rc.1`。预览版也可在
  **Run workflow** 选择 `channel=next` 或填写精确 `version`。
- 目标比 [`.github/dsh-compat.json`](.github/dsh-compat.json) 的已验证集合更新时，工作流会准备
  `engines.dsh`（仅在需要时追加 `|| ^<target>`）、插件补丁版本和 CHANGELOG 的候选修改，安装该精确
  DSH 版本并跑完语法、单元、真实启动/鉴权 HTTP 检查，全部通过才推送 `automation/dsh-<target>` 并
  创建或更新 PR。失败时上传候选补丁 artifact 并创建/评论 issue。`dry_run` 仅验证不提 PR，
  `force_test` 可强制复测已记录版本；工作流不发布包、不打 release tag。

## License 与致谢

MIT。原始代码版权归 Wystan 所有，见 [LICENSE](LICENSE)。当前项目由 FrozMN 独立维护。

- 贡献者：Wystan — [dsh-plugin-sync](https://github.com/Wystan68/dsh-plugin-sync) 原作者。
