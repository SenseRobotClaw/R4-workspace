> 上游文档归档：版本、命令及设备记录保留原始语义；当前套件入口见 [DEMO](../DEMO.md)。

# 五环棋类图片资源

## 当前运行资源（0.2.0-46）

原始 image_gen 构图和下文提示词保留作为设计来源；部署使用的九张 PNG 已按 1280×720 实际显示上限缩放，并在缩放前把 Alpha 合成到对应页面背景。运行文件均为 8 位 RGB、非交错 PNG，不含透明通道：

| 资源 | 运行尺寸 | 合成背景 |
| --- | --- | --- |
| `five-rings-v2.png` | 1160×580 | `#f5f3ec` |
| `go-board-{9,13,19}-v1.png`（三张） | 360×360 | 无 Alpha RGB |
| `go-gates-v1.png` | 1180×590 | 无 Alpha RGB |
| `go-gates-two-v1.png` | 1180×590 | 无 Alpha RGB |
| `side-pieces-v1.png` | 720×1440（单格 360×360） | `#f5f3ec` |
| `side-pieces-clock-v1.png` | 176×352（单格 88×88） | `#0b1220` |
| `clock-panels-v1.png` | 1224×572 | `#0b1220` |

页面启动时预加载全部资源；固定图片节点在常驻资源池与当前页面之间移动，切换页面不重新创建图片元素。下文“透明背景”描述的是历史生成输入，不再表示当前运行文件格式。

## 蓝红立体棋钟背景（0.2.0-13）

`assets/clock-panels-v1.png`，1224×572 RGB PNG，内置 image_gen 生成后合成棋钟深色背景并缩放。
完整左右双区：左蓝、右橙红，中间斜向通道；倒角边缘、厚度、高光和柔和阴影提供立体感。
仅为背景，姓名、执方图标、时间和闪电均由页面叠加，不烘焙进图。两侧共同按棋钟区域缩放。

最终提示词（内置工具，无 CLI fallback）：

```text
Use case: stylized-concept. Asset type: production background PNG for a two-player chess clock, NOT a UI screenshot. One wide canvas, aspect ratio about 2.14:1, truly transparent outside the panels. Exactly TWO substantial three-dimensional game-clock panels side by side: LEFT vivid royal/electric BLUE, RIGHT vivid orange RED. Geometry is precise for HTML overlays: left blue panel occupies x=1% to 50% at its top edge, and x=1% to 43% at its bottom edge; right red panel occupies x=57% to 99% at its top edge, and x=50% to 99% at its bottom edge. The center is a narrow diagonal TRANSPARENT channel that leans right at the top and left at the bottom. Equal top and bottom margins 2%. The left outside edge and right outside edge are vertical. Both inner edges are parallel diagonal cuts. Rounded outer corners, continuous beveled rims around each face, visible modest extruded thickness on lower and inner edges, polished satin ceramic / anodized game-console finish, fine restrained material texture. Top-left key light, gentle bright edge highlights, rich colored face shading and soft contained shadow below the panels; convincingly dimensional but not bulky. The two large central faces must remain clean and even-toned for very large white digital time text added later in HTML; clear contrast for white player names near the upper outside corners. Keep decoration confined to the rim; no patterns in central face, no busy facets, no compartments, no raised islands. Front-facing orthographic composition, no camera perspective distortion; depth comes from bevels and material lighting. Only two panel shapes, no clock hands, numbers, text, letters, names, labels, logos, lightning bolt, chess pieces, titles, icons, buttons or other objects. No floor, no scene, no solid background; actual transparent alpha in the central diagonal gap and outside the panels. Entire forms fully visible. Premium friendly board-game appliance design with subtle realistic 3D depth.
```

## 执方立体棋子图集（0.2.0-8）

