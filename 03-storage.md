# 03　SQLite 資料字典與交易

完整可執行 DDL 見 server/schema.sql。SQLite ≥3.38 且啟用 JSON。首次啟動以 DatabaseSync 開 DB_PATH，exec 建表，再呼叫 server/catalog.js 的 seed(db)。後續按 PRAGMA user_version 遷移，勿重跑初始 DDL。每條連線開 foreign_keys、busy_timeout=5000，WAL 用本機磁碟。所有時間戳為 UTC Unix 秒，日界線為香港 00:00。布林用 0/1，JSON 用 TEXT。數值主鍵均為內部 ID。

|表|欄位意義與責任|
|---|---|
|students|username 登入名固定，password_hash 含演算法參數及 salt，must_change 首登旗標。display_name 公開暱稱，role 權限。free_items_claimed 終身領取件數，level 由累積 exp 推算，tokens 可用餘額。avatar 為插槽到庫存 ID 對照，avatar_rev 防舊寫入。|
|sessions|digest 是隨機 32 bytes cookie 的 SHA-256，student_id 指擁有人，expires 到期，csrf_hash 驗證寫請求。|
|catalog_items|item_id 穩定 SKU，name、kind 分類，min_level、price、is_free 為全款共用規則，w/d 未旋轉寬深，height_tier 對應 heightTier，slot 裝備位置，glb_url 共用模型。非家具忽略尺寸。|
|item_variants|variant_id 全域唯一，item_id 歸屬，name 款名，overrides 為 variantMaterialOverrides。只准指定材質槽、六位色碼與有限範圍數值。|
|inventory|每件一列，student_id、item_id、variant_id 確認持有。source 為初始／免費／購買／贈送，acquired_at 取得時間，used_at 消耗時間。移回倉庫只改佈置。|
|lab_layouts|student_id 每人一列，revision 樂觀鎖，theme_id 指主題庫存實例，NULL 素色。placements 為完整陣列，updated_at 最後保存。|
|visit_logs|visitor_id 訪客、host_id 場主、visited_at 入場、liked 本次讚、challenge_done 本次已答對。日誌即時 JOIN students 取得最新暱稱和造型。|
|questions_sample|qid、version 鎖定題目，unit 單元、pool 分正題及訪客、payload 完整私有快照。此表亦存正式匯入版本，與原檔同等保密。|
|runs|student_id、qid/version、visit_id 可空。phase 控制下一步，trials 僅數正題提交，rev 每次有效作答加一，started_at 開始，solved_at 正題或訪客答對時間。|
|question_attempts|run_id、seq 按提交順序，stage 當時階段、trial 所屬正題次數，response 選項或文字，correct 對錯，延伸用 NULL 及 hits/total 命中數，created_at 交卷。|
|daily_logs|student_id、day 香港 YYYY-MM-DD，checked_at 簽到時間，streak 實際連續天數，sim_count、visit_count 已獎次數，last_sim 成功時間。|
|simulations|student_id、inv_id 綁家具，task 伺服器生成題目與答案，expires 到期、consumed_at 提交，passed 成功旗標。|
|special_quests|teacher_id 發布者、title 名稱、kind 指標、unit 單元、target 次數或整數百分比、min_n 最少題數、starts 含起點、ends 不含終點、claim_until 領取截止不含、reward 額外幣。|
|quest_progress|quest_id、student_id 唯一，value 實績或答對分子、denominator 樣本數，claimed_at 非空即已領。|
|ledger|student_id、event 唯一業務事件，dt 幣增減、dx 經驗增減、created_at 入帳。|
|receipts|student_id、key 唯一操作，request_hash 綁方法、路徑及標準化內容，result 保存可重播的安全回應。|

## 寫入順序

驗證 session、CSRF、型別後 BEGIN IMMEDIATE。查 receipts，同 key 同 hash 回原回應，不同內容 409。重新讀取業務狀態及 revision，在同一交易內執行條件更新、寫 attempts 或 inventory、寫 ledger、調整餘額和等級、存 receipts，最後 COMMIT。任何錯誤 ROLLBACK，鎖超時 503 可用同 key 重試。交易內不做網路、雜湊或 await。登入改密不用 receipts。帳本事件例 main:42、ext:42、quest:8、day:2027-02-01、sim:9、visit:71、buy:庫存ID。新 key 仍須通過業務唯一約束。

    UPDATE students SET tokens=tokens-:price
    WHERE id=:me AND level>=:lv AND tokens>=:price;
    INSERT INTO inventory(student_id,item_id,variant_id,source,acquired_at)
    VALUES(:me,:item,:variant,'buy',:now);

價格與等級查聯表，UPDATE changes 必須為 1 才可 INSERT。免費只 INSERT source='free'，觸發器自增，禁止 API 另加。庫存禁止刪除及改來源。衣飾同款、主題不可重購，家具可多件。JSON 內所有權、格位、老師權限、餘額與 ledger 一致性均須服務層檢查，不能只靠 DDL。
