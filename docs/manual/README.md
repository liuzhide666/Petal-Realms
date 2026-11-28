# V5.22 手册源与复现

V5.23「边境远征」候选请使用 [V5.23_MANUAL_MANIFEST.json](V5.23_MANUAL_MANIFEST.json) 与当前生成器。V5.22 清单继续保留，以下 V5.22 页数属于历史见证。

帮助页提供 [完整手册](../../site/Petal_Realms_Handbook.pdf) 和 [玩家手册](../../site/Petal_Realms_Player_Guide.pdf)。本候选的完整手册 366 页：现行封面 1 页、历史正文 354 页、玩家版 6 页、工程补编 5 页。旧封面、源码计数、设计状态和部署记录属于对应历史版本。

`site/index.html` 和 `site/rules.js` 持有现行公式及实现；`docs/standard/` 记录配置与稳定的机制编号。当前 `RUNTIME_CATALOG.json` 绑定现行代码的摘要、具名声明、参数和数据。具名声明是词法定位，不包括全部匿名函数，不是完整调用图。历史 V5.21 目录继续独立查验。

## 复现

需要 Node 24、Python 3、PyMuPDF 1.26.6、Playwright Chromium、Fontconfig。可使用 Playwright 自带浏览器，也可通过 `PETAL_CHROMIUM` 指定已核验的 Chromium 可执行文件。本次使用 Chromium 158 与系统的简体中文 Noto CJK TTC 字体；构建脚本接受两套明确摘要之一，并记录所选字库与索引。不能静默替换字体。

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
