FROM docker.io/library/golang:1.25-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git make xz-utils unzip zip jq \
 && rm -rf /var/lib/apt/lists/*
CMD ["sleep", "infinity"]
