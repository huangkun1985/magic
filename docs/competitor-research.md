# 競品調研報告：磁力片魔法師

調研日期：2026-11-26。方法：WebSearch + 讀 App Store／第三方索引頁。**冇做嘅嘢要講明**：未有實機安裝任何 app、未讀 Google Play 原頁（Play 嘅評分／評論只靠第三方追蹤站）、未搵到中國大陸 app／小程序嘅直接證據（見「搵唔到」一節）。評論數字好細（幾個到百幾個），只可當參考。

## 一、摘要

1. **有，而且已經有人做緊「磁力片 3D 分步教學 app」**：iOS 上有 MagneticBlox（2026-06 首發，仲每月更新）同 TOSY Magnet Play。佢哋係**預先製作嘅固定模型庫** + 動畫分步，**冇 AI 生成、冇自由編輯器、冇物理檢查**（listing 搵唔到）。
2. **Magna-Tiles／Connetix／Magformers／PicassoTiles 官方都冇搵到伴侶 app**，build 指引主要係部落格、影片、紙本說明書同教案。
3. **AI 文字生積木**嘅重點係 LEGO 磚（CMU BrickGPT，ICCV 2025，開源，有物理穩定性約束），磁力片領域冇搵到同類。
4. 亦有瀏覽器版物理沙盤 SnapTiles（有重力倒塌模擬，免費），同「紙上」幾何分步 app 唔同路線。
5. **你嘅差異化**：「講一句 → AI 設計 → 物理校驗 → 自動分步 + 按庫存同難度」呢條完整鏈，喺今次搵到嘅磁力片產品入面冇見到。最大弱點：**平台**（只係本機 Windows 網頁，要裝 Claude/Codex CLI，家長難用）、**冇手機／平板**、**內容量**（27 個 vs 競品嘅幾十個且經過人手打磨）、**冇真實用戶驗證**。

## 二、核實自己嘅 app（對照 code）

| 項目 | 結果 |
|---|---|
| 圖鑑作品數 | 27（`src/presets/index.ts`，`name:` 計數） |
| DSL 模塊 | box、hexTower、gem、tower、slab、wall、tent、twistTower、stairs、flap（`src/core/dsl.ts`）；與你描述一致 |
| 語音 | 用瀏覽器 Web Speech API（`src/ui/speech.ts`），未實測 |
| 儲存 | zustand `persist`（本機儲存），冇雲端、冇帳戶 |
| Git | 仍然冇任何 commit（`git log` 顯示 master 冇 commit） |
| 其餘（validate、steps、difficulty、server render 迴圈） | 本報告冇逐行審閱，按 README 描述引用 |

## 三、競品清單與比較

### 3.1 磁力片直接競品

