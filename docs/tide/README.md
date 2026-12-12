# 花潮手记的资产与复测

## 输入与产物

V1.4 为美学试配，正式版本号采用 1.5.0。花园及珊瑚两张场景图来自本项目美术试样，转成宽 1360 的 WebP。画面按世界坐标叠加在少数地标，所有敌人、障碍、装饰动效、轨道和魔法都由 Canvas 独立绘制。

[原始出处、许可证与输出摘要](../../site/tide-assets.json)保留试样包中各源文件的散列值与原始路径。外部素材采用 CC0。项目画面、配器、代码的权利范围与第三方原始素材分开。

- [Kenney Particle Pack](https://kenney.nl/assets/particle-pack) 的四张黑底纹样转为宽 192 的 WebP，以滤色叠加。[许可文件](particles-license.txt)。
- [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) 的五个短音用于点击、滴水、落点与装备。[许可文件](interface-license.txt)。
- [ambientCG Paper 001](https://ambientcg.com/view?id=Paper001) 和 [Poly Haven Book Pattern](https://polyhaven.com/a/book_pattern) 仅使用颜色图，转为宽 480 的 WebP。正文保持可选择和可缩放的网页文字。
- [Versilian Studios VSCO 2 CE](https://versilian-studios.com/vsco-community/) 的钢琴、竖琴、钟琴和铃鼓原始音色用于乐器采样，参见[许可](VSCO-LICENSE.txt)。短句来自本项目试作。用 Python、NumPy、SciPy 与 FFmpeg 运行 `python3 scripts/build-tide-bank.py /path/to/kit`。源包根目录包含 `source/raw` 和 `media`。
- [沿途手记图集](art/folio-source.png)为本项目生成的透明水粉插画。采用 4 × 4 分格，地图与手记共用同一个 WebP，加载失败时文字仍可阅读。场景坐标由地形和位置决定，不消耗战斗随机数。
- 采样压缩为单声道 32 kHz MP3。首 27 秒是钢琴，随后 16 秒为竖琴，43 秒处钟琴，45 秒处铃鼓，46 秒起是界面与演出短音。浏览器解码后按其采样率播放。登录页另有一组 48 秒的标题曲。五组探索主题各有三段变化，各地独立指定速度、音区、节奏和环境声。回营为短终止句。五路混音使用 Web Audio，只有用户许可并交互后加载。

## 测试

```sh
npm ci
node scripts/build-rules.cjs --check
node scripts/build-runtime-catalog.cjs --check
npm test
npm run build:worker
node tests/browser_tide.mjs
node tests/compare_tide_saves.mjs /path/to/v1.3.0-checkout
node tests/browser_aurora_expedition.mjs
node tests/browser_return_trial.mjs
node scripts/replay-balance.mjs . /tmp/tide.json --evidence
PETAL_BENCH_ACTORS=168 PETAL_BENCH_VIEWPORT=desktop node scripts/benchmark-frame-cadence.mjs
```

浏览器测试需要 Playwright Chromium。可用 PETAL_CHROMIUM 指定浏览器。对照基线为 11cd24216eb23367c41b4f6f2cfa99893898a055。用相同浏览器和种子分别跑两端，比较全部 samples 与 events.jsonl，比对事件时仅去掉顶层 version 字段，比对样本时仅去掉 random.version。另列提交和目录摘要。压力测试会关闭敌人刷新并放置 168 个实体，不能代表手机温升、真人操作或听感。发布不需要写入生产存档或修改 D1 绑定。

## 表现回退

关闭地景恢复原地表与岩石，关闭花冠恢复旧人物和装备，关闭魔法纹样保留基础边界，关闭手记恢复旧面板配色。「全部静音」同时停用短音与新配乐。所有开关独立于角色 v5。若需整版回退，先核对当前正式提交与健康版本，保留新进度，另行确认再切换站点。
