#!/usr/bin/env bash
# Gera CA + certificado do broker Mosquitto (TLS 8883) e arquivo de senhas.
# Uso: MQTT_USER=... MQTT_PASSWORD=... bash scripts/gerar-certs-mqtt.sh [host]
# Saída em mosquitto/certs/ e mosquitto/passwd (gitignored — nunca commitar).
set -euo pipefail
HOST="${1:-localhost}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/mosquitto"
mkdir -p "$DIR/certs"
cd "$DIR/certs"
[ -f ca.key ] || openssl genrsa -out ca.key 4096
[ -f ca.crt ] || openssl req -x509 -new -nodes -key ca.key -sha256 -days 3650 -out ca.crt -subj "/CN=gas-seguro-ca"
openssl genrsa -out server.key 2048
openssl req -new -key server.key -out server.csr -subj "/CN=$HOST"
printf "subjectAltName=DNS:%s,DNS:localhost,DNS:mosquitto,IP:127.0.0.1\n" "$HOST" > server.ext
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out server.crt -days 825 -sha256 -extfile server.ext
rm -f server.csr server.ext ca.srl
chmod 600 ca.key server.key
: "${MQTT_USER:?defina MQTT_USER}" "${MQTT_PASSWORD:?defina MQTT_PASSWORD}"
docker run --rm -v "$DIR:/mosquitto/config" eclipse-mosquitto:2.0.21 \
  mosquitto_passwd -b -c /mosquitto/config/passwd "$MQTT_USER" "$MQTT_PASSWORD"
echo "OK: certs em mosquitto/certs, passwd criado. CA p/ firmware: mosquitto/certs/ca.crt"
