FROM docker.io/library/node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git make python3 xz-utils unzip zip jq \
 && rm -rf /var/lib/apt/lists/*
CMD ["sleep", "infinity"]