`assets/side-pieces-v1.png`，720×1440 RGB PNG，内置 image_gen 生成后合成浅色页面背景并缩放。
两列四行的正方形单元：首行红帅/蓝将，第二行黑/白围棋子（五子棋共用），第三行黑/白国王，第四行黑/白跳棋棋饼。
各执方按钮通过 CSS 图集窗口展示对应单元，不额外显示标签或卡片。布局参考 web-xiangqi 双棋子执方页，资源独立随 play-chess 发布。

最终生成提示词（内置工具，无 CLI fallback）：

```text
Use case: stylized-concept. Asset type: production sprite atlas for a board-game side selector. ONE PNG atlas on truly transparent background, portrait canvas aspect ratio exactly 1:2, laid out in exactly TWO COLUMNS and FOUR ROWS of identical SQUARE cells. Eight separate isolated premium 3D game pieces, one centered in each cell. No cell borders or dividers. Centers: x=25%,75%; y=12.5%,37.5%,62.5%,87.5%. Each piece stays completely within its square cell with generous transparent margins of at least 12% on each side, including shadow. All objects lit from upper left, clear bevels, visible depth, soft contained contact shadows, friendly refined wood/ivory game-console art. Row 1 left: round ivory wooden Chinese xiangqi marshal disc, gently tilted to show its thick rim, bold engraved RED Chinese character 帥, red concentric rim. Row 1 right: matching ivory Chinese general disc, same size and tilt, dark blue engraved Chinese character 將 and dark blue concentric rim. Character markings are intrinsic game-piece markings, must be recognizable and correct. Row 2 left: ONE glossy BLACK Go stone, broad domed smooth oval, nearly top view, clear highlight and thickness. Row 2 right: matching glossy WHITE Go stone. Row 3 left: ONE upright BLACK international chess king with unmistakable cross finial and turned sculpted base, three-quarter view; row 3 right: matching WHITE ivory chess king, equal size. Row 4 left: ONE dark brown BLACK draughts/checkers disc, shallow cylindrical stepped edge, concentric carved rings, three-quarter top view; row 4 right: matching ivory WHITE draughts disc. No boards, no hands, no pedestals, no scene, no UI panels, no captions, no labels, no digits, no logos, no watermark. Only the two Chinese characters on row-one pieces; no text anywhere else. Actual transparent alpha outside each piece; no colored background squares. Consistent scale within each pair; centered symmetrical two-column layout so every sprite can be cropped by its exact square cell in CSS.
```

## 完整 10 级楼梯底图（0.2.0-6，历史资源已移除）

历史运行资源 `assets/stairs-10-v1.png`，1180×590 RGB PNG，内置 image_gen 以九级图为编辑目标生成后合成浅色背景并缩放。
一整座连贯楼梯，三分之四视角显示踏面、立面及右侧板。按钮叠加数字与踏面焦点轮廓，移动时图片保持不变。

最终提示词（内置工具）：

```text
Use case: precise-object-edit. Edit target: the referenced complete nine-tread wooden staircase. Preserve exactly the same premium wood and ivory carved materials, one connected stair flight, 2:1 transparent canvas, full three-quarter view showing broad walkable top surfaces and continuous carved right side, rising from lower left to upper right, generous perspective depth and restrained soft shadows. Change the count from nine to EXACTLY TEN (10) walkable stair treads including the topmost landing. Add one full tread and riser and distribute all TEN evenly over the same overall bounding box. Keep the lower-left starting point and upper-right ending point and the same overall angle and scale. Ten distinct flat tread surfaces, each broad and clean for a difficulty digit to be overlaid later. This is a single coherent staircase, not separated columns. No digits, letters, captions, UI, labels, icons, focus marks, background or floor; preserve genuine transparency outside the stairs.
```

## 完整 9 级楼梯底图（0.2.0-6，历史资源已移除）

历史运行资源 `assets/stairs-9-v1.png`，1180×590 RGB PNG，内置 image_gen 生成后合成浅色背景并缩放。
一整座连贯楼梯，三分之四视角显示踏面、立面及右侧板。按钮叠加数字与踏面焦点轮廓，移动时图片保持不变。

最终提示词（内置工具）：

