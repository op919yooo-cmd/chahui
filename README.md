# 茶繪間

開連結就能一起畫的線上繪圖軟體。介面與操作參考專業繪圖軟體的習慣，支援壓感、圖層、混色、變形、濾鏡、尺規、PSD 匯出。

- 線上版：https://op919yooo-cmd.github.io/chahui/
- Android：[下載 APK](https://github.com/op919yooo-cmd/chahui/releases/latest/download/chahui.apk)。App 會載入線上版，網頁更新後重開就是新版。

## 運作方式
- `engine.js` 繪圖引擎：每一筆都是可重播的操作，所有人依同樣順序重播，得到相同畫面。
- `net.js` 本機儲存（IndexedDB）與點對點同步（WebRTC，使用 Trystero）。
- `app.js`、`ui.js` 工具、房間與介面。
- 沒有中央伺服器。作品存在參加者的裝置上；拿到房間連結的人都能編輯。

本機預覽：`python serve.py`，開啟 http://localhost:8123

`vendor/` 內的第三方授權見 `vendor/LICENSES.txt`。本專案與 CELSYS 無關。
