# GARGANTUA — 卡冈图雅黑洞实时引力透镜模拟

<p align="center">
  <strong>Real-time Interactive Relativistic Black Hole Simulation in Three.js &amp; GLSL</strong><br />
  基于 Three.js 与自定义 GLSL 光线追踪的《星际穿越》卡冈图雅黑洞实时交互模拟
</p>

<p align="center">
  <a href="#简体中文">简体中文</a> · <a href="#english">English</a>
</p>

---

<a id="简体中文"></a>

## 简体中文

### 项目简介

**GARGANTUA** 是一个运行在浏览器中的实时广义相对论黑洞可视化项目，灵感源自电影《星际穿越》（*Interstellar*）中的超大质量黑洞卡冈图雅。项目使用 Three.js 与自定义 GLSL 片元着色器实时追踪弯曲时空中的光线轨迹，并结合 HDR 辉光与 IMAX 风格电影后处理管线，呈现引力透镜、光子环、多普勒相对论增亮以及体积吸积盘等物理与视觉效果。

### 核心特性

- **广义相对论光线追踪**：采用辛蛙跳法（Symplectic Leapfrog）对零测地线进行自适应步长积分，实时渲染事件视界阴影、光子球附近的锐利光子环（Photon Ring），以及受引力弯曲的背景银河与双层星空。
- **体积吸积盘模拟**：基于 256×256 无缝循环噪声纹理加速 FBM 采样，模拟开普勒差动剪切、同心等离子体丝状结构、黑体辐射色阶、引力红移，以及高速旋转产生的多普勒相对论增亮（一侧炽白、一侧暗红）。
- **IMAX 电影级后处理**：基于 Three.js `EffectComposer` 构建 HDR 渲染管线，集成 `UnrealBloomPass` 辉光、水平变形镜头光晕（Anamorphic Flare）、ACES Filmic 色调映射、光学暗角与 70mm 胶片颗粒。
- **交互控制与实时遥测**：
  - **机位预设**：一键平滑切换「经典视角」「边缘凌日」「极轴俯瞰」「视界深渊」四种构图。
  - **物理与视觉调节**：实时调整吸积盘转速、多普勒相对论增亮、引力透镜曲率、吸积盘亮度与规模、IMAX 辉光与变形光晕。
  - **遥测 HUD**：实时显示距奇点距离（$R_s$）、引力时间膨胀倍率与观测倾角，支持一键隐藏界面（快捷键 `H`）进入纯净观影模式。
- **自适应性能缩放**：自动检测软件 WebGL 渲染器，并在低帧率时动态下调渲染倍率与光线步进上限，兼顾画质与流畅度。

### 技术栈

