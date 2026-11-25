# Hello Robot

通过公共 SDK 读取 `device.getCapabilities()` 和 `arm.getStatus()`。用户操作后，App 才发出一次 `arm.home()`。缺少公告能力、权限或可用状态时，页面显示发生问题的阶段。

从工作区根目录执行：

```sh
./r4 app init apps/hello-robot --template js --example hello-robot
./r4 simulate apps/hello-robot
```

打开回环地址。在 `sim` 模式下点击「执行回零」，应看到「回零完成」。动作超时或完成状态不明确时，页面提示复核并保持按钮禁用。真机模式需要单独按[设备交付流程](../../../materials/pilot/README.md)核对目标和权限。
