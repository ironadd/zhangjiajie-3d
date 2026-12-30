# 张家界 · 武陵源 ｜ Zhangjiajie

**[在线游览 · Live tour ↗](https://ironadd.github.io/zhangjiajie-3d/)**　·　[模型下载 · Blender + GLB](https://github.com/ironadd/zhangjiajie-3d/releases/latest/download/zhangjiajie-3d-models.zip)　·　[山河入境 · Explore China in 3D](https://ironadd.github.io/)

沿金鞭溪进入武陵源峰林，乘百龙天梯到袁家界看乾坤柱。<br>
[Ride the Bailong Elevator](https://ironadd.github.io/zhangjiajie-3d/#lift/walk/4/56) from the lower station to Yuanjiajie, then follow the cliff path to the natural bridge. Compare the sandstone pillars from stream level and from above.

[![乾坤柱与袁家界峰林，使用本项目的 Blender 场景渲染](docs/preview.jpg)](https://ironadd.github.io/zhangjiajie-3d/)

从金鞭溪的卵石滩出发，穿过百龙天梯的井道，沿峰顶长廊抵达天下第一桥。21 个机位可以切换到溪边、桥下或柱顶。从 [乾坤柱观景台](https://ironadd.github.io/zhangjiajie-3d/#pillar) 看柱身收窄的地方，再到 [石上青松](https://ironadd.github.io/zhangjiajie-3d/#summit) 俯看松枝和岩层。

## 游览

- 在电脑上拖动旋转，滚轮缩放，左右方向键换景。手机可单指旋转、双指缩放。按 H 或点击全屏图标收起界面。
- 选「乘梯」自动走进中央轿厢，升至袁家界后沿上站连廊前行。[从下站进入](https://ironadd.github.io/zhangjiajie-3d/#lift/walk/4/56) 后也能手动控制进度。
- 选「徒步」，用 W 和 S 或长按屏幕箭头前进、后退，A 和 D 横移，拖动环顾。Shift 加速，Esc 退出。拖动高程图或用站点菜单跳转。位置链接会记住线路和米数。
- 光照菜单提供日出、晴昼、晚霞和月夜，可调云量、积雪、画质及动画。扬声器开启本地生成的风声、水声和脚步声，默认静音。

| 模型线路 | 主要站点 | 场景里程 |
| --- | --- | ---: |
| 全程 | 千里相会、水绕四门、百龙天梯、袁家界、祈福台 | 7,128 m |
| 溪谷 | 千里相会、紫草潭、楠木坪、水绕四门 | 2,409 m |
| 支线 | 溪桥岔口、金鞭溪桥、听溪亭 | 142 m |
| 天梯 | 下站、井道、露天钢架、上站 | 446 m |
| 袁家界 | 上站、神兵聚会、后花园、迷魂台、石桥 | 3,526 m |
| 峰顶精华 | 迷魂台、乾坤柱观景台、天下第一桥、祈福台 | 855 m |

表内里程为模型三维弧长，经过天梯的路线含 326 米垂直行程。为连续体验，部分现实接驳段在场景中改作步道。步道、台阶、亭台和桥墩按场景需要调整，听溪亭等为创作性补景。地形与建筑仅供观赏和学习，不能用作登山导航、工程测量或实际开放信息。

## 本地运行

使用 Node.js 20 或更高版本。浏览器需要 WebGL 2。运行时使用本地资源，无需地图密钥。

~~~sh
npm ci
npm run dev
~~~

~~~sh
npm test
npm run build
npm run export
blender -b --factory-startup -P tools/blender_scene.py -- --samples 32 --width 1600
~~~

- 构建结果在 `dist/`，可部署到静态站点。导出器使用系统字体绘制匾额，建议安装楷体或 Noto Serif CJK SC。
- `exports/zhangjiajie-3d.glb` 内嵌贴图和机位，使用米制、Y 轴向上的局部坐标。GLB 包含 6.144 公里见方的核心地形，溪水和轿厢保留静态姿态，林冠为实体网格。WebGL 另加溪流动态、枝叶细节和体积云。
- Blender 5.3 脚本补齐外围山脊和云层，生成同名 `.blend` 和 `.jpg`。用 `--glb` 指定输入，`--out` 指定输出目录。首选相机为「乾坤柱全景」。
- 测试会构建实际网格，核对机位与路径连接，逐段检查左右横移后的头部净空、井道、轿厢和踏面支撑。

## 地形和制作

以北纬 29.34519°、东经 110.43722° 附近为中心，X 向东、Z 向南，局部零高程对应海拔约 1,000 米。`public/terrain.bin` 从 Copernicus DEM GLO-30 地表高程双线性重采样得到，覆盖约 36.864 公里见方，网格 1537 × 1537，间距 24 米，按小端有符号 16 位整数记录相对高程，单位 0.25 米。采样间距与源数据的实测精度不同。

`src/height.js` 根据路线修整溪床和山脊。`src/sandstone.js` 在地形上构造带节理、层理、岩肩和悬挑的峰柱。`src/flora.js` 将树根放在地表三角形或岩壁顶点上。近景松枝、阔叶树、桥锁、井道和吊厢均由代码生成。场景经 AI 辅助编程和建模，未将参考照片用作贴图。

仓库已包含所需数据。若要从 [Copernicus DEM 开放数据](https://registry.opendata.aws/copernicus-dem/) 重新生成，可使用 Python 3 运行以下命令。

~~~sh
python -m pip install numpy scipy pillow
python tools/terrain.py
python tools/shade.py
python tools/stone.py
~~~

## 实景与资料

- [联合国教科文组织世界遗产中心](https://whc.unesco.org/en/list/640/) 介绍武陵源的峰柱群和峡谷地貌。
- 湖南省文化和旅游厅的[袁家界游线](https://whhlyt.hunan.gov.cn/whhlyt/wldhlylx/202208/t20220816_27584142.html)、[景区游线](https://whhlyt.hunan.gov.cn/whhlyt/wldhlylx/202208/t20220816_27584139.html)和[百龙天梯资料](https://whhlyt.hunan.gov.cn/whhlyt/wldh2022jt/202208/t20220823_27716245.html)提供景点顺序与井道、钢架分段依据。
- [湖南政协 · 张家界风景区](https://www.hunanzx.gov.cn/hxwh/hxdl/201612/t20161222_4163094.html)和[天下第一桥](https://www.cnzhangjiajie.com/html/20121017/20121017105734.htm)用于核对溪谷景点与天然石梁形态。方位参考 Mapcarta 的[乾坤柱](https://mapcarta.com/N4331753591)和[天梯](https://mapcarta.com/N11454280669)点位，地图数据归 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。
- Wikimedia Commons 照片用于对照[金鞭溪](https://commons.wikimedia.org/wiki/File:张家界金鞭溪.jpg)、[百龙天梯](https://commons.wikimedia.org/wiki/File:The_Bailong_Elevator.jpg)、[武陵源全景](https://commons.wikimedia.org/wiki/File:Wulingyuan_1.jpg)、[云雾山峰](https://commons.wikimedia.org/wiki/File:Zhangjiajie-Hunan.jpg)和[袁家界岩壁](https://commons.wikimedia.org/wiki/File:Avatar_World_38074-Zhangjiajie_%2849047317801%29.jpg)。各图署名与许可见原页面。

## 许可

原创代码和自制模型按 [MIT](LICENSE) 许可分发。Three.js 许可见 [THREE-LICENSE.txt](public/THREE-LICENSE.txt)。高程及其衍生地形另受 [Copernicus 数据条款](public/DATA.txt) 约束，分发含地形的模型时请保留该文件的完整声明。

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

## 下一站 · Where to next?

<table>
<tr>
<td align="center" width="33%"><a href="https://ironadd.github.io/tianmenshan-3d/"><img width="235" src="https://raw.githubusercontent.com/ironadd/ironadd.github.io/main/assets/tianmenshan.webp" alt="天门山 · Tianmen Mountain"><br><strong>天门山</strong><br><sub>Tianmen Mountain</sub></a><br><a href="https://github.com/ironadd/tianmenshan-3d">源码 · Code</a></td>
<td align="center" width="33%"><a href="https://ironadd.github.io/fanjingshan-3d/"><img width="235" src="https://raw.githubusercontent.com/ironadd/ironadd.github.io/main/assets/fanjingshan.webp" alt="梵净山 · Mount Fanjing"><br><strong>梵净山</strong><br><sub>Mount Fanjing</sub></a><br><a href="https://github.com/ironadd/fanjingshan-3d">源码 · Code</a></td>
<td align="center" width="33%"><a href="https://ironadd.github.io/sanqingshan-3d/"><img width="235" src="https://raw.githubusercontent.com/ironadd/ironadd.github.io/main/assets/sanqingshan.webp" alt="三清山 · Mount Sanqing"><br><strong>三清山</strong><br><sub>Mount Sanqing</sub></a><br><a href="https://github.com/ironadd/sanqingshan-3d">源码 · Code</a></td>
</tr>
</table>

**[山河入境 · 数字中国 3D 山河](https://ironadd.github.io/)**　·　[查找游线 · Find a route](https://ironadd.github.io/#routes)　·　[系列索引 · All 35 projects](https://github.com/ironadd/ironadd.github.io)

---

**[访问统计说明 · Privacy](https://ironadd.github.io/privacy.html)**　官方演示页只按日期和项目汇总浏览次数，不设置统计 Cookie。自行部署的副本不会上报。

The official demo counts page views by day and project. No analytics cookies. Self-hosted copies do not report.
