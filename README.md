# RemoteWebPlus

一套面向手机、平板和电脑的远程桌面与 SSH 终端交互界面，使用 Vue 3、TypeScript 和 xterm.js 构建。可以直接在浏览器里试用，也可以把手势识别、输入法适配和会话管理接到自己的远程服务。

**[GitHub Pages 演示](https://danvei233.github.io/RemoteWebPlus/)**　·　**[备用演示（ChatGPT Sites）](https://winremote-native-ime.knobbymarigold128.chatgpt.site/)**　·　[使用与集成指南](docs/guide.md)

两个站点都使用虚构数据，打开即可体验。若一个站点加载缓慢，可以切换到另一个。设备设置保存在各自站点的浏览器存储中，互不共享。

| 直接进入 | GitHub Pages | ChatGPT Sites |
| --- | --- | --- |
| 管理连接 | [设备列表](https://danvei233.github.io/RemoteWebPlus/?view=devices) | [设备列表](https://winremote-native-ime.knobbymarigold128.chatgpt.site/?view=devices) |
| 体验终端 | [SSH 演示](https://danvei233.github.io/RemoteWebPlus/?view=ssh) | [SSH 演示](https://winremote-native-ime.knobbymarigold128.chatgpt.site/?view=ssh) |

![手机界面，从左至右为设备管理、Windows 文件列表及功能键、SSH 终端及扩展按键](docs/images/preview.jpg)

## 先试三个操作

- **框选文件**　打开 Windows 演示。把指针移到文件列表空白处，快速点两下，第二下按住往上拖。用实体鼠标时直接按住左键拖动。
- **收起控制栏**　从顶部任一按钮向上滑，控制栏会收成一条细横线。轻点或下滑展开，左右拖动中间按钮可以移位。
- **终端补全**　在 SSH 演示中输入 `cat R`，按快捷栏里的 Tab 补全文件名，再按回车。双指捏合或 Ctrl 加滚轮可以调整字号。

## 当前能连接什么

| 场景 | 实现范围 |
| --- | --- |
| 在线演示 | Windows 文件和 Linux 命令都在浏览器内模拟。无需登录，不会连接真实主机。 |
| 本机 SSH | 可选的 Node.js 网关通过 ssh2 连接一台预先配置的主机，支持 PTY、终端尺寸同步和主机密钥指纹校验。 |
| 接入 RDP / VNC | 提供显示、键鼠、文本和滚轮事件，以及缩放和平移后的坐标映射。需自行接入协议传输、认证和远端画面。 |

## 设备与输入

每台设备可以独立保存操作模式、显示缩放、剪贴板偏好或终端字号。点击设备卡片或会话缩略图上的「编辑」即可修改。设置只保存在当前浏览器中。

![Windows 输入与显示选项、两台设备的会话切换器、终端字号调整](docs/images/settings.jpg)

- **Windows**　支持直接触控、相对指针、双指滚动及缩放。手机使用系统输入法，横向快捷栏可以切换功能键和数字键。电脑默认使用系统鼠标。
- **SSH**　支持多个标签、快捷键、命令历史和常用目录。切换扩展按键时保留快捷栏的滚动位置。
- **全屏**　轻触加载页可请求全屏。网页会根据浏览器提供的安全区和可视视口调整布局，实际行为取决于设备与浏览器。

## 本地运行

推荐使用 Node.js 24 和 npm。在项目根目录执行以下命令，打开 Vite 输出的本地地址。

```sh
npm ci
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行输入、视口、连接及 SSH 测试。SSH 测试使用临时密钥和本地回环服务。 |
| `npm run build` | 执行类型检查并构建静态站点到 `dist/`。 |
| `npm run ssh:local` | 在构建完成且配置 SSH 环境变量后启动本机网关。 |

## 发布静态演示

本仓库使用 [GitHub Actions](.github/workflows/pages.yml) 测试、构建并发布 `dist/`，仅修改文档时会跳过自动部署。要在自己的仓库使用，先在 **Settings → Pages → Source** 选择 **GitHub Actions**，再到 **Actions → Publish RemoteWebPlus demo** 手动运行一次。也可以将本地生成的 `dist/` 部署到其他静态站点。

静态站点不运行 SSH 网关。要连接自己的 SSH 主机，请阅读[本机 SSH 网关配置](docs/guide.md#本机-ssh-网关)。私钥保存在项目目录外，请勿提交真实连接配置、分享网关启动链接或把单用户网关暴露到公网。

## 在自己的项目里使用

从 [Session.vue](src/components/Session.vue) 的 `remote` 事件或应用转发的 `remote-input` 事件中选一种作为输入源。事件类型见 [RemoteInput](src/lib/session.ts)。例如，下面的代码可以用来检查拖动时左键是否持续按下。

```ts
import type { RemoteInput } from './src/lib/session'

window.addEventListener('remote-input', (event) => {
  const input = (event as CustomEvent<RemoteInput & { deviceId: string }>).detail
  if (input.type === 'pointer' && input.action === 'move' && (input.buttons & 1)) {
    console.debug('drag', input.x, input.y)
  }
})
```

将 [Desktop.vue](src/components/Desktop.vue) 替换为自己的画布或视频层，保留外层坐标变换。详见[远程桌面接入说明](docs/guide.md#对接已有远程桌面)。

## 许可与致谢

项目代码采用 [MIT License](LICENSE)。交互参考 [Microsoft Windows App 的触摸手势](https://learn.microsoft.com/en-us/windows-app/input-keyboard-mouse-touch-pen?tabs=android)。本项目为独立开发，与 Microsoft 无隶属关系。第三方组件、图标和商标见[第三方声明](THIRD_PARTY_NOTICES.md)。
