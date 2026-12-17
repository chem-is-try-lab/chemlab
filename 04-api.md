# 04　REST /api/v1

同源 HTTPS JSON。以下每列為獨立範例，→ 右側是回應或節錄。建立 201、一般 200、登出 204。Cookie __Host-lab 為 Secure、HttpOnly、SameSite=Strict、Path=/，有效 8 小時。登入限同源 Origin，每帳號及 IP 組合每分鐘 5 次，另設班級共享 IP 上限 120。其餘從 session 推導本人，寫入驗 Origin 和 X-CSRF-Token，業務寫入再附 Idempotency-Key UUID。拒絕多餘欄位，正文上限 32 KiB。私有回應 Cache-Control: no-store，Service Worker 禁快取 API。禁止把整個題目物件展開傳回。

錯誤例 {"error":{"code":"FREE_LIMIT","claimed":10}}。400 格式，401 過期，403 越權或首登未改密，404 未找到，409 重複／舊版本／餘額不足，422 無效格位或階段，429 冷卻附 retryAfter 秒。答錯是正常 200。

## 身分與房間

    POST /sessions {"username":"class_01","password":"示例初密"} → {"mustChange":true,"csrf":"opaque"}
    PUT /me/password {"old":"示例初密","new":"僅示意，請使用獨立長密碼"} → {"loginAgain":true}
    DELETE /sessions/current → 204
    PATCH /me {"display_name":"小晴"} → {"id":1,"display_name":"小晴"}
    GET /class → {"members":[{"id":1,"display_name":"小晴","role":"student","avatar":{}}]}
    GET /bootstrap → {"me":{"id":1,"level":2,"exp":45,"tokens":20,"free_items_claimed":3},"examDate":"2027-04-20","today":"2027-01-10","days":100,"milestone":"還有 100 天，今天先試一題。","teacherId":31,"peers":[2,5,8,9,11,13,16,17,19,23]}
    GET /catalog → {"items":[{"item_id":"beakers","min_level":1,"price":12,"is_free":false,"variants":[{"variant_id":"beakers_2","name":"薄荷清新"}]}]}
    GET /me/inventory → {"items":[{"id":41,"item_id":"bench","variant_id":"bench_1"}]}
    POST /me/free {"item_id":"f01","variant_id":"f01_1"} → {"id":42,"free_items_claimed":4}
    POST /me/purchases {"item_id":"beakers","variant_id":"beakers_2"} → {"id":43,"tokens":8}
    GET /me/lab → {"revision":2,"theme_id":null,"placements":[],"avatar":{},"avatar_rev":0}
    PUT /me/lab {"revision":2,"theme_id":null,"placements":[{"id":41,"item_id":"bench","variant_id":"bench_1","x":3,"z":2,"rotation":90,"w":1,"d":2}]} → {"revision":3}
    PUT /me/avatar {"avatar_rev":0,"avatar":{"Face":55}} → {"avatar_rev":1}

暱稱 NFKC、去首尾空格、1–12 個字素，只收中英文字、數字、內部空格及底線，拒控制符、禁詞及冒認老師；輸出用 textContent。同名加公開座號區分。首登只准改密或登出，改密撤回所有 session。正常登入抽同學，bootstrap 同時回最新公開造型、燈光和推薦。香港日期拆年月日轉 Date.UTC 相減除 86400000，當日顯示「今天考試」、過後「辛苦了」，30 天提示「每天重溫一個易錯概念」。午夜及回到前景重取。

免費查 is_free、等級、變體配對，初始桌禁止領購。正式 catalog 回完整 JSON。佈置逐件查本人未消耗實例、種類及款式、ID 不重覆。x,z 為佔地最小角整數 0–7，旋轉限 0/90/180/270，90/270 交換 w,d，伺服器重算並核對。遍歷 [x,x+w) × [z,z+d) 寫 64 格 bitset，拒越界、撞格、H 未貼 x=0 或 z=0、入口被占或入口連通空格少於 6。主題及插槽查本人種類與 slot。UPDATE WHERE revision=舊值，失敗 409 取新版重新套用。

## 學習狀態機

    POST /runs {} → {"id":42,"rev":0,"phase":"main","stem":"25 °C 時，0.010 mol dm⁻³ HCl 完全電離，忽略水自電離並以濃度近似活度。pH 是多少？","choices":{"A":"1","B":"2","C":"3","D":"12"}}
    POST /runs/42/answers {"rev":0,"stage":"main","choice":"A"} → {"correct":false,"phase":"concept","rev":1,"stem":"每摩爾 HCl 完全電離產生多少摩爾 H⁺？","choices":{"A":"0","B":"1","C":"2","D":"3"}}
    POST /runs/42/answers {"rev":1,"stage":"concept","choice":"A"} → {"correct":false,"phase":"concept","rev":2,"hint":"留意 HCl 中氫的下標。"}
    POST /runs/42/answers {"rev":2,"stage":"concept","choice":"B"} → {"phase":"main","rev":3,"trial":2}
    GET /runs/42 → {"phase":"main","rev":3,"trial":2}
    POST /runs/42/answers {"rev":3,"stage":"main","choice":"B"} → {"phase":"done","rev":4,"token":3,"exp":4}
    POST /runs/51/answers {"rev":0,"stage":"main","choice":"B"} → {"phase":"extension","rev":1,"token":4,"exp":5,"stem":"以水將原溶液稀釋至原體積的十倍。解釋物質的量、濃度與 pH 的變化。"}
    POST /runs/51/extension {"rev":1,"text":"體積變為十倍，濃度變為十分之一，pH=3"} → {"phase":"done","percent":60,"token":1,"reference":"體積變為十倍，氫離子物質的量不變，故濃度變為十分之一（0.001 mol dm⁻³）。由負對數關係，pH增加1，即pH=3。","points":[["體積變為十倍",true],["氫離子物質的量不變",false],["濃度變為十分之一",true],["pH增加1",false],["pH=3",true]]}
    POST /runs/42/skills {"inventoryId":63,"rev":0} → {"hint":"把濃度寫成十的冪。"}