```text
Use case: stylized-concept. Asset type: one complete staircase illustration for a game difficulty selector, transparent PNG, wide 2:1 canvas. Create a SINGLE CONNECTED FLIGHT OF EXACTLY NINE (9) wooden stairs, not nine separate blocks, not a bar chart, not modular tiles. The whole flight rises diagonally from the lower LEFT to the upper RIGHT. Three-quarter isometric view, camera sees the full broad horizontal tread surfaces, vertical risers, and the substantial continuous right side stringer, with clear perspective depth. The tread depth recedes gently toward upper right, a lateral lean/rotation of about 15 degrees, all nine treads remain separately readable. Warm honey carved wood with pale ivory trim, bevels, ambient occlusion in each riser, directional soft light and cast contact shadows. Premium board-game illustration matching warm wood / ivory / jade art. A single continuous staircase silhouette, no rectangular columns of different heights standing next to each other. Geometry for UI hot spots: reserve about 6% margin around the art; the nine visible usable tread centers progress evenly at x=12%,21.5%,31%,40.5%,50%,59.5%,69%,78.5%,88%, and y=77%,71%,65%,59%,53%,47%,41%,35%,29% of whole canvas. Broad flat treads to overlay one large difficulty digit per tread later; leave the tread centers plain. Each tread's front edge slopes slightly upward toward the right, like a gently skewed parallelogram, same perspective on all steps. Entire staircase fully visible, no cropping, pure transparent background outside the wooden structure and its subtle shadow. No numbers, text, labels, UI, focus indicators, banners, floor, scenery or extra objects. Count exactly NINE walkable tread surfaces, the topmost landing counts as tread nine.
```

## 棋力台阶资源（0.2.0-5）

历史资源 `docs/assets/stair-step-v1.png`（不再部署）：1536×1024 RGBA，透明背景，内置 image_gen 生成的单级木质台阶。
页面按插件公告的等级数量重复此资源，形成底部齐平、从左到右升高的台阶；等级数字由 HTML 绘制。
图片只作材质，按钮热区、焦点与选中态由 CSS 实现；不把固定九级或十级烘焙进图片。

最终生成提示词（内置工具，无 CLI fallback）：

```text
Use case: stylized-concept. Asset type: reusable modular stair tread PNG for a board game difficulty selection UI. Create ONE single broad low rectangular wooden stair step block, isolated on a genuinely transparent background, wide aspect ratio about 3:2. Almost frontal orthographic view, only a narrow top face visible and a shallow right side face, the front face is broad and clean with a large blank center to overlay a level number in HTML. Warm honey wood, restrained grain, rounded beveled edges, soft 3D extrusion, subtle cream highlight on upper lip and soft contact shadow underneath. This is one reusable stair unit, NOT a staircase composition. No text, no digits, no arrows, no icons, no other objects, no floor or backdrop. Entire block fully visible with small transparent margins, consistent with refined carved wood/jade/ivory board game selector artwork. The front face should occupy most of the image width and height so a large level label is readable.
```

用途：对弈游戏首页；一张五环立体插画配合五个真实 HTML 按钮，焦点由页面绘制，棋种名称仅作无障碍标识。
生成方式：内置 image_gen 工具；未使用 CLI/API fallback，未使用代码绘制替代生成图片。
项目运行资源：`assets/five-rings-v2.png`，1160×580、RGB PNG、浅色页面背景。历史源图：`docs/assets/five-rings-v1.png`。
原始生成文件保留于 Codex generated_images 目录；项目消费工作区内的副本，不依赖该外部路径。

上排从左到右：中国象棋、围棋、五子棋；下排从左到右：国际象棋、国际跳棋。
当前资源为 `assets/five-rings-v2.png`，以 v1 为编辑目标，保留环的位置和材质；运行版已合成页面背景，不含 Alpha。
棋盘与棋子铺满每个圆环内部，不再留下文字区域，不显示棋种标签。v1 移至 docs/assets 作为历史源图，不入运行包。
按键使用可见按钮的几何位置选取对应方向最近焦点；返回首页还原之前选择的棋种。
图片本身不带标题、提示或按钮标签；棋子上的自然雕刻属于插画内容。

