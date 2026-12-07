# AI 翻译助手 (Chrome Extension)

一个基于 AI 的 Chrome 浏览器翻译插件，兼容 OpenAI 协议，支持用户自定义 API Key、Base URL 和模型。

## 功能

- **划词翻译**：选中网页文字后，点击弹出的翻译按钮即可翻译
- **全页面翻译**：一键翻译整个网页内容，支持恢复原文
- **网页总结**：AI 自动提取并总结网页核心内容
- **右键菜单**：支持通过右键菜单快速使用各项功能
- **多语言互译**：支持 20 种语言（中/英/日/韩/法/德/西/俄等），带国旗标识与语言搜索
- **管理面板**：集中管理配置、语言设置、翻译历史与 Token 消耗统计

### 支持的语言

简体中文、繁体中文、英语、日语、韩语、法语、德语、西班牙语、葡萄牙语、俄语、意大利语、阿拉伯语、印地语、泰语、越南语、印尼语、土耳其语、荷兰语、波兰语，以及自动检测源语言。

### 管理面板

通过 Popup 中的「打开管理面板」按钮进入，或在 `chrome://extensions/` 中点击插件的「扩展程序选项」。包含四个模块：

- **常规设置**：配置 API Key、Base URL、模型；带搜索的多语言选择器，支持一键互换
- **翻译历史**：查看最近的翻译与总结记录（最多 200 条），支持搜索、类型筛选、复制结果、删除单条和清空
- **用量统计**：展示 Token 总消耗、输入/输出明细、翻译/总结次数及最近 7 天用量图表

历史和统计数据存储在本地（`chrome.storage.local`），最大 200 条历史记录。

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
├── dashboard/         # 管理面板（设置、历史、统计）
├── docs/              # 官方宣传网站（静态页面）
├── icons/             # 插件图标
└── scripts/           # 辅助脚本（测试、图标生成）
```

## 官方宣传网站

`docs/` 目录包含一款深色科技风的静态宣传网站（Lingua AI），支持手机与电脑端响应式布局，展示产品介绍、三大核心功能、工作原理与安装指南。

本地预览：

```bash
cd docs
python -m http.server 8099
# 浏览器访问 http://localhost:8099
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
node scripts/e2e_test.js       # 核心功能测试
node scripts/dashboard_test.js # 管理面板测试
node scripts/lang_test.js      # 多语言与选择器测试
```

## 兼容性

- Chrome / Edge / 其他基于 Chromium 的浏览器（Manifest V3）
- 兼容所有 OpenAI 协议的 API 服务
