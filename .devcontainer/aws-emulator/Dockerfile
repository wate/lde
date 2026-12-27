## AWSはビルド済みのイメージを配布していないため、Debian用のパッケージからイメージを作る
## https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html
FROM debian:trixie-slim

## ビルドする環境のCPUに合うパッケージを取得する
RUN set -eu \
  && ARCH="$(dpkg --print-architecture)" \
  && case "${ARCH}" in \
    amd64 | arm64) ;; \
    *) echo "AWS Emulatorのパッケージは、amd64とarm64だけに対応しています: ${ARCH}" >&2; exit 1 ;; \
  esac \
  && apt-get update && export DEBIAN_FRONTEND=noninteractive \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && curl -fsSL "https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator_${ARCH}.deb" -o /tmp/aws-emulator.deb \
  && apt-get install -y --no-install-recommends /tmp/aws-emulator.deb \
  && rm -f /tmp/aws-emulator.deb \
  && apt-get clean -y && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /home/emulator && chown 1000:1000 /home/emulator

USER 1000:1000
ENV HOME=/home/emulator
ENTRYPOINT ["aws-emulator"]
