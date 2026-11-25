# App 验证与升级校验

## 单一事实源

| 事实 | 正本 | 其他文档如何引用 |
| --- | --- | --- |
| 当前可交付 App 版本与权限 | app.json | README/设计不复制“当前版本”；链接清单 |
| 当前验证版本、包路径、摘要、实际测试数和结果 | docs/validation-summary.json | 验收记录引用摘要；不能把旧版本验收标成新版本通过 |
| 旧版本验证数据 | docs/validation-history/ 与 validation.md | 只追加/归档，不与当前测试数强行比较 |
| 行为机制与限制 | docs/design.md、AGENTS.md 首屏限制 | 行为变化才修改，不因包版本变化重写 |
| 版本变化原因 | CHANGELOG.md | 按版本记录新增、修正和已知失败版本 |
| 错误与按键命名 | errors.md、example-error-codes.md、keys.md | 使用原文与标准逻辑键，不重新发明别名 |

版本和摘要在历史记录/CHANGELOG 中用于标识历史事件，不是第二份“当前版本”。保留既有历史原文；纠正历史误述用带日期的新记录，不偷偷改成通过。

## 升级时检查

1. 只在运行交付内容改变时按发布规则更新 app.json；纯文档修订不硬升 App 版本。
2. 行为变化时修改需求和设计，特别核对资源生命周期、同页能否重复及失败后状态。
3. 在 CHANGELOG 记录版本变化原因及已知缺陷，不把对话当唯一历史。
4. 归档上一份验证摘要；新摘要先记录事实，未做真机就写未验证，不沿用旧结论。
5. 生成新包，填写相对 App 根目录的 artifact.path 与 artifact.sha256、实际测试数及验证证据。
6. 只追加 validation.md，记录日期、验证版本、对应摘要、结论及未验证项。
7. 在工作区运行 `./r4 verify-docs apps/my-app`；另按已有授权完成必要设备验证。

## verify-docs 的范围

命令只发现 tests/ 下的 *.test.cjs、*.test.mjs 和 *.test.js；自定义 npm 测试命令另按项目要求执行。命令运行本 App 的 Node 测试，比较实际 TAP 总数与当前摘要；检查交付 HTML 的脚本都在 include 中、版本声明、IPK 摘要及包内文件与本次运行内容一致。构建型 App 要先生产构建。历史记录不被强制更新为当前版本或当前测试数。设备检查失败先区分 App 行为与脚本断言，见 [APP-007](../knowledge/app-runtime.md#app-007)。

Markdown 中显式的本地 IPK 链接和 SHA-256 声明也必须与当前摘要一致。历史 validation.md 的旧包引用不强制与当前包对齐；完整旧包留存另按发行归档核对，校验不宣称历史包都仍可取得。

错误码请使用代码样式；单词码（如 BUSY/TIMEOUT/INTERNAL）也会核对，不能拼成 BUSYY。API、IPK 等明确的技术缩写不当作错误码；常见领域缩写（R4、LED、GPIO、IMU、ADC 等）维护在 `kit/tools/verify_docs.py` 的 `NON_ERROR_TERMS`，新增类别时同步补充，未知大写标识仍按错误码核对。逻辑键用“逻辑键 `Enter`”形式。需要显式登记机器可核对的引用时，可在 Markdown 使用：

```text
<!-- r4-docs:errors BUSY INVALID_ARGUMENT -->
<!-- r4-docs:keys Enter Home Back Escape Backspace -->
```

App 的 AGENTS.md 应保留实际使用的 errors/keys 清单，让文档有受检落点；版本和测试数仍从 app.json、当前摘要及实际 TAP 核对，无需为触发检查而在 README 重复声明。校验器核对这些引用与附录。普通散文的语义不能被全面自动识别；校验通过也不证明新真机效果。还没有验证摘要的 App 会输出 validation:not-recorded，不伪造验收。CI 只执行明确列出的本机 smoke 命令，不执行文档里的任意 shell，更不自动执行设备键注入或运动。

当前摘要至少含 appId、appVersion、localRegressionTests，以及 artifact 的 path、sha256。artifact.path 相对于 App 根目录，包必须位于工作区或 App 内。重新 clone 后 output 默认不在 Git 中，需构建或取得对应包再做带摘要校验；缺少包会明确失败，不静默跳过。
