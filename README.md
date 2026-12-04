# 磁力片魔法師 (Magnetic Tile Builder)

小朋友講出想砌乜，本機 AI（Claude Code / Codex CLI）會設計一個 3D 磁力片作品，然後一步一步教小朋友用屋企真實嘅磁力片砌出嚟。第一版係香港粵語。

## 運行

**最簡單：雙擊 `啟動磁力片魔法師.bat`。** 佢會：
- 檢查有冇裝 Node.js（冇就話你去 https://nodejs.org 裝）；
- 第一次開自動 `npm install`；
- 顯示 Claude / Codex 有冇裝好；
- 啟動網頁同 AI 伺服器，開好自動打開瀏覽器；
- 如果已經開緊，就淨係打開瀏覽器。

用完閂咗個黑色視窗就會停止。想放喺桌面：右撳個 `.bat` →「傳送到」→「桌面（建立捷徑）」。
（啟動邏輯喺 `scripts/launch.ps1`；`.bat` 只係一個英文殼，因為 cmd 讀 `.bat` 入面嘅中文會出錯。）

或者手動：

```powershell
npm install
npm run dev
```

打開 http://localhost:5173 。`npm run dev` 會同時啟動網頁（Vite，5173）同本機 agent 伺服器（127.0.0.1:8787）。

- **Claude**：需要已登入嘅 `claude` CLI（Claude Code）。預設用 `sonnet`，可以用 `MAGTILE_CLAUDE_MODEL` 改。
- **Codex**：`npm i -g @openai/codex` 並登入；可以用 `MAGTILE_CODEX_MODEL` 改模型。
- 語音輸入用瀏覽器嘅 Web Speech API（`yue-Hant-HK`），請用 Chrome 或 Edge。

```powershell
npm test        # 幾何 / 校驗單元測試
npm run typecheck
```

## 架構

```
小朋友（講嘢 / 打字）
  → server/：將需求 + DSL 規格 + 庫存交畀本機 agent CLI（無工具、空資料夾）
  → AI 回覆 JSON 設計（模塊，唔係座標）
  → src/core：編譯成真實尺寸嘅磁力片 → 物理校驗 → 有錯就將問題回饋畀 AI 再改（最多 3 次）
  → 3D 預覽（React Three Fiber）→ 分步搭建指導 + 粵語讀出
```

| 目錄 | 內容 |
|---|---|
| `src/core/profiles.ts` | 牌子尺寸。只有有 `source` 嘅數字係核實過；其餘標「未核實」，家長可以喺設定度量校準 |
| `src/core/dsl.ts` | AI 用嘅設計語言：box / tower / slab / wall / tent / hexTower / gem / twistTower / stairs + 屋頂 |
| `src/core/compile.ts` | 模塊 → 每塊片嘅真實座標（mm），兩個模塊共用嘅牆只砌一次 |
| `src/core/validate.ts` | 邊長核對、模塊碰撞、懸空、重心、橋面跨度、庫存、高度 |
| `src/core/steps.ts` | 由下而上、每步 2–5 塊嘅搭建步驟 |
| `src/i18n/zh-HK.ts` | 全部粵語文字；加台灣國語 / 普通話 / 英文就複製呢個檔 |
| `src/presets` | 圖鑑內置作品 |
| `server/` | 本機 agent 伺服器（Claude / Codex CLI） |

## DIY 自由砌

主頁「DIY 自由砌」由空白開始；任何作品（圖鑑、AI 設計）撳「✏️ DIY 改」就會複製一份入嚟改。

- **積木**：揀左邊嘅正方體、小屋、尖塔、扭紋塔、鑽石……撳地上放低；撳牆身會放喺隔籬，撳屋頂會疊上去。
- **👆 揀選**：撳作品嘅一部分，用右邊嘅掣移動、變高變闊、換屋頂、換顏色、複製、刪除（Delete 鍵都得）。
- **➕ 單塊片**：好似真磁力片咁，撳任何一條邊或者地上嘅格線，揀形狀、方向、斜度，一塊一塊黐上去（會先顯示半透明預覽）。
- **🎨 塗色**：撳牆身上面嘅一塊片，單獨換顏色，用嚟畫眼睛、鼻仔、窗。
- ↶ ↷ 復原 / 重做（Ctrl+Z / Ctrl+Y），💾 儲存到「我的作品」，▶ 去砌就變成分步教學。
- 邊砌邊檢查：懸空、會冧、片唔夠都會即時提示。

編輯操作喺 `src/core/edit.ts`（純函數，有單元測試），畫面喺 `src/ui/Editor.tsx`。

## 難度等級

| 等級 | 年齡 | 大約塊數 | 每步 |
|---|---|---|---|
| ★ 入門 | 3–4 | ≤12 | 2 塊 |
| ★★ 初級 | 4–5 | ≤30 | 3 塊 |
| ★★★ 中級 | 5–6 | ≤70 | 4 塊 |
| ★★★★ 高級 | 6–8 | ≤110 | 5 塊 |
| ★★★★★ 大師 | 8–10 | ≤260 | 6 塊 |
| ★★★★★★ 傳奇 | 10+ / 一家人 | 260 以上 | 8 塊 |

等級唔係人手填，而係由 `src/core/difficulty.ts` 按塊數計，再睇技巧加分：二十面體、六角形、扭紋塔可以將等級拉高；多部件、超過 5 層高、樓板或大正方形、疊喺其他部分上面，有兩樣或以上就升一級。
AI 會按揀咗嘅難度設計；如果出嚟嘅等級差超過一級，就要佢重做（屋企片唔夠嘅情況除外）。
`npx tsx scripts/check-presets.ts` 會列出每個內置作品嘅等級、塊數同檢查結果。

## 尺寸說明

所有連接邊都係單位邊長 U 嘅倍數，所以只要 U 正確就一定拼得埋。
Magna-Tiles 官方公佈標準正方形 74.93 mm；三角形腰長、厚度、Connetix / PicassoTiles 嘅邊長暫時未有官方數字，app 會顯示「未核實」，請家長用尺量一塊再填入。

## 網頁版（GitHub Pages）

網頁版冇 AI 助手（主頁輸入框、影相數片、「AI 度身設計」、改作品輸入框都會收埋），其餘功能（圖鑑跟住砌、DIY、遊戲模式、語音播報）照用。星星同進度存喺每個玩家自己嘅瀏覽器。

- 本機打包：`npm run build:web`，輸出喺 `dist/`；`npm run preview:web` 可以先睇。
- GitHub 自動發佈：push 上 `main`（或 `master`）就會由 `.github/workflows/pages.yml` 測試、打包、發佈。
  第一次要喺 repo 嘅 Settings → Pages → Source 揀「GitHub Actions」。網址：`https://<帳戶>.github.io/<repo>/`。
- 自己部機 `npm run dev` 仍然有 AI 助手。
