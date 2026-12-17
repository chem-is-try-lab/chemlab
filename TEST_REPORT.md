# 微光化學室（ChemLab）測試與交付報告

## 1. 執行環境（Mac mini）
- **硬體與系統**：Apple M4（10 核、16 GB RAM）、macOS 26.7.3
- **Node.js**：`v24.24.0`（`/Applications/Node24/bin/node`）
- **Blender**：`4.3.2`（`/Applications/Blender.app/Contents/MacOS/Blender`）
- **Shell PATH**：已寫入 `~/.zshrc`（`# >>> ChemLab Mac mini tools >>>`）

---

## 2. 自動測試與效能驗收摘要

| 項目 | 指令 | 結果 | 關鍵數據 / 覆蓋範圍 |
|---|---|---|---|
| 基線驗證 | `npm test` | **PASS** | SQLite schema、37 SKU / 127 變體、獎勵/加分公式、`beakers.glb` 材質槽與 fallback 代理 |
| 整合測試 | `npm run test:all` | **PASS（6/6）** | 01 正式路徑與題庫檢查、02 身分與靜態隔離、03 學習狀態機與延伸評分、04-07 商店並發(20→10)、64格佈置、探訪、簽到/模擬/任務與備份還原、08 七日連簽/4+次重試/過期模擬/第4訪無EXP/精準任務/`__Host-lab` Cookie、09 `EXAM_DATE` 覆寫與 `validate-questions` |
| 題庫乾跑檢查 | `npm run validate-questions -- data/questions_sample.json` | **PASS** | 正確統計 `total: 2`（`main: 1`, `visit: 1`），並攔截空 rubric、重複 `(id,version)` 等錯誤 |
| 31 人並發壓測 | `npm run bench` | **PASS** | 31 帳號（30 學生 + 1 老師）同時登入與改密突發 4865.4 ms；穩態 403 筆並發請求 **0 錯誤**，**p50 = 9.83 ms**、**p95 = 33.19 ms**（目標 < 250 ms）、p99 = 109.85 ms、max = 131.22 ms；`integrity_check=ok`、`foreign_key_check=0`、31 人 `ledger` 與餘額完全一致 |
| 3D 模型與 AO | Blender 4.3 + GLB 檢查 | **PASS** | `beakers.glb` + 30 件家具/穿戴 + `host.glb`（`Idle`/`Walk`/`Wave` 動作及四個 `Socket_*`）；12 件主力家具含 512² Cycles AO `occlusionTexture` 與打包 PNG |
| 前端建置 | `npm run build` | **PASS** | Vite 建置耗時 139 ms；冷啟核心資源：`dist/` gzip 約 167.1 KB + `bench.glb` 287 KB + `host.glb` 135 KB = **約 589 KB**（門檻 ≤ 2 MB） |

---

## 3. 多裝置瀏覽器 UI 實測（`http://127.0.0.1:3100`）
- **Console / 頁面錯誤**：0
- **核心流程**：首次登入強制改密 → 重登進入 3D 實驗室 → 晨／暮／夜三段燈光切換 → 合併後「探訪」抽屜（「探訪同學」與「訪客日誌」雙分頁）→ 拜訪同學實驗室與按讚切換。
- **版面量測（所有 5 個底欄按鈕 `練習 / 商店 / 佈置 / 探訪 / 任務` 皆無重疊、無水平裁切）**：
  - **桌面（1280×800）**：頂欄 44px + 底欄 58px = 102px（含邊距 15.00%），3D 畫面占 **85.00%**
  - **iPad 橫向（1024×768）**：頂欄 44px + 底欄 58px = 102px（含邊距 15.63%），3D 畫面占 **84.37%**
  - **iPad 直向（768×1024）**：頂欄 44px + 底欄 58px = 102px（含邊距 11.72%），3D 畫面占 **88.28%**
  - **手機直向（390×844）**：頂欄兩列合計 96px + 底欄 56px = 152px（含外邊距 20.14%），3D 畫面占 **79.86%**（門檻 ≥ 75%）

---

## 4. 開班前尚未完成門檻清單（待實機與正式資料填入）
依 [06-antigravity.md](file:///Users/kw/KW_PROCOWORK/CHEM%20LAB/ChemLab/06-antigravity.md) 階段驗收規範，以下項目須於正式開班前由教師端完成：
1. **替換正式考期**：於環境變數設定 `EXAM_DATE=YYYY-MM-DD`（目前預設示範值 `2027-04-20`）。
2. **匯入正式私人題庫**：將整合題庫置於專案外私密目錄（如 `$HOME/ChemPrivate/questions.json`），先執行乾跑驗證：
   ```bash
   npm run validate-questions -- "$HOME/ChemPrivate/questions.json"
   ```
   正式啟動時務必以 `NODE_ENV=production` 指定絕對路徑 `DB_PATH` 與 `QUESTION_DB_PATH`。
3. **校內 HTTPS 與實機 iPad 測試**：套用 `deploy/Caddyfile` 與校方受信任憑證反向代理至 `127.0.0.1:3100`，於真實校內 Wi-Fi 實測 31 台裝置同時連線、代表性 iPad ≥ 30 fps 與 15 分鐘連續運行。

---

## 5. Mac mini 啟停、備份與回滾指令

### 試玩／本機啟動
```bash
cd "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
npm run build
npm start
```

### 正式建帳與 LaunchAgent 啟停
```bash
umask 077
mkdir -p "$HOME/ChemPrivate/backups"
export DB_PATH="$HOME/ChemPrivate/class.sqlite"
export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
export EXAM_DATE="2027-04-20"
npm run validate-questions -- "$QUESTION_DB_PATH"
npm run build
npm run provision

# 安裝並啟動背景服務（127.0.0.1:3100）
cp deploy/com.chemlab.server.plist ~/Library/LaunchAgents/
launchctl load -w ~/Library/LaunchAgents/com.chemlab.server.plist

# 停止背景服務
launchctl unload ~/Library/LaunchAgents/com.chemlab.server.plist
```

### 備份與還原驗證
```bash
# 一致性備份（輪替保留 14 天；若設定 BACKUP_PASSPHRASE 會自動 AES-256 加密）
DB_PATH="$HOME/ChemPrivate/class.sqlite" \
QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json" \
BACKUP_DIR="$HOME/ChemPrivate/backups" \
npm run backup

# 還原至空路徑並驗證 integrity_check / foreign_key_check / ledger 一致性
node server/scripts/restore.js "$HOME/ChemPrivate/backups/<備份檔名>" /tmp/verify_restore.sqlite
```

### Git 回滾
```bash
git log --oneline
git revert <commit-sha>   # 安全建立反向提交，或於更新失敗時搭配還原之快照切回對應版本
```
