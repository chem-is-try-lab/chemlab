# 01　微光化學室｜Mac mini 架構

一班一個資料庫。用 Node.js 24 LTS 的 node:sqlite、單一寫入程序、Fastify 5 和原生 ES modules + Three.js。學生各自編輯自己的房間，探訪讀取快照，場主在訪客裝置上播放動畫，無需同步連線。Blender 只在製作時執行。

## 檔案分工

星號表示階段 1 待建。其餘為本包提供的範例。專案根目錄永不直接對外服務。

    config/gameConfig.js       伺服器設定、香港時區、考期、等級、簽到、獎勵、燈光
    config/catalog.json        商品唯一來源，含全部變體
    data/questions_sample.json 示範題型，僅限測試
    server/schema.sql          首次建庫
    server/catalog.js          新庫商品匯入，後續變更另寫 migration
    server/main.js *           Fastify、Cookie、CSRF、限制流量、靜態白名單
    server/routes/*.js *       auth / classroom / labs / study / visits / quests
    server/services/*.js *     transactions / layout / grading / import / clock
    server/scripts/*.js *      建帳、重設密碼、備份、還原
    client/models.js           GLB 載入與備援
    client/index.html *        Vite 入口
    client/src/*               room、avatar、input、drawer、study、api
    blender_assets/            beakers.py、beakers.blend
    assets/models/             beakers.glb；後續依 catalog.glbUrl 增加
    tests/check.js             基本整合測試
    dist/ *                    只發布前端編譯輸出與白名單模型

## Mac 開工

安裝 Node 24、Blender 4.3 或相容 4.x。在解壓目錄執行以下指令。前三行可直接驗證本包，後兩行供建立應用程式時使用。

    node -v
    npm ci
    npm test
    npm install fastify@5 @fastify/cookie @fastify/static @fastify/rate-limit
    npm install -D vite

    umask 077
    mkdir -p "$HOME/ChemPrivate/backups"
    export QUESTION_DB_PATH="$HOME/ChemPrivate/questions.json"
    export DB_PATH="$HOME/ChemPrivate/class.sqlite"

正式題庫使用與 sample 相同的 UTF-8 JSON 陣列。production 必須明確提供兩個絕對路徑，realpath 檢查拒絕公開目錄、示範檔與連結逃逸。缺檔、重複 id/version、空 rubric、答案不屬選項或 main 缺 concept/extension 均拒絕整批匯入。先驗證再交易寫入私庫，保留舊版本給未完成題。題庫更新只新增版本，同一 qid 不重發獎。建置不得 import gameConfig 到 client，僅透過 bootstrap 輸出白名單。

## 課室上線設計

1. 準備 class_01 至 class_30 和 teacher。逐人 randomBytes(12).toString('base64url')，獨立 16-byte salt，非同步 scrypt N=32768,r=8,p=3,maxmem=64MiB，雜湊連參數保存。限制同時 4 個雜湊工作。初密只輸出一次至私有 0600 名單，個別派發後清除。首次改密至少 12 字元，撤銷舊 session。每人同交易建立 bench_1，放 (3,2)，無主題、無裝備。老師可用同一商店和練習功能，無權更改學生餘額。
2. 完成入口後以 vite build client --outDir ../dist 打包，Fastify 只掛 dist 與 /assets/models，綁 127.0.0.1:3100。Mac 用 launchd LaunchAgent 指定 node 絕對路徑、WorkingDirectory、環境與 KeepAlive。接電時停用自動睡眠。校內 DNS 指向固定 LAN IP，Caddy 以校方信任憑證代理 HTTPS 至 3100，防火牆只開校內 443，確認 Wi-Fi 允許學生到主機。毋須公開轉發。iPad Safari、手機與電腦掃同一網址。
3. 只記請求 ID、狀態與延遲。禁記 cookie、作答、題文及密碼。每晚用 node:sqlite backup 建一致快照，連題庫加密備份，輪替 14 日。每週還原到空目錄驗 integrity_check、foreign_key_check 和帳本。學期末按校方保存政策刪除。Git 追蹤 migration、lockfile、腳本與小模型，大型 .blend 用 Git LFS。更新前備份，失敗還原相配的程式版本與快照。
