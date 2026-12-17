# 02　Blender 製作、畫面與操作

## 可重建的發光燒杯組

    export PATH="/Applications/Blender.app/Contents/MacOS:$PATH"
    blender --background --factory-startup --python-exit-code 1 --python blender_assets/beakers.py

從專案根執行。腳本會覆寫同名 .blend 和 GLB，手工精修先另存。輸出為圓瓷托盤、三個不同高低的開口杯、杯沿、刻度、發光液面與氣泡。原點為父節點底心，模型朝 Blender −Y，匯出 +Y up 後面向 +Z。示範採透明外殼和自發光，AO 為下列製作步驟。

## 資產交接

- Metric scale 1，1 BU 一格。正交三視圖核對占地，每側留 0.04 BU。L ≤0.50、M ≤1.20、H ≤2.60 BU。套用 Rotation/Scale、重算法線、Bevel 0.015–0.05 BU 3–5 段、Shade Smooth 與 Weighted Normal。以弧形輪廓、接縫和非對稱小裝飾交代材質。每件普通家具目標 8k 三角面，展示件 30k，角色 25k。
- Principled BSDF 非金屬 0、粗糙度 0.55–0.85。mat_primary 主體、mat_accent 邊條、mat_liquid 液體，固定 mat_glass、mat_marks 不換。避免 .001 後綴。玻璃可用 Transmission 0.2、IOR 1.45，手機改單層 alpha。發光強度 0.6–1.3，實際照明另設燈。
- AO 烘焙用複本套用修改器。Cycles CPU 64 samples，實體表面 UV0 獨立展開無重疊，1024² 圖集島距 ≥16 px。所有實體材質建立同一個 Non-Color Image Texture 並設為 active，隱藏玻璃、液體，Bake Ambient Occlusion，margin 8 px，存 PNG。建立 glTF Material Output 節點群組，Float 輸入 Occlusion 接 AO 紅通道，匯出後查 occlusionTexture。柔光另以白色漫反射複本烘 Diffuse Direct + Indirect、關 Color，低強度乘入灰階底圖，避免烘死色票、方向影或時間。還原透明物與原材質。
- glTF 2.0 Binary，啟用 UV、Normals、Materials、+Y Up，靜物 Apply Modifiers，骨架保留蒙皮和 Idle / Walk / Wave clips。檢查原點、透明排序與材質名。先輸出未壓縮基準，量測後才加 Meshopt/KTX2 及匹配解碼器。

## Three.js 接線

    import {model} from './models.js';
    const v = item.variants.find(x=>x.variant_id===placement.variant_id);
    const obj = await model(item,v.variantMaterialOverrides);
    obj.rotation.y = -placement.rotation*Math.PI/180;
    obj.position.set(placement.x+placement.w/2-4,0,placement.z+placement.d/2-4);
    scene.add(obj);
    const host = await model({actor:true,glbUrl:'/assets/models/host.glb'});
    scene.add(host);

每次選色由快取原型再 clone，替換後釋放舊實例材質，幾何與紋理由快取統一釋放。色碼為 sRGB，粗糙度與 AO 為線性。模型缺失時家具用倒角代理，人物用約 2.22 頭身膠囊、球體與腮紅。裝備用 Socket_Head / Face / Body / Back，正式角色將空節點掛相應骨骼。未完成配件先顯示 UI 標記，避免家具代理套到頭上。

## 場景與視線驗收

正交鏡頭位於 (10,14.142,10) 看向原點，方位及俯角 45°。只建 x=−4、z=−4 兩牆，依房間八角投影計算 frustum，安全框留 6%。H 拖放預覽吸附最近後牆。每幀從相機向頭、胸、腳與選中格四角投射平行視線，距離較近的遮擋家具整組 120 ms 淡至原 alpha 的 15%，關 depthWrite，忽略其點選；離開 220 ms 還原原材質狀態。仍遮擋時完全隱藏該組，提供「顯示全部」切換，名牌獨立螢幕層。編輯時用地面射線及格位清單選被遮物。

角色從入口 (7,7) BFS 四鄰抽取可達空格，沿最短路以 0.85 格/秒行走，轉身 slerp 180 ms，停 2–5 秒，點擊揮手並開挑戰。角色碰撞半徑 0.32，禁斜穿，改版重算路徑。減少動態模式停在入口。

渲染器輸出 SRGBColorSpace、ACESFilmicToneMapping、shadowMap.enabled=true、PCFSoftShadowMap。依 config lighting 套 HemisphereLight 天地色及強度、DirectionalLight (4,8,5) 投影 1024²、最近發光物 PointLight 強度 1.1 距離 2.5，晨／暮／夜 600 ms 插值。手機 DPR 上限 1.5，降級先關局部光陰影及背景特效。

頂欄常駐「DSE Chemistry · 尚餘 N 天」、Lv、EXP、元素幣。毛玻璃奶白 #FFF9ED 90%、深墨 #30493F，薄荷選中框配文字，對比 ≥4.5:1。底欄「練習／商店／佈置／探訪／訪客日誌」顯示免費 n/10、六色票含名稱／鎖級／預覽。上下常駐區共 ≤25dvh，橫屏窄高縮成單列，抽屜浮覆可收合，保留安全區及 44px 觸控。拖放或點格放置、旋轉、撤回、確認存檔。先出狀態列與代理，再按可見性載入模型。
