# AI 翻译助手 (Chrome Extension)

一个基于 AI 的 Chrome 浏览器翻译插件，兼容 OpenAI 协议，支持用户自定义 API Key、Base URL 和模型。

## 功能

- **划词翻译**：选中网页文字后，点击弹出的翻译按钮即可翻译
- **全页面翻译**：一键翻译整个网页内容，支持恢复原文
- **网页总结**：AI 自动提取并总结网页核心内容
- **右键菜单**：支持通过右键菜单快速使用各项功能

## 安装

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角的「开发者模式」
3. 点击「加载已解压的扩展程序」，选择本项目文件夹
4. 插件安装完成

## 配置

1. 点击浏览器工具栏中的插件图标，打开 Popup 页面
2. 点击右上角设置图标展开设置面板
3. 填写以下信息：
   - **API Key**：你的 OpenAI 兼容 API 密钥
   - **Base URL**：API 地址（如 `https://api.openai.com/v1`）
   - **模型名称**：使用的模型（如 `gpt-4o-mini`）
   - **目标语言**：翻译的目标语言（中文/英文）
   - **源语言**：原文语言（可选自动检测）
4. 点击「测试连接」验证配置
5. 点击「保存设置」保存

## 使用

- **划词翻译**：在网页中选中文字，点击选区旁出现的「译」按钮
- **全页面翻译**：在 Popup 中点击「翻译整页」，或右键页面选择「翻译整个页面」
- **网页总结**：在 Popup 中点击「总结网页」，或右键页面选择「总结网页内容」

## 技术架构

```
manifest.json          # Manifest V3 配置
├── background/        # Service Worker（API 调用、右键菜单、消息通信）
├── content/           # 内容脚本（页面交互、DOM 操作）
├── popup/             # 弹窗页面（设置配置、快捷操作）
├── icons/             # 插件图标
└── scripts/           # 辅助脚本（图标生成）
```

## 运行测试

测试脚本位于 `scripts/` 目录，API 凭据通过环境变量提供，不会写入代码或 Git 历史。

```powershell
# 设置环境变量（PowerShell）
$env:AI_TRANSLATOR_API_KEY = "你的 API Key"
$env:AI_TRANSLATOR_BASE_URL = "https://vip.fluapi.com/v1"   # 可选，默认此地址
$env:AI_TRANSLATOR_MODEL = "deepseek-v4.1-flash"             # 可选，默认此模型

# API 功能测试（连接、翻译、批量翻译、总结）
python scripts/test_api.py

# 端到端浏览器测试（需先安装 puppeteer-core，并修改脚本中的 EDGE_PATH 为本机浏览器路径）
npm install puppeteer-core --no-save
node scripts/e2e_test.js
```

## 兼容性

- Chrome / Edge / 其他基于 Chromium 的浏览器（Manifest V3）
- 兼容所有 OpenAI 协议的 API 服务
