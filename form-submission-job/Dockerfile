# Base images are pinned by tag and by digest: the digest is what the build
# actually pulls, so the content cannot change under us, and the tag stays for
# readability and for Dependabot, which bumps tag and digest together. Keep them
# in sync: a tag whose digest no longer matches the registry fails the build.
# Stage 1: Build the Go binary
FROM golang:1.27.5-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS builder

WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 go build -o /app/bin/job ./cmd/job

# Stage 2: Runtime image with Playwright driver & Chromium browser.
# The image tag must match the Playwright version bundled with
# github.com/playwright-community/playwright-go (v0.5001.0 ships driver 1.50.1),
# so the browsers already present in the image are the ones the driver expects.
# A mismatching tag makes the driver download a second Chromium on top of the
# image's own, which is what pushed the Cloud Build over its timeout.
#
# The digest pins the exact image the driver check above was verified against.
# Dependabot ignores this image on purpose: bump the tag, the digest and the
# playwright-go module together.
FROM mcr.microsoft.com/playwright:v1.50.1-jammy@sha256:8845c40cdade98fd7a6cd32df75bfc234cd52b3278f9cd1f9fe8d6291e48ea03

WORKDIR /app

# Browsers come from the base image; only the Node driver has to be assembled,
# because playwright-go looks for it in its own cache directory.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN mkdir -p /root/.cache/ms-playwright-go/1.50.1 && \
    curl -fsSL https://registry.npmjs.org/playwright-core/-/playwright-core-1.50.1.tgz | tar -xz -C /root/.cache/ms-playwright-go/1.50.1 && \
    cp "$(which node)" /root/.cache/ms-playwright-go/1.50.1/node && \
    /root/.cache/ms-playwright-go/1.50.1/node /root/.cache/ms-playwright-go/1.50.1/package/cli.js install --dry-run chromium \
        | awk '/Install location:/ {print $3}' \
        | while read -r browser; do \
            test -d "$browser" || { echo "base image is missing the browser the driver expects: ${browser}" >&2; exit 1; }; \
        done

# Copy compiled binary from builder
COPY --from=builder /app/bin/job /app/job

# Environment defaults
ENV HEADLESS=true
ENV DRY_RUN=true
ENV SCREENSHOTS_DIR=/tmp/form-submission-screenshots

ENTRYPOINT ["/app/job"]
