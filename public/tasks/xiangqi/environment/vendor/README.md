# 象棋引擎来源

源自 [shibing624/chinese-chess-ai](https://github.com/shibing624/chinese-chess-ai/tree/7313acf88e328f8160764cb2badc6a60af651121)，固定提交 7313acf88e328f8160764cb2badc6a60af651121。随附其原始 [Apache License 2.0](LICENSE)。上游 README 另述学习研究用途，本项目按研究演示使用，商用前请与上游核实。

- chess.js 来自上游同名文件，改为经典脚本全局导出，供离线浏览器与 Node.js 共享。
- ai.js 保留上游构造函数、子力表、位置表和子力估值函数，移除原有 UI、对局和搜索部分，改为全局导出。
- 外层 world.js 单独做走后将军检测、合法着过滤、终局判定与三层或五层分支搜索。棋盘界面和演示图为本项目绘制。
