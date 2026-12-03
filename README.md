# cue-group-lab

七盏灯的横、竖坐标分组记账实验。仓库 `index.js` 是 `@turf/clusters-kmeans` 的 CommonJS 实现：使用 `@turf/meta` 读取 GeoJSON 坐标，以输入前 `numberOfClusters` 个点作为初始质心，再由 `skmeans` 输出组号和质心。

坐标口径为 `[横, 竖]`，即 GeoJSON 的 `[x, y]`。本次不修改分组算法；题面中的组号、全精度质心和浮点差值均由当前实现实算并锁定。

## 七盏灯

| 顺序 | 中文 | name | 坐标（横, 竖） |
| ---: | --- | --- | --- |
| 0 | 甲 | `a` | `(3.4, 27.8)` |
| 1 | 乙 | `b` | `(7.1, 28.2)` |
| 2 | 丙 | `c` | `(4.6, 31.5)` |
| 3 | 丁 | `d` | `(12.8, 26.4)` |
| 4 | 戊 | `e` | `(15.2, 29.7)` |
| 5 | 己 | `f` | `(11.6, 32.4)` |
| 6 | 庚 | `g` | `(8.9, 24.1)` |

## 锁定结果

- 省略组数或显式 `numberOfClusters: 2`：组号序列为 `0、0、0、1、1、1、1`。
  - 第 0 组：甲乙丙（`a、b、c`），中心 `(5.033333333333333, 29.166666666666668)`。
  - 第 1 组：丁戊己庚（`d、e、f、g`），中心 `(12.125, 28.15)`。
  - 第 0 组横与 `5.033333333333334` 的差为 `-8.881784197001252e-16`；竖与 `29.166666666666666` 的差为 `3.552713678800501e-15`。
- 显式 `numberOfClusters: 3`：组号序列为 `0、0、2、1、1、1、1`。
  - 丙（`c`）单独为第 2 组，中心 `(4.6, 31.5)`，两笔差都是 `0`。
  - 甲乙（`a、b`）在第 0 组，中心 `(5.25, 28)`，两笔差都是 `0`。
  - 丁戊己庚仍在第 1 组，中心 `(12.125, 28.15)`；与 2 组时的中心差为 `0、0`。
- 默认不修改输入：原件第一盏甲灯仍为 `[3.4, 27.8]`，且没有 `cluster` / `centroid` 属性；调用返回的副本才写入组号。

完整顺序记录见 [`cue-group-sheet.md`](./cue-group-sheet.md)（同名副本：[`answer.md`](./answer.md)、[`灯位单.md`](./灯位单.md)）。机器可读账目见 [`answer.json`](./answer.json)，逐项校验报告见 [`cue-group-report.json`](./cue-group-report.json)。

## 运行

```sh
npm ci
npm test
npm run test:cue-group
npm run cue-group-check
npm run verify
```

- `npm test`：运行原有冒烟测试和 `test/cue-group.test.js` 的七盏灯回归。
- `npm run test:cue-group`：只运行本次分组、浮点账目和记录文件测试。
- `npm run cue-group-check`：重新调用 `index.js`，核对夹具、Markdown 精确字符串与记录顺序，并重新生成 `answer.json` 和 `cue-group-report.json`。
- `npm run verify`：依次运行完整测试套件和灯位单校验。
