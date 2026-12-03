FROM docker.io/library/python:3.13-slim-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git make build-essential xz-utils unzip zip jq \
 && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir uv
CMD ["sleep", "infinity"]
