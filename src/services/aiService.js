const OpenAI = require('openai');
const Message = require('../models/Message');
const Article = require('../models/Article');

class AIService {
  constructor() {
    // 檢查是否有 OpenAI API 金鑰
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
      this.isConfigured = true;
      console.log('✅ OpenAI API 服務已初始化');
    } else {
      console.warn('⚠️  OpenAI API 金鑰未設定，AI 功能將被停用');
      this.isConfigured = false;
    }
  }

  /**
   * 讀取對話歷史訊息
   * @param {string} conversationId - 對話 ID
   * @param {number} limit - 限制訊息數量，預設 10
   * @returns {Array} 訊息陣列
   */
  async getConversationHistory(conversationId, limit = 10) {
    try {
      const messages = await Message.find({ conversationId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
      
      return messages.reverse(); // 按時間順序排列
    } catch (error) {
      console.error('讀取對話歷史失敗:', error);
      return [];
    }
  }

  /**
   * 從文章中搜尋相關內容
   * @param {string} userMessage - 使用者訊息
   * @param {number} limit - 限制文章數量，預設 3
   * @returns {Array} 相關文章陣列
   */
  async getRelevantArticles(userMessage, limit = 3) {
    try {
      // 簡單的關鍵字搜尋，實際應用可使用更進階的搜尋演算法
      const keywords = userMessage.split(' ').filter(word => word.length > 2);
      
      if (keywords.length === 0) {
        return [];
      }

      const searchQuery = {
        status: 'published',
        $or: keywords.map(keyword => ({
          $or: [
            { title: { $regex: keyword, $options: 'i' } },
            { content: { $regex: keyword, $options: 'i' } },
            { tags: { $regex: keyword, $options: 'i' } }
          ]
        }))
      };

      const articles = await Article.find(searchQuery)
        .select('title content category')
        .limit(limit)
        .lean();

      return articles;
    } catch (error) {
      console.error('搜尋相關文章失敗:', error);
      return [];
    }
  }

  /**
   * 建構 AI 提示詞
   * @param {Array} conversationHistory - 對話歷史
   * @param {string} userMessage - 使用者訊息
   * @param {Array} relevantArticles - 相關文章
   * @returns {Array} OpenAI 訊息格式
   */
  buildPrompt(conversationHistory, userMessage, relevantArticles) {
    const messages = [
      {
        role: 'system',
        content: `你是一個專業的客服助理。請根據以下資訊回答使用者的問題：

規則：
1. 保持友善、專業的語調
2. 如果有相關的知識庫文章，請優先參考
3. 如果不確定答案，請誠實說明並建議聯繫人工客服
4. 回答要簡潔明瞭，避免過於冗長
5. 注意敏感內容，如涉及個人隱私、財務資訊等

${relevantArticles.length > 0 ? `
知識庫參考資料：
${relevantArticles.map((article, index) => 
  `${index + 1}. 標題：${article.title}\n內容：${article.content.substring(0, 500)}...`
).join('\n\n')}
` : ''}
`
      }
    ];

    // 加入對話歷史
    conversationHistory.forEach(msg => {
      messages.push({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content
      });
    });

    // 加入當前使用者訊息
    messages.push({
      role: 'user',
      content: userMessage
    });

    return messages;
  }

  /**
   * 呼叫 OpenAI API 生成回覆
   * @param {string} conversationId - 對話 ID
   * @param {string} userMessage - 使用者訊息
   * @returns {Object} AI 回覆結果
   */
  async generateReply(conversationId, userMessage) {
    try {
      // 檢查 AI 服務是否已配置
      if (!this.isConfigured) {
        return {
          reply: '抱歉，AI 服務目前無法使用。請聯繫系統管理員。',
          confidence: 0,
          sensitiveFlags: ['service_unavailable']
        };
      }

      // 讀取對話歷史
      const conversationHistory = await this.getConversationHistory(conversationId, 10);
      
      // 搜尋相關文章
      const relevantArticles = await this.getRelevantArticles(userMessage, 3);
      
      // 建構提示詞
      const messages = this.buildPrompt(conversationHistory, userMessage, relevantArticles);

      // 呼叫 OpenAI API
      const completion = await this.openai.chat.completions.create({
        model: this.model,
        messages: messages,
        max_tokens: 1000,
        temperature: 0.7,
      });

      const reply = completion.choices[0].message.content;
      
      // 計算信心度（簡化版本，實際可根據更複雜的邏輯）
      const confidence = this.calculateConfidence(reply, relevantArticles.length);
      
      // 檢測敏感內容
      const sensitiveFlags = this.detectSensitiveContent(reply);

      return {
        reply,
        confidence,
        sensitiveFlags,
        tokensUsed: completion.usage?.total_tokens || 0
      };

    } catch (error) {
      console.error('AI 回覆生成失敗:', error);
      
      return {
        reply: '抱歉，處理您的請求時發生錯誤。請稍後再試。',
        confidence: 0,
        sensitiveFlags: ['error']
      };
    }
  }

  /**
   * 計算回覆信心度
   * @param {string} reply - AI 回覆
   * @param {number} articleCount - 參考文章數量
   * @returns {number} 信心度 (0-1)
   */
  calculateConfidence(reply, articleCount) {
    let confidence = 0.5; // 基礎信心度

    // 如果有參考文章，提高信心度
    if (articleCount > 0) {
      confidence += articleCount * 0.1;
    }

    // 如果回覆包含不確定的詞彙，降低信心度
    const uncertainWords = ['可能', '也許', '不確定', '建議聯繫', '人工客服'];
    const hasUncertainty = uncertainWords.some(word => reply.includes(word));
    if (hasUncertainty) {
      confidence -= 0.2;
    }

    // 確保信心度在 0-1 範圍內
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * 檢測敏感內容
   * @param {string} reply - AI 回覆
   * @returns {Array} 敏感內容標記
   */
  detectSensitiveContent(reply) {
    const sensitiveFlags = [];
    
    // 檢測個人資訊相關
    if (/身分證|信用卡|銀行帳號|密碼|PIN/.test(reply)) {
      sensitiveFlags.push('personal_info');
    }
    
    // 檢測財務相關
    if (/價格|費用|收費|付款|金額/.test(reply)) {
      sensitiveFlags.push('financial');
    }
    
    // 檢測醫療相關
    if (/診斷|治療|藥物|病症/.test(reply)) {
      sensitiveFlags.push('medical');
    }

    return sensitiveFlags;
  }
}

module.exports = new AIService();