# Rehearsal-Bench · 中国象棋

## Can LLMs Rehearse the Future?

*Reasoning about what happened is one thing. Deciding what to do before it happens is another.*

[排行榜](index.html) · [实测回放](site/xiangqi.html) · [公开对弈](site/arena.html) · [象棋任务](tasks/xiangqi/instruction.md)

[分组成绩与逐局报告](results/GROUPS.md) · [第 1 组夺胜残局](site/xiangqi.html?trial=24&ply=98)

五组实验沿用相同的标准开局、中炮对屏风马、挺兵开局。每组 GPT-6.3 Astra High 和 DeepSeek V4.1 Flash 1214 Max 各执红三盘，黑方独立搜索五个半回合。胜、和、负分别计 1、0.5、0 分。总榜按全部通过核验的完整组计算场均分，每次重复都保留，结果不代表稳定胜率。

第 1 组保留原棋谱和链接，第 2 至 5 组分别存放在 `results/group-02` 至 `results/group-05`。每次实验重新请求模型，使用相同的提示词、开局编号和推理档位，不指定温度或输出长度。接口返回的推理信号只能证明检测到了对应字段，无法验证实际算力。对有多种合法选择的局面，缺少推理信号的响应不落子，使用相同的请求重试。三处仅有一种合法应着的局面反复未返回推理信号，仍按 High 请求模型作答。只在模型自己返回唯一合法着法、独立棋规确认无其他选择时接受，并在回放和分组报告中注明。

`python3 -B run_groups.py` 只续跑第 2 至 5 组的未完对局，使用原实验网关，会产生 API 费用。通过隐藏输入分别提供密钥。新增请求含重试合计上限 1,500 次，计数器和棋谱共同构成断点，请勿删除。`python3 -B report_depth5.py --ready` 离线核验新增的完整三盘，`python3 -B group_summary.py` 汇总双方都已核验的组。若需要复核单组，在原报告命令后添加 `--group 2` 等组号。

## 本地预览与打包

