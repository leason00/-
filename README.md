# 快速跳转

一个 [uTools](https://u.tools/) 插件，通过关键词快速跳转到预设的网址链接，支持拼音搜索和动态参数替换。

## 功能特性

- **关键词跳转** — 输入名称、URL 或标签的关键词，快速定位并打开对应链接
- **拼音搜索** — 支持中文拼音首字母和全拼匹配，如输入 `ks` 即可匹配「快手」
- **主搜索框推送** — 输入 `/` 或 `、` 前缀直接在 uTools 主搜索框展示匹配结果
- **动态参数** — URL 中使用 `{query}` 占位符，跳转时输入参数动态替换，适合带查询条件的链接
- **配置管理** — 可视化管理名称-地址映射，支持编辑、删除、搜索
- **批量导入/导出** — JSON 格式一键导入导出，方便备份与迁移

## 触发方式

| 关键词 / 匹配规则 | 功能 |
|---|---|
| `链接跳转` `跳转` `快开` `jump` | 进入链接搜索页面 |
| `配置跳转` `管理链接跳转` | 进入配置管理页面 |
| `/关键词` 或 `、关键词`（正则匹配） | 主搜索框直接推送匹配结果 |
| `https://...`（URL 正则匹配） | 自动填充到配置页的地址输入框 |

## 动态参数用法

在 URL 中插入 `{query}` 占位符，跳转时会提示输入替换值：

```
https://grafana.example.com/d/abc?var-host={query}
```

输入 `web-01` 后实际打开：
```
https://grafana.example.com/d/abc?var-host=web-01
```

## 项目结构

```
├── public/
│   ├── logo.png                 # 插件图标
│   ├── plugin.json              # uTools 插件配置
│   └── preload/
│       ├── services.js          # preload 脚本（Node.js 环境，提供文件读写和搜索能力）
│       └── package.json
├── src/
│   ├── main.jsx                 # 入口
│   ├── main.css                 # 全局样式
│   ├── App.jsx                  # 路由分发（jump / manage）
│   ├── Jump/index.jsx           # 跳转搜索页
│   ├── Manage/index.jsx         # 配置管理页
│   ├── Hello/index.jsx          # 调试入口（显示进入参数）
│   ├── Read/index.jsx           # 文件读取（辅助）
│   ├── Write/index.jsx          # 文件写入（辅助）
│   └── utils/pinyinMatch.js     # 拼音匹配工具
├── index.html
├── vite.config.js
└── package.json
```

## 开发

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建
npm run build
```

开发时在 uTools 开发者工具中将插件目录指向本项目，`plugin.json` 中 `development.main` 已配置为 `http://localhost:5173`。

## 数据存储

所有映射配置存储在 uTools 的 `dbStorage` 中，key 为 `jump_url_mappings`，格式：

```json
[
  {
    "name": "Grafana",
    "url": "https://grafana.example.com",
    "tags": ["监控", "大盘"],
    "createdAt": 1714368000000
  }
]
```

## 技术栈

- **React 19** + **Vite 6**
- **pinyin-pro** — 中文拼音转换
- **utools-api-types** — uTools API 类型定义