- [Three.js](https://threejs.org/) (`^0.174.0`)
- [Vite](https://vite.dev/) (`^6.2.0`)
- WebGL / GLSL 自定义着色器（`blackhole.glsl.js`、`cinematic.glsl.js`）

### 快速开始

确保本地已安装 Node.js（建议 18+）。

```bash
# 克隆仓库
git clone https://github.com/SolitaryMist/GargantuaBlackHole.git
cd GargantuaBlackHole

# 安装依赖
npm install

# 启动开发服务器（默认端口 5173）
npm run dev

# 构建生产版本
npm run build

# 预览生产构建
npm run preview
```

### 交互说明

| 操作 | 功能 |
| --- | --- |
| 鼠标左键拖拽 / 单指滑动 | 围绕黑洞旋转视角 |
| 鼠标滚轮 / 双指缩放 | 缩放距事件视界的距离 |
| 快捷键 `H` | 隐藏 / 显示 HUD 界面（纯净观影模式） |
| 顶部「巡航」按钮 | 开启 / 关闭自动环绕巡航 |
| 顶部「参数」按钮 | 展开 / 收起右侧物理参数与机位面板 |

### 项目结构

```text
GargantuaBlackHole/
├── index.html                    # 页面入口与 HUD 界面结构
├── package.json                  # 项目依赖与脚本配置
└── src/
    ├── main.js                   # Three.js 场景、后处理管线、交互与自适应渲染逻辑
    ├── style.css                 # 极简深空 HUD 样式与移动端适配
    └── shaders/
        ├── blackhole.glsl.js     # 相对论测地线光线追踪、体积吸积盘与背景星空着色器
        └── cinematic.glsl.js     # 变形镜头光晕、ACES 色调映射、暗角与胶片颗粒后处理
```

---

<a id="english"></a>

## English

### Overview

**GARGANTUA** is a real-time interactive black hole simulation built with Three.js and custom GLSL shaders, inspired by Gargantua from *Interstellar*. It traces null geodesics in curved spacetime on the GPU to render gravitational lensing, the photon ring, a volumetric accretion disk with relativistic Doppler beaming, and an IMAX-inspired cinematic post-processing pipeline directly in the browser.

### Key Features

- **Relativistic Geodesic Raytracing**: Adaptive-step Symplectic Leapfrog integration renders the event horizon shadow, razor-sharp photon ring caustic glints, and a gravitationally lensed Milky Way band with a two-layer starfield.
- **Volumetric Accretion Disk**: Hardware-filtered 256×256 tileable noise FBM drives Keplerian differential shear, incandescent concentric plasma filaments, blackbody color ramp, gravitational redshift, and relativistic Doppler beaming.
- **IMAX Cinematic Post-Processing**: HDR `EffectComposer` pipeline combining `UnrealBloomPass`, horizontal anamorphic lens flare streaks, ACES Filmic tone mapping, optical vignette, and subtle 70mm film grain.
- **Interactive Controls & Live Telemetry**:
  - **Camera Presets**: Smoothly transition between *Classic*, *Edge-on*, *Polar*, and *Close-up* views.
  - **Real-time Sliders**: Tune disk spin speed, Doppler beaming, gravitational lensing curvature, disk intensity, and IMAX bloom/flare strength.
  - **Telemetry HUD**: Live readout of distance in Schwarzschild radii ($R_s$), gravitational time dilation, and viewing inclination, plus a clean cinema mode toggled with `H`.
- **Adaptive Performance Scaling**: Detects software WebGL renderers and dynamically adjusts pixel ratio and raymarch step count when frame times spike.

### Tech Stack

- [Three.js](https://threejs.org/) (`^0.174.0`)
- [Vite](https://vite.dev/) (`^6.2.0`)
- Custom WebGL / GLSL Shaders (`blackhole.glsl.js`, `cinematic.glsl.js`)

### Getting Started

Requires Node.js (18+ recommended).

```bash
# Clone the repository
git clone https://github.com/SolitaryMist/GargantuaBlackHole.git
cd GargantuaBlackHole

# Install dependencies
npm install

# Start the development server (port 5173)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

### Controls

| Input | Action |
| --- | --- |
| Drag (Mouse / Touch) | Orbit camera around the black hole |
| Scroll / Pinch | Zoom distance from the event horizon |
| Key `H` | Toggle clean cinema view (hide/show HUD) |
| Auto-Orbit button (`巡航`) | Toggle automatic orbital camera cruise |
| Controls button (`参数`) | Expand / collapse the physics & presets drawer |

### Project Structure

```text
GargantuaBlackHole/
├── index.html                    # Entry HTML & HUD layout
├── package.json                  # Dependencies & Vite scripts
└── src/
    ├── main.js                   # Three.js setup, post-processing, UI controls & adaptive scaling
    ├── style.css                 # HUD styling & responsive layout
    └── shaders/
        ├── blackhole.glsl.js     # Null geodesic raytracing, accretion disk & lensed cosmos shader
        └── cinematic.glsl.js     # Anamorphic flare, ACES tone mapping, vignette & film grain pass
```