42、51 示範兩名學生。抽題先續未完，再從未做 qid 最新版隨機選，耗盡回 {"phase":"empty"}。GET 或轉回 MC 時附當階段 stem、choices。只接受本人、相符 rev、階段、有效選項，每次有效提交記 seq=rev+1。正題才加 trials，錯必轉 concept，概念錯留原階段、對才重開正題。全程不回答案鍵。首次正確才開延伸，允許空白交卷看解析，離頁可續。技能只在 main 消耗本人未用卡，used_at IS NULL 條件更新，同卡不可重播消耗。

延伸限 600 字，按句及換行分段，NFKC、小寫、去空格，逐組比對任一同義短語，數值尾不可接額外數字或小數點。否定前綴「並非／不是」的片段排除，重複只算一次。hits/total 用整數交叉相乘判 80% 和 50%，百分比顯示才取整。交卷後即使零分也回所有重點與參考，GET 完成記錄可重看。關鍵詞會漏判同義句及矛盾句，只供練習獎勵。

## 日常、社交與教師

    POST /me/checkins {} → {"streak":7,"token":6,"exp":6,"gift":"hint"}
    POST /simulations {"inventoryId":41} → {"id":9,"kind":"flame","ion":"Na⁺","options":["黃色","磚紅色","淡紫色"],"ttl":120}
    POST /simulations/9/submit {"choice":"黃色"} → {"passed":true,"token":2,"exp":3,"remaining":2}
    POST /peers/refresh {} → {"ids":[2,4,7,8,11,13,14,16,19,20],"teacherId":31}
    POST /visits {"hostId":2} → {"id":71,"host":{"id":2,"display_name":"小葉","avatar":{"Head":"a2_3"}},"lab":{"revision":9,"theme":"t1_1","placements":[{"item_id":"beakers","variant_id":"beakers_2","x":2,"z":3,"rotation":0,"w":1,"d":1}]}}
    PUT /visits/71/like {"liked":true} → {"liked":true}
    GET /me/visitors?limit=20 → {"rows":[{"id":71,"visitorId":1,"display_name":"小晴","avatar":{"Face":"a1_2"},"visited_at":1800000000,"liked":true,"challenge_done":false}],"next":"1800000000,71"}
    POST /visits/71/challenge {} → {"id":90,"rev":0,"phase":"visit","stem":"原子序為 6 的中性原子有多少個電子？","choices":{"A":"3","B":"6","C":"12","D":"18"}}
    POST /runs/90/answers {"rev":0,"stage":"visit","choice":"B"} → {"phase":"done","exp":3,"token":0}
    POST /teacher/quests {"title":"酸鹼小週","kind":"accuracy","unit":"酸與鹼","target":80,"min_n":5,"starts":1800000000,"ends":1800604800,"claim_until":1800777600,"reward":12} → {"id":8}
    GET /quests → {"rows":[{"id":8,"value":4,"denominator":5,"eligible":true,"claimed":false}]}
    POST /quests/8/claim {} → {"claimed":true,"token":12}

- 簽到先 upsert 當日列，僅 checked_at 為 NULL 才發。昨天有簽則 +1，否則 1。模擬查本人已擺 bench 或 titrate，伺服器抽 Na⁺ 黃、K⁺ 淡紫、Ca²⁺ 磚紅，打亂選項。驗擁有人、時效及未消耗，錯也結束，成功查跨日最近 last_sim 相隔 ≥600 秒、當日最多 3 次。只接受答案，不接受自行報分。
- 推薦查 role='student' AND id<>本人 ORDER BY random() LIMIT 10，不足全取。老師固定入口。訪問同交易寫 log 和讀最新佈置，公開造型轉 variant_id。日誌限場主按 (visited_at,id) 降序游標。只有該訪客能改讚或開挑戰，每訪一次提交，錯即結束。每日不同場主首個成功各 +3 EXP，最多三位，按當日已成功紀錄去重，達限仍可參觀。
- 發布限 teacher，生效後凍結。領取限學生，按期間重新查證。solve 計 solved_at 落期內的不同正題，streak 計期內最長連續簽到日，visit 計期內成功且獲獎的不同場主，accuracy 用期內單元正題 trial=1 的答對數／提交數，含未完成錯題，達 min_n 且 100×分子≥target×分母，期末才可領。其他達標即可領。查時以作答 created_at 或簽到 checked_at 為準。交易內 upsert 進度、UPDATE WHERE claimed_at IS NULL，僅一列變更才記帳。過期 409。
