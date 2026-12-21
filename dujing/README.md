# 讀經（獨立網站）

讀經與語音背誦。純靜態網頁，沒有後端。網址：https://tim062480-create.github.io/family-ledger/dujing/

- `main.js` 今天／書架／背誦／設定、登入與同步；`read.js` 閱讀畫面（由家庭記帳本移來）；`recite.js` 語音背誦與複習間隔
- `books/` 由 `node dujing/tools/build.js` 從 `../books` 合併產生，不手動改
- 測試：`node dujing/tests/run.js`（要 Playwright）
- 改 js／css 後，把 index.html 裡的 `?v=` 加一

和家庭記帳本共用同一個 Firebase、同一份講經檔與讀音表（`main.js` 的 `BASE`、index.html 的 `config.js`）。
資料位置：閱讀進度 `users/{uid}/prefs/ui.read`、重點 `readmarks`（和記帳本共用）；背誦進度 `recite/{書}`、自己的文字 `mytexts/{id}`。

搬到自己的 GitHub 專案：把這個資料夾的內容放到新專案根目錄即可（同一個 github.io 網域，`/family-ledger/` 開頭的路徑仍然讀得到，登入狀態也共用）。
