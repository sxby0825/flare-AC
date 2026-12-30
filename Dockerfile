# Flare AppCat —— 带应用分类与悬停预览的 Flare
# 单架构:  docker build -t 1097228498/flare-appcat:latest .
# 多架构:  docker buildx build --platform linux/amd64,linux/arm64 -t 1097228498/flare-appcat:latest --push .
FROM --platform=$BUILDPLATFORM golang:1.27.4-alpine3.24 AS builder
ARG GOPROXY=https://proxy.golang.org,direct
ARG VERSION=1.0.3
ARG TARGETOS
ARG TARGETARCH
ENV CGO_ENABLED=0 GO111MODULE=on GOPROXY=${GOPROXY}
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# 先在构建机上生成内联样式、模板与图标资源，再按目标架构交叉编译
RUN go run build/build.go && \
    GOOS=${TARGETOS:-linux} GOARCH=${TARGETARCH:-amd64} \
    go build -trimpath \
      -ldflags "-s -w -X 'github.com/soulteary/version-kit/v4.Version=0.7.0-appcat-${VERSION}'" \
      -o /flare .

FROM alpine:3.24
RUN apk add --no-cache tzdata ca-certificates
ENV TZ=Asia/Shanghai
COPY --from=builder /flare /bin/flare
WORKDIR /app
VOLUME ["/app"]
EXPOSE 5005
CMD ["flare"]
