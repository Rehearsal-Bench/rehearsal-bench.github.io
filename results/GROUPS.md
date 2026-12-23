# 中国象棋 · 五层搜索分组实验

两款模型各执红 15 盘，已核验 5 组。每组各走三种固定开局，黑方为相同的五层搜索引擎。每次模型决策独立请求，客户端不指定温度或输出长度。相同开局可能产生相同棋谱。

红胜计 1 分，和棋计 0.5 分，黑胜计 0 分。只汇总双方各三盘均通过独立棋规、五层重放和任务裁判核验的组。回合数不含预置着法。

| 红方 | 胜 / 和 / 负 | 场均分 | 平均回合 | 不同棋谱 |
|---|---:|---:|---:|---:|
| gpt-6.3-astra · High | 1 / 2 / 12 | 0.133 | 24.3 | 15 |
| deepseek-v4.1-flash-1214 · Max | 2 / 2 / 11 | 0.200 | 34.9 | 15 |

| 组别 | 红方 | 标准开局 | 中炮对屏风马 | 挺兵开局 | 胜 / 和 / 负 | 场均分 | 请求 | 总 tokens |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | [gpt-6.3-astra · High](ASTRA-HIGH-DEPTH5.md) | [胜 · 54](../site/xiangqi.html?trial=24) | [和 · 41](../site/xiangqi.html?trial=25) | [负 · 16](../site/xiangqi.html?trial=26) | 1 / 1 / 1 | 0.500 | 113 | 150981 |
| 1 | [deepseek-v4.1-flash-1214 · Max](DEPTH5.md) | [负 · 24](../site/xiangqi.html?trial=18) | [负 · 49](../site/xiangqi.html?trial=19) | [负 · 32](../site/xiangqi.html?trial=20) | 0 / 0 / 3 | 0.000 | 122 | 7446400 |
| 2 | [gpt-6.3-astra · High](group-02/ASTRA-HIGH-DEPTH5.md) | [和 · 22](../site/xiangqi.html?trial=27) | [负 · 8](../site/xiangqi.html?trial=28) | [负 · 16](../site/xiangqi.html?trial=29) | 0 / 1 / 2 | 0.167 | 57 | 215945 |
| 2 | [deepseek-v4.1-flash-1214 · Max](group-02/DEPTH5.md) | [胜 · 69](../site/xiangqi.html?trial=30) | [负 · 14](../site/xiangqi.html?trial=31) | [和 · 62](../site/xiangqi.html?trial=32) | 1 / 1 / 1 | 0.500 | 149 | 9432958 |
| 3 | [gpt-6.3-astra · High](group-03/ASTRA-HIGH-DEPTH5.md) | [负 · 28](../site/xiangqi.html?trial=33) | [负 · 28](../site/xiangqi.html?trial=34) | [负 · 25](../site/xiangqi.html?trial=35) | 0 / 0 / 3 | 0.000 | 92 | 557963 |
| 3 | [deepseek-v4.1-flash-1214 · Max](group-03/DEPTH5.md) | [负 · 39](../site/xiangqi.html?trial=36) | [胜 · 32](../site/xiangqi.html?trial=37) | [负 · 22](../site/xiangqi.html?trial=38) | 1 / 0 / 2 | 0.333 | 100 | 5395375 |
| 4 | [gpt-6.3-astra · High](group-04/ASTRA-HIGH-DEPTH5.md) | [负 · 18](../site/xiangqi.html?trial=39) | [负 · 19](../site/xiangqi.html?trial=40) | [负 · 5](../site/xiangqi.html?trial=41) | 0 / 0 / 3 | 0.000 | 51 | 251485 |
| 4 | [deepseek-v4.1-flash-1214 · Max](group-04/DEPTH5.md) | [负 · 25](../site/xiangqi.html?trial=42) | [负 · 24](../site/xiangqi.html?trial=43) | [负 · 18](../site/xiangqi.html?trial=44) | 0 / 0 / 3 | 0.000 | 69 | 3646284 |
| 5 | [gpt-6.3-astra · High](group-05/ASTRA-HIGH-DEPTH5.md) | [负 · 36](../site/xiangqi.html?trial=45) | [负 · 31](../site/xiangqi.html?trial=46) | [负 · 18](../site/xiangqi.html?trial=47) | 0 / 0 / 3 | 0.000 | 85 | 681539 |
| 5 | [deepseek-v4.1-flash-1214 · Max](group-05/DEPTH5.md) | [负 · 24](../site/xiangqi.html?trial=48) | [和 · 68](../site/xiangqi.html?trial=49) | [负 · 22](../site/xiangqi.html?trial=50) | 0 / 1 / 2 | 0.167 | 119 | 7526391 |

第 1 组以外已入榜的新增实验共记录 722 次请求，已保存响应的总 token 数为 27,707,940。请求数含重试。实际计费以服务商账单为准。

不同棋谱按开局和红方完整着法序列去重，黑方应着由同一引擎确定。模型可能重复相同选择，场均分仍按实际对局数计算。本实验不估算等级分。

## 唯一合法着法与推理信号

以下回合已请求 High，接口未返回推理信号。模型自行提交着法，另以独立棋规确认该局面只有一个合法选择。有多种选择时未采纳缺少推理信号的响应。中断后重新发起的请求计入请求次数，未保存响应的用量不计入 token 汇总。

- 第 2 组 · 标准开局 · 第 20 回合
- 第 3 组 · 中炮对屏风马 · 第 26 回合
- 第 4 组 · 标准开局 · 第 17 回合
