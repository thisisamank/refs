FROM docker.io/library/debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git make xz-utils unzip zip jq \
 && rm -rf /var/lib/apt/lists/*
CMD ["sleep", "infinity"]
