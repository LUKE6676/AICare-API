# AICare API Server

AICare API 伺服器提供 AI 客服功能的後端服務。

## 快速開始

### 環境設定

1. 複製 `.env.example` 成 `.env`：
   ```bash
   cp .env.example .env
   ```

2. 編輯 `.env` 檔案，設定必要的環境變數：
   - `OPENAI_API_KEY`: OpenAI API 金鑰
   - `MONGODB_URI`: MongoDB 連線字串
   - `JWT_SECRET`: JWT 簽章密鑰
   - `WIDGET_PUBLIC_KEY`: Widget 公開金鑰

### 安裝依賴

```bash
npm install
```

### 執行開發伺服器

```bash
npm run dev
```

伺服器將在 http://localhost:3000 啟動。

### 執行正式環境

```bash
npm start
```

## API 端點

- `/api/ai/reply` - AI 回覆端點
- `/api/ai/stream` - AI 串流回覆端點
- `/api/ai/test` - AI 服務測試端點
- `/admin.html` - 管理介面

## 安全機制

- 所有 AI 端點都需要 Widget Key 或 JWT Token 認證
- OpenAI API 金鑰僅在後端使用，不會暴露給前端
- 當 OpenAI API 金鑰未設定時，API 會回傳 503 狀態碼

## 救命提示

如果遇到問題，請確認：
1. 已複製 `.env.example` 成 `.env`
2. 已正確設定所有環境變數
3. MongoDB 服務正在運行
4. 執行 `npm run dev` 啟動開發伺服器