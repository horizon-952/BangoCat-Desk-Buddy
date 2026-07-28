# BangoCat Desk Buddy

一个基于 BongoCat 修改的个人桌面宠物版本。宠物会响应键盘、鼠标和手柄操作，并加入工作提醒、快速记录、番茄钟及桌面停靠等功能。

当前版本：`1.3.0`

> 本项目不是从零开发，也不是原版 BongoCat 的官方发行版。
>
> 本项目基于 [ayangweb/BongoCat](https://github.com/ayangweb/BongoCat) 的源码进行修改和扩展。原项目作者为 [ayangweb](https://github.com/ayangweb)，原始源码采用 MIT License。本仓库保留原项目的版权声明和 [LICENSE](./LICENSE)。

## 源码来源

本项目使用并保留了 BongoCat 的主要基础能力，包括：

- Tauri 2、Vue 3、Pinia 和 Live2D/Pixi 应用架构。
- 键盘、鼠标及手柄输入监听。
- 宠物动作与按键贴图显示。
- Live2D 模型加载、切换和自定义模型导入。
- 托盘菜单、右键菜单、开机自启动和窗口置顶等基础设置。
- Windows、macOS 和 Linux 的跨平台工程结构。

上游项目自身也受到 [MMmmmoko/Bongo-Cat-Mver](https://github.com/MMmmmoko/Bongo-Cat-Mver) 的启发。相关原创设计、基础代码和资源的权利归各自作者所有。

## 本定制版新增内容

相对于下载的原版 `ayangweb/BongoCat`，当前仓库主要增加和调整了以下内容：

### 工作提醒

- 新增工作提醒管理，可设置单次、每天或工作日重复。
- 新增独立提醒弹窗，显示在宠物旁边或上方，避免遮挡宠物面部。
- 提醒支持“10 分钟后”暂缓和“完成”操作。
- 系统通知不可用时，仍可通过应用内独立窗口显示提醒。

### 快速记录

- 新增紧凑的快速记录窗口，可快速写下待办并生成提醒。
- 支持常用延迟时间和自定义提醒时间。
- Windows 下可使用 `Ctrl+Alt+R` 打开快速记录。

### 番茄钟

- 新增可自定义专注时长和休息时长的番茄钟。
- 支持开始、暂停、重置和跳过休息。
- 进入休息阶段后，宠物会趴下，并定时播放伸懒腰动作。

### 窗口与桌面交互

- 新增桌面边缘停靠，可自动吸附或固定到左、右、上、下边缘。
- 宠物窗口尺寸改为 `10%` 至 `500%` 连续调节。
- 不透明度改为 `10%` 至 `100%` 连续调节。
- 右键菜单增加尺寸、透明度及桌面停靠的快捷控制。

### 键鼠显示调整

- 调整键盘和鼠标的显示方向，使其符合宠物视角。
- 按下键盘按键时，会在对应按键位置显示按压反馈。
- 鼠标点击和移动会驱动对应手部动作。
- 调整宠物头部、身体、手臂及键鼠区域的视觉衔接和遮挡关系。

### 稳定性与验证

- 为提醒计划和番茄钟逻辑增加自动化测试。
- 增加多窗口原生应用 QA，覆盖宠物渲染、按键反馈、提醒弹窗、快速记录、番茄钟、连续缩放及桌面停靠。

## 当前未包含

以下功能仍处于规划状态，尚未加入当前 `1.3.0`：

- C 盘缓存扫描与选择性清理。
- 从右键菜单查看并关闭第三方运行软件。
- 清理时宠物手持刷子和扬尘的动画。

## 本地开发

需要先安装：

- Node.js 20 或更高版本。
- pnpm。
- Rust 稳定版工具链。
- [Tauri 2 对应平台依赖](https://v2.tauri.app/start/prerequisites/)。

安装依赖并启动开发环境：

```bash
pnpm install
pnpm tauri dev
```

运行检查：

```bash
pnpm test
pnpm typecheck
pnpm build
```

构建桌面安装包：

```bash
pnpm tauri build
```

## 许可证与署名

本项目遵循仓库中的 [MIT License](./LICENSE)。分发或修改本项目时，请继续保留原许可证和原作者版权声明。

- 上游源码：[ayangweb/BongoCat](https://github.com/ayangweb/BongoCat)
- 上游作者：[ayangweb](https://github.com/ayangweb)
- 本定制仓库：[horizon-952/BangoCat-Desk-Buddy](https://github.com/horizon-952/BangoCat-Desk-Buddy)
- 定制内容维护者：[horizon-952](https://github.com/horizon-952)

感谢 BongoCat 及 Bongo-Cat-Mver 的作者和贡献者提供基础源码、模型格式与设计思路。
