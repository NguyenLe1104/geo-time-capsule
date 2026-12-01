FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -o /out/capsule ./cmd/capsule

FROM alpine:3.22
RUN apk add --no-cache ca-certificates
COPY --from=build /out/capsule /usr/local/bin/capsule
USER 65532:65532
ENTRYPOINT ["capsule"]
