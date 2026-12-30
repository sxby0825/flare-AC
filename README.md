# Flare-AC

**Flare-AC**（Flare App Categories）是基于 [soulteary/flare](https://github.com/soulteary/flare) 0.7.0 的增强版自托管导航页。在完全兼容原版配置与数据的前提下，新增应用分类、悬停预览、批量管理与图标增强等能力。

[![Docker Image](https://img.shields.io/badge/Docker%20Hub-1097228498%2Fflare--appcat-2496ED?logo=docker&logoColor=white)](https://hub.docker.com/r/1097228498/flare-appcat)
![Version](https://img.shields.io/badge/version-1.0.3-blue)
![License](https://img.shields.io/badge/license-AGPL--3.0-green)

---

## 功能特性

### 应用分类
- `apps.yml` 支持 `categories`，应用通过 `category` 归入分类；未分类的应用统一归入“未分类”。
- 四种显示方式，可在 **设置 › 导航布局 › 应用分类显示** 中切换：

  | 模式 | 说明 |
  | --- | --- |
  | 关闭 | 默认，与原版一致 |
  | 分组显示 | 每个分类一组，带标题与数量 |
  | 分类切换 | 顶部分类按钮，纯 CSS 实现 |
  | 折叠分组 | 分组可展开 / 收起 |

- 支持私有分类（仅登录可见）；搜索时自动展开全部结果。

### 应用悬停预览
- 鼠标悬停时完整显示应用名称与描述，不再被省略号截断，且不影响周围布局。
- 可在设置中关闭；触屏设备自动停用。

### 内容管理
- **列表**：位置统一显示为“应用区 · 分类”“书签区 · 分类”，私有条目带标记；位置筛选按区域分组。
- **批量编辑**：
  - “位置”列可直接选择应用分类或书签分类；
  - “私有”列逐行设置访问权限；
  - 对多行一次性“移动到…”或“设为私有 / 公开”；
  - 粘贴“应用区 · 分类名”时，不存在的分类会自动创建。

### 导入与导出
- YAML / HTML 导出均保留应用分类。
- 导入时自动创建或匹配同名分类，支持仅导入分类、导入空分类。
- “忽略最外层文件夹”仅在所有条目共享同一根目录时生效，导入 Flare 自身导出的文件不会丢失分类。
- 应用按 URL 判断重复；选择“更新”时会同步分类。

### 图标
- 支持图标名称或 `http(s)` 图片地址；外链图片按比例显示，加载失败时显示与主题一致的占位图标。
- 编辑器会提示无效地址、HTTPS 页面中的 http 图片及无法加载的图片。
- 可选 Yandex / DuckDuckGo / Google / favicon.im 为无图标条目自动获取网站图标；私有条目、IP 地址与内网域名不会发送给公共服务。

### 主题适配
新增界面全部使用 Flare 主题样式令牌（`--flare-*`），随内置主题、自定义颜色与主题文件同步变化，并支持“减少动态效果”。

---

## 快速开始

### Docker Compose（推荐）

```bash
mkdir flare && cd flare
curl -fsSLO https://raw.githubusercontent.com/sxby0825/flare-AC/refs/heads/main/docker-compose.yml
curl -fsSL  https://raw.githubusercontent.com/sxby0825/flare-AC/refs/heads/main/.env.example -o .env
vi .env                 # 设置 FLARE_PASS
docker compose up -d
```

访问 `http://服务器IP:5005`。

### Docker

```bash
docker run -d --name flare --restart unless-stopped \
  -p 5005:5005 -v $(pwd)/app:/app \
  -e FLARE_USER=flare -e FLARE_PASS=你的密码 \
  1097228498/flare-appcat:latest
```

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `FLARE_TAG` | `latest` | 镜像标签，可固定为 `v1.0.3` |
| `FLARE_PORT` | `5005` | 宿主机端口 |
| `FLARE_USER` | `flare` | 登录用户名 |
| `FLARE_PASS` | —（必填） | 登录密码 |
| `FLARE_GUIDE` | `1` | 是否显示向导页 |

从原版迁移、升级、回滚与多架构构建，请参阅 [Docker 部署文档](docs/docker.md)。

---

## 配置示例

```yaml
# app/apps.yml
categories:
  - id: network
    title: 网络工具
  - id: system
    title: 系统优化
links:
  - name: NETworkManager
    link: https://github.com/BornToBeRoot/NETworkManager
    icon: routernetwork
    desc: 一个强大的开源工具，用于管理网络和排除网络问题。
    category: network
  - name: Aitiy
    link: https://aitiy.com/
    icon: mouse
    desc: 鼠标增强工具，支持右键手势、OCR 提取与键盘回显。
    category: system
```

完整说明见 [应用分类与悬停预览](docs/app-categories.md)。

---

## 从源码构建

```bash
go run build/build.go      # 生成内联样式、模板与资源
go build -o flare .
./flare
```

或构建镜像：

```bash
docker build -t flare-ac:local .
```

---

## 兼容性

- 可直接沿用原版 Flare 的数据目录；未配置应用分类时行为与原版一致。
- 原版 Flare 不识别应用的 `category` 字段，回退前请先删除该字段或恢复备份。

## 更新日志

见 [CHANGELOG.md](CHANGELOG.md)。

## 致谢

本项目基于 [soulteary/flare](https://github.com/soulteary/flare) 开发，感谢原作者及所有贡献者。原版说明见 [README.upstream.md](README.upstream.md)。

## 许可证

本项目遵循 [GNU AGPL-3.0](LICENSE) 许可证，与上游项目保持一致。
