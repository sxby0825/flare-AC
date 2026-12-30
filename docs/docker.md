# Docker 部署

镜像：`1097228498/flare-appcat`，标签 `latest` 与 `v1.0.0` 等版本号。数据目录挂载到容器内 `/app`，其中保存 `apps.yml`、`bookmarks.yml`、`config.yml`，**镜像中不包含任何个人数据**。

## 1. 新部署（推荐 Compose）

```bash
mkdir flare && cd flare
# 放入本仓库的 docker-compose.yml 和 .env.example
cp .env.example .env && vi .env     # 至少修改 FLARE_PASS
docker compose up -d
docker compose logs -f              # 查看日志，Ctrl+C 退出
```

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `FLARE_TAG` | `latest` | 镜像标签，可固定为 `v1.0.0` |
| `FLARE_PORT` | `5005` | 宿主机端口 |
| `FLARE_USER` | `flare` | 登录用户名 |
| `FLARE_PASS` | 无（必填） | 登录密码 |
| `FLARE_GUIDE` | `1` | 是否显示向导页 |

## 2. 从原版 Flare 迁移

1. 备份原数据目录：`cp -a <数据目录> <数据目录>.bak`
2. 在原 compose 文件中把 `image:` 改为 `1097228498/flare-appcat:latest`
3. 执行 `docker compose up -d --force-recreate`
4. `docker ps` 确认镜像已变为 `1097228498/flare-appcat`

宝塔 Docker 应用商店的 Flare：compose 文件位于 `/www/dk_project/dk_app/flare/<应用名>/docker-compose.yml`，其中镜像写作 `soulteary/flare:${VERSION}`，应把整行改为固定镜像，并避免在面板中点“更新 / 重建”覆盖修改。

## 3. 升级

```bash
docker compose pull && docker compose up -d
```

## 4. 回滚到原版

1. 删除 `app/apps.yml` 中各应用的 `category` 字段（或恢复迁移前的备份）
2. 把 `image:` 改回 `soulteary/flare:latest`
3. `docker compose up -d --force-recreate`

## 5. 从源码构建镜像

```bash
# 本地构建并启动（国内默认使用 goproxy.cn）
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build

# 或仅构建
docker build -t flare-appcat:local .
docker build --build-arg GOPROXY=https://goproxy.cn,direct -t flare-appcat:local .
```

## 6. 发布镜像

手动发布（单架构）：

```bash
docker build --build-arg VERSION=1.0.1 -t 1097228498/flare-appcat:v1.0.1 .
docker tag 1097228498/flare-appcat:v1.0.1 1097228498/flare-appcat:latest
docker push 1097228498/flare-appcat:v1.0.1
docker push 1097228498/flare-appcat:latest
```

多架构（amd64 + arm64）：

```bash
docker buildx create --use --name flare-builder   # 只需一次
docker buildx build --platform linux/amd64,linux/arm64 \
  --build-arg VERSION=1.0.1 \
  -t 1097228498/flare-appcat:v1.0.1 -t 1097228498/flare-appcat:latest --push .
```

GitHub Actions 自动发布：在仓库 Secrets 中添加 `DOCKERHUB_USERNAME`、`DOCKERHUB_TOKEN`，然后

```bash
git tag appcat-v1.0.1 && git push origin appcat-v1.0.1
```

工作流 `.github/workflows/appcat-docker.yml` 会构建 amd64/arm64 镜像并推送 `latest` 与 `v1.0.1`。标签使用 `appcat-v` 前缀，避免触发原项目以 `0.*.*` 标签发布的工作流。
