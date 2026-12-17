# 现行手册源与复现

现行手册的内容指纹见 [V1.5_MANUAL_MANIFEST.json](V1.5_MANUAL_MANIFEST.json)。V1.3.0「归途试炼」使用 [V1.3_MANUAL_MANIFEST.json](V1.3_MANUAL_MANIFEST.json)。V1.2 系列沿用 [V1.2_MANUAL_MANIFEST.json](V1.2_MANUAL_MANIFEST.json) 及相应提交。

帮助页提供 [完整手册](../../site/Petal_Realms_Handbook.pdf) 和 [玩家手册](../../site/Petal_Realms_Player_Guide.pdf)。完整手册的页数和各部分页码以当前清单及封面为准；其中保留历史正文 354 页。

`site/index.html` 和 `site/rules.js` 持有现行公式及实现；`docs/standard/` 记录配置与稳定的机制编号。当前 `RUNTIME_CATALOG.json` 绑定现行代码的摘要、具名声明、参数和数据。具名声明是词法定位，不包括全部匿名函数，不是完整调用图。历史 V5.21 目录继续独立查验。

## 复现

需要 Node 24、Python 3、PyMuPDF 1.26.6、Playwright Chromium、Fontconfig。可使用 Playwright 自带浏览器，也可通过 `PETAL_CHROMIUM` 指定已核验的 Chromium 可执行文件。本次使用 Chromium 145.0.7632.6 与系统的简体中文 Noto CJK TTC 字体。脚本校验所选字体摘要并记录索引。

```sh
node scripts/build-rules.cjs --check
node scripts/build-runtime-catalog.cjs --check
python scripts/build-release-handbook.py
node tests/manual_integrity.cjs
```

有意修改现行源文件时，先核对数据与机制变化，再运行 `node scripts/build-runtime-catalog.cjs` 更新目录。重新构建 PDF 后跑手册与目录门禁。用 `--output-dir artifacts/manual/rebuild` 在独立路径复现；该模式不覆盖发布 PDF 或正式清单。不同浏览器、字体、驱动或 PyMuPDF 版本不承诺字节完全相同。

生成清单记录 PDF、当前运行时来源及字体摘要。重建时逐页比对历史正文的提取文本与解码绘制流，校验新页正文、文字边界及字符。新的印刷页仍需要视觉检查。

## 历史审计版

`PROBABILITY_FOUNDATIONS.md` 包含高阶概率推导。V5.21 的 `PROBABILITY_AUDIT_CATALOG.json` 固定143个基线文件、337个具名锚点，不随 V5.22 改动。原 365 页公开版及 368 页数学审计版仍以相应归档和固定提交为准。复现历史补编请切到该脚本声明的固定基线，使用当时的生成器、TeX/字体及核实过的原输入，不要用现行 PDF 冒充历史输入。

当前部署状态与手册生成是两项独立验证。回执与生产入口需另外核对。
