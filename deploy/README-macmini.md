# Luminous Chem Lab · Mac mini Deployment & Operations Guide

## 1. Local Toolchain Paths
- **Node.js 24 LTS**: `/Applications/Node24/bin/node`
- **Blender 4.3.2**: `/Applications/Blender.app/Contents/MacOS/Blender`
- **Caddy v2.11.9**: `/Applications/Caddy/caddy`
- **Project Root**: `/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab`
- **Private Data Dir (`umask 077`)**: `$HOME/ChemPrivate`

## 2. Quick Local Setup Check
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
./server/scripts/macmini-setup.sh
```

## 3. Production Classroom Launch (Mac mini + School LAN HTTPS)
1. Prepare private directory and consolidated question bank outside the project root:
   ```bash
   umask 077
   mkdir -p "$HOME/ChemPrivate/backups" "$HOME/ChemPrivate/certs"
   cp /path/to/consolidated_questions.json "$HOME/ChemPrivate/questions.json"
   npm run validate-questions -- "$HOME/ChemPrivate/questions.json"
   ```
2. Provision `student01`–`student30` + `teacher` and build frontend:
   ```bash
   export DB_PATH="$HOME/ChemPrivate/class.sqlite"
   export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
   export EXAM_DATE="2027-04-20"   # replace with official DSE Chem exam date
   npm run build
   npm run provision
   # Distribute $HOME/ChemPrivate/initial_passwords.txt, then delete it immediately.
   ```
3. Load LaunchAgents for server, nightly 02:30 backup, and weekly Sunday 03:00 restore-verify:
   ```bash
   cp deploy/com.chemlab.*.plist ~/Library/LaunchAgents/
   launchctl load -w ~/Library/LaunchAgents/com.chemlab.server.plist
   launchctl load -w ~/Library/LaunchAgents/com.chemlab.backup.plist
   launchctl load -w ~/Library/LaunchAgents/com.chemlab.verify-restore.plist
   ```
4. Disable AC sleep (`sudo pmset -c sleep 0`) and run Caddy with the school's trusted TLS cert (`deploy/Caddyfile`):
   ```bash
   caddy run --config deploy/Caddyfile --adapter caddyfile
   ```

## 4. Manual Backup, Restore & 3D Asset Rebuild
```bash
npm run backup
npm run verify-backup
node server/scripts/restore.js "$HOME/ChemPrivate/backups/<backup-file>" /tmp/verify_restore.sqlite

blender --background --factory-startup --python-exit-code 1 --python blender_assets/beakers.py
blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_catalog_models.py
```
