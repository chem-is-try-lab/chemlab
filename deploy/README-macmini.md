# 微光化學室 · Mac mini 部署與維運指南

## 1. 本機環境路徑
- Node.js 24 LTS: `/Applications/Node24/bin/node`
- Blender 4.3.2: `/Applications/Blender.app/Contents/MacOS/Blender`
- 專案目錄: `/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab`
- 私密資料目錄（建議設 `umask 077`）: `/Users/kw/ChemPrivate`

## 2. 本機開發／試玩啟動（測試題庫）
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
export PATH="/Applications/Node24/bin:$PATH"
npm run build
npm start
# 瀏覽器開啟 http://127.0.0.1:3100
```

## 3. 正式開班部署（Mac mini + 校內 LAN HTTPS）
1. 準備私密目錄與正式題庫（`questions.json` 不可置於專案目錄內）：
```bash
umask 077
mkdir -p "$HOME/ChemPrivate/backups"
cp /path/to/your_consolidated_questions.json "$HOME/ChemPrivate/questions.json"
```
2. 建庫並匯入 30 位學生 (`class_01`–`class_30`) + 1 位老師 (`teacher`)：
```bash
export PATH="/Applications/Node24/bin:$PATH"
export DB_PATH="$HOME/ChemPrivate/class.sqlite"
export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
npm run build
npm run provision
# 派發 $HOME/ChemPrivate/initial_passwords.txt 後請立即刪除該密碼檔
```
3. 掛載 LaunchAgent 常駐執行（綁定 `127.0.0.1:3100`）：
```bash
cp deploy/com.chemlab.server.plist ~/Library/LaunchAgents/
launchctl load -w ~/Library/LaunchAgents/com.chemlab.server.plist
# 停用或重啟：
launchctl unload ~/Library/LaunchAgents/com.chemlab.server.plist
```
4. 建議在「系統設定 → 能源」開啟「接電時防止自動進入睡眠」，並以校內 Caddy / Nginx 透過受信任憑證反向代理 HTTPS 443 至 `127.0.0.1:3100`（見 `deploy/Caddyfile`）。

## 4. 每日備份與還原驗證
```bash
export PATH="/Applications/Node24/bin:$PATH"
export DB_PATH="$HOME/ChemPrivate/class.sqlite"
export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
export BACKUP_DIR="$HOME/ChemPrivate/backups"
# 建議設定加密密碼：export BACKUP_PASSPHRASE="..."
npm run backup
# 還原並驗證 integrity_check / foreign_key_check / ledger 一致性：
node server/scripts/restore.js "$HOME/ChemPrivate/backups/<檔名>" /tmp/verify_restore.sqlite
```

## 5. 重建 3D 模型資產
```bash
export PATH="/Applications/Blender.app/Contents/MacOS:$PATH"
blender --background --factory-startup --python-exit-code 1 --python blender_assets/beakers.py
blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_catalog_models.py
```
