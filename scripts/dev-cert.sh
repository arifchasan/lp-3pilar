#!/usr/bin/env bash
# Creates a self-signed certificate for local HTTPS (microphone access from a
# phone on the same Wi-Fi). Usage: npm run dev:cert [extra-ip-or-host ...]
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p certs

SAN="DNS:localhost,IP:127.0.0.1"
LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
[ -n "${LAN_IP}" ] && SAN="${SAN},IP:${LAN_IP}"
for extra in "$@"; do
  if [[ "${extra}" =~ ^[0-9.]+$ ]]; then SAN="${SAN},IP:${extra}"; else SAN="${SAN},DNS:${extra}"; fi
done

openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
  -keyout certs/dev-key.pem -out certs/dev-cert.pem \
  -subj "/CN=3 Pilar LP (dev)" \
  -addext "subjectAltName=${SAN}" >/dev/null 2>&1

echo "Certificate created in certs/ for: ${SAN}"
echo "Add to .env:"
echo "  HTTPS_PORT=3443"
echo "  HTTPS_KEY_FILE=certs/dev-key.pem"
echo "  HTTPS_CERT_FILE=certs/dev-cert.pem"
[ -n "${LAN_IP}" ] && echo "Then open on your phone: https://${LAN_IP}:3443"
