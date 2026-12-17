#!/usr/bin/env zsh
set -euo pipefail

umask 077
mkdir -p "$HOME/ChemPrivate/backups" "$HOME/ChemPrivate/certs"

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "unknown")
echo "=== ChemLab Mac mini Setup ==="
echo "Project root : $(cd "$(dirname "$0")/../.." && pwd)"
echo "Private dir  : $HOME/ChemPrivate (0700)"
echo "LAN IPv4     : $LAN_IP"
echo "Node 24      : $(/Applications/Node24/bin/node -v)"
echo "Blender      : $(/Applications/Blender.app/Contents/MacOS/Blender --version | head -n 1)"
echo "Caddy        : $(/Applications/Caddy/caddy version)"
echo ""
echo "Power settings (recommended: disable sleep on AC power):"
pmset -g | grep -E "^\s*sleep\b" || true
echo "  To keep Mac mini awake on AC power: sudo pmset -c sleep 0"
echo ""
echo "Next steps when your consolidated questions.json is ready:"
echo "  1. cp /path/to/questions.json \$HOME/ChemPrivate/questions.json"
echo "  2. npm run validate-questions -- \$HOME/ChemPrivate/questions.json"
echo "  3. DB_PATH=\$HOME/ChemPrivate/class.sqlite QUESTION_DB_PATH=\$HOME/ChemPrivate/questions.json npm run provision"
echo "  4. cp deploy/com.chemlab.*.plist ~/Library/LaunchAgents/"
echo "  5. launchctl load -w ~/Library/LaunchAgents/com.chemlab.server.plist"
echo "  6. launchctl load -w ~/Library/LaunchAgents/com.chemlab.backup.plist"
echo "  7. launchctl load -w ~/Library/LaunchAgents/com.chemlab.verify-restore.plist"