## v2 最终编辑提示词原文（内置 image_gen）

```text
Use case: precise-object-edit. Asset type: production transparent PNG for a five-game selector. Edit target: the referenced five-ring illustration. Preserve its exact overall 2:1 canvas, five circular rim positions and sizes, upper row three circles and lower row two, warm carved wood / jade / ivory materials, subtle sculpted 3D depth and transparent background outside the rings. CHANGE ALL FIVE INTERIORS: remove the empty lower-half label spaces entirely. Each entire circular interior must now be filled edge-to-edge with a continuous appropriate game board and large clearly recognizable pieces distributed across the full circle, including the bottom half. No empty label shelves or blank semicircles. Upper left: Chinese xiangqi wooden grid board fills circle, large red and black Chinese round pieces across the board, recognizable engraved 帥 將 車 馬 炮 characters on the pieces (these are game-piece markings, not labels). Upper middle: Go wooden intersection grid fills whole circle, a scattered tactical cluster of many black and white smooth stones across the entire board, clearly different from gomoku. Upper right: Gomoku wooden intersection grid fills whole circle, FIVE BLACK STONES IN ONE STRAIGHT DIAGONAL LINE prominently across the circle and a few white stones offset elsewhere; all five winning stones black, never alternating colors. Lower left: international chess checkerboard fills whole circle, large ivory knight, dark king, rook and pawns occupying full interior height with recognizable chess silhouettes. Lower right: international draughts checkerboard fills whole circle, flat dark and ivory draughts discs and two stacked crowned kings across full interior. Keep rim centers aligned to original precisely: top x20%,49.5%,79.2%, y31.5%; bottom x35.5%,63.4%, y70.5%. Each outer ring diameter about29% of canvas width. Boards and pieces stay within their respective rims; adjacent boards do not overlap. No captions, game-name labels, UI text, title, watermark or focus indicator. Transparency only outside rings, circular interiors fully filled. Premium soft dimensional illustration, legible game identity at small display size.
```

## v1 历史生成提示词原文

```text
Use case: stylized-concept. Asset type: production PNG art for an offline Chinese board-game selector, not a whole UI mockup. Create ONE wide composition on a truly transparent background, aspect ratio about 2:1. Exactly FIVE large gently interlocking circular sculpted rings, arranged as three circles across the upper row and two circles centered between them on the lower row, a balanced five-ring pattern. Orthographic nearly frontal view, circles remain circular. All five rings equally sized, carefully spaced so interiors remain clearly distinct and selectable. Composition geometry: approximate circle centers at (20%,35%), (50%,35%), (80%,35%), (35%,68%), (65%,68%); generous transparent outer margins. Each ring encloses a small premium 3D board-game vignette in the UPPER HALF of its interior, leaving the LOWER HALF clean for a Chinese label added later in HTML. Upper left ring: Chinese xiangqi, warm carved wooden round discs, red and black etched geometric markings, small Chinese board detail. Upper middle: Go, glossy black and white rounded stones on a small wood grid. Upper right: Gomoku, a clear line of five alternating-looking black/white stones on wood grid, visually distinct from Go. Lower left: international chess, ivory knight and dark king on a tiny chessboard. Lower right: international draughts/checkers, round stacked dark and light checkers on a tiny checkerboard. Consistent elegant warm ivory, jade green and wood material family; each ring may have a subtle distinct accent. Rounded beveled ring rims with modest extrusion, ceramic or polished painted wood, restrained highlights, ambient occlusion and soft contact shadows around and within each ring. Friendly refined game-console art, subtle depth, crisp readable silhouettes at 1280x720, no photoreal clutter. Do not add any text, letters, titles, logos, watermarks, interface panels, buttons, arrows or instruction labels. No extra rings or extra vignettes. Transparent background is essential.
```