仓库自带 `public/` 和 `Rehearsal-Bench-pages.zip`。直接使用解压后的静态文件，无需 Node.js、数据库或站点密钥。推荐在项目根目录执行以下命令并打开 [本地预览](http://127.0.0.1:18791/)。

```sh
python3 -m http.server 18791 --bind 127.0.0.1 --directory public
```

修改源文件后，用 Python 3.10+ 运行 `python3 -B build_site.py`。它根据双方五层核验记录刷新 `site/trials.js`，按文件清单重建 `public/` 和压缩包。请勿在生成目录中手改或存放个人文件。网站不包含原始请求、历史实验文件或研究笔记。

## GitHub Pages

需要发布时，将压缩包**解压后的内容**放入独立仓库的 `main` 根目录，保留 `.nojekyll`、`index.html` 和全部子目录。在 Settings → Pages → Build and deployment 选择 Deploy from a branch、main、/(root)，保存。也可将内容置于 `docs/`，对应选择 /docs。所有链接均为相对路径，支持项目子路径。不要上传整个研究工作区。详见 [GitHub Pages 发布源说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## 公开对弈

红方可挑战浏览器中的五层引擎，或与另一模型对弈。每方独立填写 Base URL、Model ID 和 API Key。填入 Model ID 后，推理菜单按系列与部分版本调整。默认不附加推理参数。界面根据名称匹配预设，不会探测接口，也无法确认中转站是否转发了每个字段。

| 模型 | 可选设置示例 | 参数说明 |
|---|---|---|
| [GPT](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) | High 等 | Chat Completions 发送 `reasoning_effort`，档位取决于版本 |
| [DeepSeek](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/) | 开关、Low、High、Max | 选强度时同时开启思考 |
| [GLM](https://docs.z.ai/guides/llm/glm-5.1) | 开关 | [5.3 Flash](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash) 预设保留开启和 Max |
| [Kimi](https://platform.kimi.ai/docs/api/chat) | K2.6 开关、K3 强度 | K2.7 Code 不展示关闭选项 |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api) | M4 和 M3.1 Flash 调强度 | M3 可选自适应或关闭，旧版兼容接口可尝试分离推理文本 |
| [Claude](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive) | Messages 自适应、分档或旧版预算 | [Chat 兼容层](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk) 和 Messages 可用选项不同 |

- 展开「接口适配」可指定模型系列、接口协议及查看参数。未识别的模型可用「通用兼容」选择强度、思考开关等。别名或非标准网关请以实际支持的字段为准。不支持时先选「接口默认」。新增预设集中在 `site/model-api.js`，测试在 `tests/model-api.cjs`。
- Chat Completions 使用 Bearer 鉴权，地址可填到 `/v1` 或完整的 `/chat/completions`。直接使用 `api.anthropic.com`、`/anthropic` 或 `/v1/messages` 默认走 Messages，使用 `x-api-key` 和 `anthropic-version`。仅更改 Model ID 不会切换目的地址。Messages 及指定预算模式的每着输出上限默认 16384 tokens，可调，含思考预算。指定预算必须至少 1024 且小于输出上限。
- 只允许 HTTPS 和本机测试地址。检查确认框里的实际接收地址，使用可信站点和可撤销的短期限额密钥。密钥会在本机浏览器内存出现，页面脚本和浏览器扩展可能接触到它。不要填写长期生产密钥。参阅 [GitHub Pages 使用限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)。
- 站点不收集密钥。浏览器直接向对应模型端点发送当前棋局，不发送另一方的凭据。服务端必须允许来自站点来源的 [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) 跨域 POST、Content-Type 与相应的鉴权和版本请求头。不支持跨域时需让接口提供者开启或改用你信任的兼容端点。
- 双方默认共用 100 次模型请求额度，可在开局前调整。按次计数无法限定 token 成本。请求失败、模型返回非法着法、到达上限时暂停。中途取消仍可能产生费用。停止、终局或离开页面时清除页面中的密钥。复盘仅把对局名称、开局、着法与公开说明写入当前标签页临时存储。可下载 JSON 在回放页重新导入。
- 每方默认开启流式请求。对弈中可展开当前模型的实时推理，棋谱每一着均可查看该次接口返回的文本。支持 Chat Completions 和 Messages 的 SSE 增量及普通 JSON 回复，识别 `reasoning_content`、`reasoning`、文本型 `reasoning_details` 和显式 `<think>` 块。服务商可能仅公开摘要、延后返回文本或不提供推理。页面无法获取未返回的部分。若网关不接受流式请求，可在对应模型设置里关闭流式接收。
- 对局内保留实际收到的推理文本，对手只会收到棋局信息。默认下载和复盘不含推理原文，按需勾选「复盘及下载时包含推理原文」。分享前请检查敏感内容。导入文件上限为 32 MiB，若标签页存储空间不足，可下载后导入。已结束的历史榜单没有记录推理原文。
- 本着目的、预计应着与后续打算是单独的观众说明，和接口推理文本分开展示。有效预判会在对方走棋后与实战应着对照。接口只返回着法时可继续对弈。五层引擎展示搜索节点数与预演走法。
- 公开对弈不自动上榜，导入棋谱仅重验合法着法。榜单需要独立的推理记录、引擎重算和任务裁判核验。人机练习使用三层引擎，与排行榜分开。

## 本地研究与核验

```sh
python3 -B bench.py list
python3 -B -m unittest -v
node tests/model-api.cjs
node tests/completion.cjs
node tests/astra_defense.cjs
python3 -B report_depth5.py --model gpt-6.3-astra --effort high
python3 -B report_depth5.py --model deepseek-v4.1-flash-1214
python3 -B build_site.py
```

本地裁判使用 Node.js 22+。两个 report 命令离线重算，可能需要数分钟。重跑模型使用 `xiangqi_depth5.py` 和同样的参数，只续跑未完成的棋局，涉及计费。Harbor 任务包保留在 `tasks/xiangqi`，常规任务默认三层，五层实测明确指定 `blackDepth=5`。棋规和子力估值见[来源与许可证](tasks/xiangqi/environment/vendor/README.md)。

浏览器回归测试可在启动预览、已有 Playwright 和 Chrome 的开发机上执行 `node tests/browser.cjs`。测试用虚构的接口响应和密钥，不调用在线模型。
