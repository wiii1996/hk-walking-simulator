# 《香港行路模擬器》（HK Walking Simulator）

一個諷刺、搞笑、極具香港共鳴嘅瀏覽器網頁遊戲（H5 Web Game），靈感嚟自現實中唔識行路嘅路人（尤其係**一出地鐵閘門就即刻停低睇電話**）。

項目採用 **Hybrid 融合架構**：結合 **IG 超休閒「廢 game」即時扣血＋睇廣告續命機制**，同埋 **《閱讀空氣》式唔會死鎖、最後出粵語毒舌診斷卡（例如「行路行得強差人意」、「地鐵閘口石獅子」）**，並內置模擬廣告變現與被動收入透視層，支援零伺服器成本靜態部署。

---

## 快速本地運行（Local Run）

本項目為純靜態 HTML5 + CSS3 + ES Modules，**無需安裝 Node 依賴或打包編譯**。執行以下指令即可啟動本地伺服器：

```bash
python3 -m http.server 4173 --directory /home/pc_wai/teamwork_projects/walking_simulator
```

啟動後於瀏覽器開啟：`http://localhost:4173`

> 若同時運行自動化瀏覽器 E2E 測試：
> ```bash
> node /home/pc_wai/teamwork_projects/walking_simulator/tests/e2e_browser.mjs
> ```

---

## 關卡與核心體驗

1. **Stage 1 — 出地鐵閘門即停** (`mtr_gate`)：出閘後唔行開幾步即刻停低，後面排隊打工仔即刻撞埋嚟。
2. **Stage 2 — 地面方向箭嘴逆行** (`floor_arrows`)：無視地面 ↑ ↓ 分流箭嘴，逆線迎面硬撼路人。
3. **Stage 3 — 三人闊通道行中間擋路** (`middle_blocker`)：三條線咁闊偏要霸死正中間行，擋住後面急步超車。
4. **Stage 4 — S 形／非直線行路** (`s_curve`)：邊行邊睇電話左右飄移，令人無法預判爬頭。

---

## 操作方式（Desktop & Mobile）

### 電腦版（Desktop）
- **移動方向**：`W / A / S / D` 或 `↑ / ↓ / ← / →` 方向鍵
- **滑鼠／觸控板**：喺遊戲畫布上按住並向目標方向拖曳移動
- **快速確認／下一關**：`Space` 或點擊畫面按鈕

### 手機版（Mobile）
- **虛擬方向鍵（D-Pad）**：點擊或按住畫面下方嘅 `▲ ▼ ◀ ▶` 按鈕控制走位（已鎖定 `touch-action: none` 防止誤觸頁面捲動）
- **畫布拖曳**：直接用手指喺遊戲畫面內按住拖曳移動
- **鬆手／急停**：放開按鍵或點擊「停低」按鈕

---

## 項目檔案結構（File Structure）

```text
walking_simulator/
├── index.html                          # 單頁應用入口（HUD、Canvas、觸控鍵盤、結算及廣告彈窗）
├── README.md                           # 本文件：簡介、運行指令、操作說明與靜態部署步驟
├── docs/
│   └── DIRECTION_AND_MONETIZATION.md   # 玩法方向研究、外部參考對比、4大情景設計與掛機被動收入藍圖
├── styles/
│   └── main.css                        # 手機優先響應式排版（支援 390×844 與 1280×800）
├── src/
│   ├── main.js                         # 應用組裝入口與 window.__WALK_SIM__ 狀態接口
│   ├── engine.js                       # Canvas 繪圖、狀態機、物理/軟碰撞與多輸入融合控制
│   ├── scenarios.js                    # 4 大貼地街頭關卡規則與《閱讀空氣》毒舌評分引擎
│   ├── audio.js                        # Web Audio API 零素材合成音效（腳步、警告、碰撞、廣告提示）
│   ├── ads_sim.js                      # 模擬 Google AdSense H5 adBreak() / Poki / CrazyGames 廣告層
│   └── ui.js                           # HUD、復活彈窗、毒舌結算卡與「被動收入透視抽屜」互動控制
└── tests/
    └── e2e_browser.mjs                 # 零依賴 Node CDP 無頭瀏覽器端對端驗收測試
```

---

## 靜態部署指南（$0 伺服器成本上線）

詳細變現策略、eCPM 試算及 SDK 接入對照請參閱 [`docs/DIRECTION_AND_MONETIZATION.md`](docs/DIRECTION_AND_MONETIZATION.md)。

### 方案 A：Cloudflare Pages（推薦・無限免費頻寬）
1. 將 `walking_simulator/` 內容推送至 GitHub / GitLab Repository。
2. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 連接該 Repository。
3. **Build settings**：
   - Framework preset：`None`
   - Build command：留空
   - Build output directory：`/`（或指向項目根目錄）
4. 點擊 **Save and Deploy**，數秒後即獲得全球 CDN HTTPS 網址；如接入 Google AdSense H5 Games Ads，將 `ads.txt` 放於根目錄並於 `index.html` 替換 `src/ads_sim.js` 對應之 `adBreak()` 呼叫即可。

### 方案 B：GitHub Pages
1. 將項目推送至 GitHub Repository（例如 `hk-walking-simulator`）。
2. 前往 Repo 的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 選擇 **Deploy from a branch**，Branch 選 `main` 及 `/ (root)`，按 **Save**。
4. 等待約 1 分鐘即可透過 `https://<username>.github.io/<repo>/` 公開遊玩。
