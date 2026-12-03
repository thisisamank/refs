FROM docker.io/library/rust:1-slim-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git make pkg-config libssl-dev xz-utils unzip zip jq \
 && rm -rf /var/lib/apt/lists/* \
 && rustup component add clippy rustfmt
CMD ["sleep", "infinity"]