| 產品 | 平台／收費 | 年齡 | 3D／分步 | AI | 自由搭建 | 牌子／片數 | 物理檢查 | 語言 | 評價重點 |
|---|---|---|---|---|---|---|---|---|---|
| **MagneticBlox: 3D Block Builder**（Town76 Labs）[App Store](https://apps.apple.com/app/id6783944825)、[mwm.ai](https://mwm.ai/apps/magneticblox-3d-block-builder/6783944825) | iOS／iPad／Mac(M1)；免費 + Pro（月 $1.99、年 $17.99） | 4+ | 有：動畫 3D 分步、可旋轉縮放、播放／暫停 | 搵唔到 | 免費模型可即砌；未見自由編輯器 | 版本 1.5.0 有「Fits my set」篩選同每步所需片數；牌子／尺寸搵唔到。版本 1.6.0 有 AR | 搵唔到 | 英、土耳其文 | App Store 5.0（2 個評分）；mwm.ai 4.4（75 個）；兩邊唔一致，冇評論文字 |
| **TOSY Magnet Play**（ROBOFI）[App Store](https://apps.apple.com/app/id6737682213)、[mwm.ai](https://mwm.ai/apps/tosy-magnet-play/6737682213) | iOS／iPad／Mac；免費，冇 IAP；Android 有連結（未讀） | 4+ | 有：3D 分步 + 進度條 | 搵唔到 | 搵唔到 | 淨係 TOSY 自家產品 | 搵唔到 | 英文 | App Store 4.0（7 個）。讚：好玩；彈：「視覺難跟、初學者好沮喪，返去用紙本」，同「登入先可以整自己嘅 build 指引」 |
| **Magnet World – Build by Number**（Vector Labs）[App Store](https://apps.apple.com/us/app/-/id1518181977) | iOS／iPad／Mac；免費 + 訂閱（週 $2.99～年 $34.99、買斷 $5.99） | 4+ | 體素「按號碼砌」遊戲，分層，唔係真磁力片指引 | 搵唔到 | 搵唔到 | 搵唔到 | 搵唔到 | 英文 | 4.6（177）；彈：廣告、操作 |
| **Magformers: Magnetic Balls**（Vector Labs，**唔係** Magformers 官方）[App Store](https://apps.apple.com/us/app/-/id1546080065) | iOS；免費 + IAP | 4+ | 磁力幾何拼圖遊戲 | 搵唔到 | 搵唔到 | — | 搵唔到 | 英文 | 4.2（52）；少量評論提到唔work、只有廣告 |
| **SnapTiles**（個人開發者，瀏覽器）[介紹頁](https://completeaitraining.com/ai-tools/snaptiles.md) | 網頁；免費 | 搵唔到 | 3D 沙盤，磁力吸附 + 鉸鏈 + **重力倒塌模擬** | 可選：用使用者自己嘅 Claude 帳戶，由 Instagram/YouTube 連結重建 build | 有（開放沙盤） | 搵唔到 | **有（重力）** | 搵唔到 | 介紹頁自己列缺點：冇目標／教學／進度、可能有 bug。官網搵唔到 |
| 官方：Magna-Tiles | 部落格、影片、[教案](https://www.magnatiles.com/?p=209695)、[FAQ](https://www.magnatiles.com/faq) | Pre-K–1 年級 | 影片 + 文章，冇 app 搵到 | — | — | — | — | 英 | 今次搜尋冇搵到官方 app |
| 官方：Connetix | [部落格 + 影片](https://connetixtiles.com/blog/how-to-build-connetix-tiles-ramps-video) | — | 同上 | — | — | — | — | 英 | 冇搵到官方 app（結果只有第三方 app） |
| 官方：Magformers | 實體說明書；[Magformers Magnetic Balls 非官方](https://apps.apple.com/us/app/-/id1546080065) | — | — | — | — | — | — | — | 冇搵到官方 app |

> 「搵唔到」＝我嘅搜尋同讀到嘅頁面冇出現，**唔代表產品冇呢個功能**。

### 3.2 其他積木類

| 產品 | 重點 | 對你嘅參考價值 |
|---|---|---|
| **LEGO Builder**（官方）[LEGO](https://www.lego.com/en-hk/builder-app) | 免費、iOS／Android；可旋轉縮放嘅 3D 說明書；掃 QR 或搜 set；多人「Build Together」（PIN 碼分工）；進度記錄、累積磚數；需要網絡 | 親子共砌、進度／成就；3D 步驟 UX 標竿 |
| **Brickit**（非 LEGO 官方）[App Store](https://apps.apple.com/us/app/-/id1477221636) | 影相掃磚堆 → 建議能砌嘅作品；免費 + Pro 訂閱 | 「用屋企現有片」概念同你嘅庫存一致。Google Play 約 4.14（17,489 個評分，[第三方追蹤](https://chrome-stats.com/d/com.brickit.brickit)）。常見抱怨：訂閱／自動扣款、識別錯（色盲）、建議缺片、安裝包大 |
| **BrickLink Studio**／**Mecabricks** | Studio 免費、桌面，有 Instruction Maker、渲染、BrickLink 訂購（[Studio 說明](https://www.bricklink.com/v2/build/studiohelp.page)、[Wikipedia](https://en.wikipedia.org/wiki/BrickLink_Studio)）；Mecabricks 瀏覽器版（[Brickset](https://brickset.com/article/52336/let-s-build-in-mecabricks)） | 自由編輯器 + 自動說明書生成嘅成熟做法 |
| **CMU LegoGPT／BrickGPT**（[論文](https://arxiv.org/abs/2505.05469)、[CMU 新聞](https://www.cs.cmu.edu/news/2025/brick-gpt)） | 文字 → LEGO 結構；微調 LLaMA-3.2-1B；StableText2Brick 資料集 47,000+ 結構；生成時做物理穩定性檢查，不穩就回退重生成；程式、資料、模型 MIT 開源（見 [InfoQ](https://www.infoq.com/news/2025/05/legogpt-text-prompts)） | 同你「AI 設計 → 物理校驗 → 回饋重做」同一思路，可借鑒「逐塊回退」而唔係整件重做 |
| 其他 text-to-LEGO 小產品：BrickBuilder（[Product Hunt](https://www.producthunt.com/products/brickbuilder-ai-lego-generator/launches/brickbuilder)）、BrickForgerAI（[Indie Hackers](https://www.indiehackers.com/product/brickforgerai)）、Assembli（[Devpost](https://devpost.com/software/assembli_xyz)）、LDraw Nova（[報導](https://www.tomshardware.com/tech-industry/artificial-intelligence/open-source-tool-designs-lego-builds-with-more-than-2-000-real-pieces-their-programs-output-detailed-cad-files-but-no-models-have-been-built-yet)） | 全部係廠商／發佈頁資料，「可砌／結構驗證」嘅講法未獨立核實 | 確認 AI 生成 + 說明書呢個方向有人做緊，但係 LEGO 唔係磁力片 |
| PIXL／PIXIO（體素磁力積木，非片狀） | [PIXL](https://apps.apple.com/us/app/pixl-companion-app/id1456770060)、[PIXIO](https://apps.apple.com/us/app/pixio/id1251460891) | 唔同產品形態，不直接競爭 |

### 3.3 教育向

- Magna-Tiles 有官方 [Pre-K–1 年級教案](https://www.magnatiles.com/?p=209695) 同 PDF 版 STEM 教案（[例](https://www.magnatiles.com/wp-content/uploads/2019/03/VAL1007-Lesson-Plan-9-STEM-Imagination-FINAL.pdf)）。
- ASU STEM Teachers 有 grades 1–5 課堂計劃：[3D 結構](https://stemteachers.asu.edu/stem-lesson-plans/exploring-3d-structures-magna-tiles-adventure)、[幾何與工程](https://stemteachers.asu.edu/stem-lesson-plans/exploring-geometry-and-engineering-magna-tiles)、[分數邊長體積](https://stemteachers.asu.edu/stem-lesson-plans/exploring-volumes-fractional-edge-lengths-using-magna-tiles)。
- 以上都係文件／網頁教案，冇見到互動式 STEM 平台。PicassoTiles 專屬教案搵唔到。

### 3.4 中國大陸 app／小程序：搵唔到

兩次中文搜尋（含「磁力片 小程序／App／圖紙」）**冇搵到專門嘅磁力片搭建 app 或小程序**；結果係知乎、百度經驗、抖音圖文／影片教程（例：[知乎滑梯教程](https://zhuanlan.zhihu.com/p/149404832)、[百度經驗](https://jingyan.baidu.com/article/09ea3ede6a61c7c0aede3987.html)）。**唔能夠據此斷定冇**——微信小程序同國內應用商店搜尋引擎抓唔到，建議你用手機直接喺微信／應用商店搜一次。

### 3.5 兼容性背景

多個評測文章指 Magna-Tiles、Picasso Tiles、Connetix 等「平面磁鐵」牌子大致可混用，Magformers 用旋轉式磁鐵、唔兼容（[Montessori Toddler](https://montessoritoddler.com/blog/compatibility-guide-for-magna-tiles-picasso-tiles-magformers-and-playmags/)，二手來源）。呢點支持你將「牌子 = 尺寸 profile」做法，但要注意 Magformers 嘅幾何同磁鐵方式唔同，唔好簡單當同一類。

## 四、與你 app 嘅比較（精簡）

| 維度 | 磁力片魔法師 | MagneticBlox | TOSY | SnapTiles | LEGO Builder | BrickGPT |
|---|---|---|---|---|---|---|
| 平台 | 本機 Windows 網頁 | iOS/Mac | iOS/Mac(+Android) | 瀏覽器 | iOS/Android | 研究 demo |
| 收費 | 免費（自備 CLI 訂閱） | 免費 + Pro | 免費 | 免費 | 免費 | 開源 |
| 3D 預覽 | ✅ | ✅ | ✅ | ✅ | ✅ | 有 |
| 分步教學 | ✅（自動生成） | ✅（預製） | ✅（預製） | ❌ | ✅ | ✅ |
| AI 生成 | ✅ | ❌* | ❌* | 僅影片重建（選用） | ❌ | ✅ |
| 自由編輯器 | ✅ | ❌* | ❌* | ✅ | ❌ | ❌ |
| 庫存／片數 | ✅（校驗） | ✅（篩選） | ❌* | ❌* | n/a | n/a |
| 物理檢查 | ✅（重心、懸空、跨度） | ❌* | ❌* | ✅（重力模擬） | n/a | ✅ |
| 粵語／繁中 | ✅ | ❌ | ❌ | ❌* | ✅（多語） | ❌ |
| 手機 | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |

\* 搵唔到，非確定冇。

## 五、市場空白

**你有、競品（今次搵到嘅）冇：**
1. 自然語言 → 磁力片設計 → 物理校驗 → 自動分步嘅完整鏈。
2. 按家長實際擁有嘅牌子／片數設計（庫存感知 + 尺寸校準）。MagneticBlox 有篩選，但冇見到生成。
3. 難度與年齡對應（1–6 級，由塊數 + 技巧計出）。
4. 粵語（及日後繁中）；競品只見英文／土耳其文。
5. 家長可校準尺寸 + 明確標示「未核實」嘅誠實設計。

**競品有、你冇或較弱：**
1. **手機／平板 + 應用商店分發**：全部競品係 iOS/Android，你要裝 Node + CLI。
2. **內容打磨**：預製模型經過美術同實體試砌；你嘅 AI 設計質素不穩定。
3. **AR**（MagneticBlox 1.6.0）。
4. **多人共砌、進度／成就**（LEGO Builder）。
5. **離線、免登入、即開即玩**（MagneticBlox 稱離線可用）。
6. 「影相數片」（Brickit 概念）。
7. 新手視覺清晰度：TOSY 有評論話初學者睇唔明，說明「步驟圖要夠清楚」係通病，亦係你機會。

## 六、改進建議（按 價值 × 成本 排序）

### P1：用 AI 設計嘅「驗證記錄」建立可信嘅預製內容庫（價值高／成本低）
- **檔案**：`src/presets/index.ts`、`scripts/check-presets.ts`。
- **做法**：將 AI 生成而又通過校驗、人手睇過嘅設計固化入圖鑑；每個加實體試砌備註與難度。對標競品預製庫，彌補 AI 不穩。
- **驗證**：`npx tsx scripts/check-presets.ts` 全過；真人用實體片試砌 5 個，記錄失敗步驟。
- **風險**：作品唔好貌似受版權保護嘅角色（例如 SnapTiles 範例中有 Paw Patrol Lookout，唔好學）。

### P2：步驟清晰度改良（價值高／成本中）
- **檔案**：`src/core/steps.ts`、`src/ui/Build.tsx`、`src/ui/Scene.tsx`。
- **做法**：新增片 ghost 高亮 + 已放置淡化、每步「呢步用邊幾塊（顏色／形狀／數量）」清單（參考 MagneticBlox 1.5.0 每步所需片數）、可由任何一步回退、旋轉鏡頭自動對準新片。
- **驗證**：找 2–3 個目標年齡小朋友／家長試砌，量度完成率同卡住嘅步驟；對 TOSY 評論嘅「初學者睇唔明」做 A/B 對比。
- **風險**：低。

### P3：手機／平板可用 + 一鍵打包（價值極高／成本高）
- **檔案**：`src/ui/*`（響應式、觸控）、`server/`（AI 抽離）、Vite PWA。
- **做法**：先做**響應式 + PWA（離線睇已生成作品）**；AI 生成保留喺電腦，或者日後改接 API 並要家長帳戶（見風險）。手機上先支援「睇／砌」，生成留 PC。
- **驗證**：iPad Safari、Android Chrome 實機走一次「揀作品 → 分步」；Lighthouse PWA。
- **風險**：**COPPA／私隱**。FTC 2025 修訂版 COPPA 規則已生效（2025-06-23），主要合規期限 2026-04-22（[Federal Register](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)）。如果日後有雲端 AI、語音、分析工具，需要法律審視；現時本機儲存 + 唔收集資料係優勢，宜保持。另外，瀏覽器 Web Speech API 喺 Chrome 通常會將音訊送去雲端辨識——呢點我冇喺今次調研核實，要先查證再向家長講「全部喺本機」。

### P4：借鑒 BrickGPT 嘅「逐步回退」生成（價值中／成本中）
- **檔案**：`server/index.ts`、`server/prompt.ts`、`src/core/validate.ts`。
- **做法**：而家係整份重做（最多 3 次）。可改為將具體失敗模塊（例如某牆懸空）局部修正，減少整體走樣；回饋格式寫明模塊 id 同建議修法。
- **驗證**：用固定一批提示語（20 個）比較「通過率、平均重試次數、token」前後對比。
- **風險**：低；注意 BrickGPT 係 LEGO 且為研究成果，只借思路，唔照搬程式前先睇其 MIT 授權與引用要求。

### P5：庫存輸入同「用我有嘅片砌啲乜」（價值中高／成本中）
- **檔案**：`src/core/validate.ts`（庫存）、`src/ui/Settings.tsx`、`src/ui/Home.tsx`。
- **做法**：家長輸入／拍照後確認（唔做自動辨識）自己有幾多片、幾多色；圖鑑按「可砌／差 N 片」排序（Brickit 概念）。「影相數片」先唔做，因為 Brickit 嘅抱怨（識別錯、色盲）顯示呢條路成本高、準確度差。
- **驗證**：單元測試新增庫存過濾；手動輸入 3 組庫存睇排序。
- **風險**：低。

### P6：多語言（台灣國語／普通話／英文）（價值中／成本低）
- **檔案**：`src/i18n/`。照 README，複製 `zh-HK.ts`。
- **價值**：競品全部英文，繁中市場空白最大，係差異化一部分。
- **驗證**：TypeScript 鍵值一致檢查。**風險**：語音／TTS 品質需要實測。

### P7：分享與家長／孩子共砌（價值中／成本中）
- **做法**：匯出作品 JSON／圖片分享；LEGO Builder 式分工（一人砌一半）。
- **風險**：分享如涉及上傳小朋友作品就要走 COPPA 流程，建議先只做本機匯出。

### P8：AR（價值中／成本高）
- MagneticBlox 已做。你嘅 PWA 要走 WebXR，兼容性差；不建議早做。

### 其他必做嘅非功能項
- 做第一個 git commit（現時冇任何 commit）。
- 啟動器依賴 Node 同 CLI：用戶門檻高，需要一頁「家長安裝指引」。
- **商標**：品牌名只喺 `profiles.ts` 用嚟標示兼容尺寸；唔好用任何競品名、角色、介面；UI 加「非官方，與各品牌無關」聲明。
- **未核實尺寸**：Connetix／PicassoTiles 官方邊長我今次**冇再核實**，沿用 README 嘅「未核實」做法。

## 七、未解決／要你自己補嘅嘢

1. 競品下載量、Google Play 原頁評論（只有 Brickit 嘅第三方追蹤數據）。
2. MagneticBlox 與 TOSY 嘅 App Store 評分數據量好細，mwm.ai 同 App Store 數字唔一致；結論只可作方向參考。
3. 中國大陸小程序／App 搜尋（見 3.4）。
4. MagneticBlox 同 TOSY 有冇 AI、自由搭建、牌子兼容：listing 搵唔到，要實機安裝先確認（建議你自己裝呢兩個玩十分鐘）。
5. Web Speech API 私隱行為。

## 八、來源

- MagneticBlox：https://apps.apple.com/app/id6783944825 、https://mwm.ai/apps/magneticblox-3d-block-builder/6783944825
- TOSY Magnet Play：https://apps.apple.com/app/id6737682213 、https://mwm.ai/apps/tosy-magnet-play/6737682213
- Magnet World：https://apps.apple.com/us/app/-/id1518181977
- Magformers: Magnetic Balls：https://apps.apple.com/us/app/-/id1546080065
- SnapTiles：https://completeaitraining.com/ai-tools/snaptiles.md
- PIXL：https://apps.apple.com/us/app/pixl-companion-app/id1456770060 ；PIXIO：https://apps.apple.com/us/app/pixio/id1251460891
- Magna-Tiles：https://www.magnatiles.com/faq 、https://www.magnatiles.com/?p=209695 、https://www.magnatiles.com/pages/learning
- Connetix：https://connetixtiles.com/blog/how-to-build-connetix-tiles-ramps-video
- LEGO Builder：https://www.lego.com/en-hk/builder-app 、https://www.lego.com/en-hk/families/building-together/what-is-lego-builder
- Brickit：https://apps.apple.com/us/app/-/id1477221636 、https://chrome-stats.com/d/com.brickit.brickit
- BrickLink Studio：https://www.bricklink.com/v2/build/studiohelp.page 、https://en.wikipedia.org/wiki/BrickLink_Studio ；Mecabricks：https://brickset.com/article/52336/let-s-build-in-mecabricks
- BrickGPT：https://arxiv.org/abs/2505.05469 、https://www.cs.cmu.edu/news/2025/brick-gpt 、https://www.infoq.com/news/2025/05/legogpt-text-prompts
- 其他 text-to-LEGO：https://www.producthunt.com/products/brickbuilder-ai-lego-generator/launches/brickbuilder 、https://www.indiehackers.com/product/brickforgerai 、https://devpost.com/software/assembli_xyz 、https://www.tomshardware.com/tech-industry/artificial-intelligence/open-source-tool-designs-lego-builds-with-more-than-2-000-real-pieces-their-programs-output-detailed-cad-files-but-no-models-have-been-built-yet
- 教案：https://stemteachers.asu.edu/stem-lesson-plans/exploring-3d-structures-magna-tiles-adventure 、https://stemteachers.asu.edu/stem-lesson-plans/exploring-geometry-and-engineering-magna-tiles 、https://stemteachers.asu.edu/stem-lesson-plans/exploring-volumes-fractional-edge-lengths-using-magna-tiles
- 中文教程：https://zhuanlan.zhihu.com/p/149404832 、https://jingyan.baidu.com/article/09ea3ede6a61c7c0aede3987.html
- 兼容性：https://montessoritoddler.com/blog/compatibility-guide-for-magna-tiles-picasso-tiles-magformers-and-playmags/
- COPPA：https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule
