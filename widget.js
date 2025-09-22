/**
 * AICare Widget - 智能客服聊天小工具
 * 版本: 2.0.0
 * 功能: 整合後端 API，支援真實對話和 AI 回覆
 */

(function() {
    'use strict';

    // API 設定
    const API_BASE = "http://localhost:3000/api"; // 請修改為您的後端域名
    
    // Widget 狀態
    let isOpen = false;
    let conversationId = null;
    let isOfflineMode = false;
    let messageHistory = [];

    // 從 localStorage 取得使用者資訊
    function getUserInfo() {
        return {
            email: localStorage.getItem('userEmail') || null,
            name: localStorage.getItem('userName') || null
        };
    }

    // 儲存使用者資訊到 localStorage
    function saveUserInfo(email, name) {
        if (email) localStorage.setItem('userEmail', email);
        if (name) localStorage.setItem('userName', name);
    }

    // API 呼叫輔助函數
    async function apiCall(endpoint, options = {}) {
        try {
            const response = await fetch(`${API_BASE}${endpoint}`, {
                headers: {
                    'Content-Type': 'application/json',
                    'x-aicare-key': 'your_widget_public_key_here', // Widget 公開金鑰
                    ...options.headers
                },
                ...options
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('API 呼叫失敗:', error);
            throw error;
        }
    }

    // 建立新對話
    async function createConversation() {
        try {
            const userInfo = getUserInfo();
            const payload = {
                channel: 'chat',
                priority: 'medium'
            };

            // 如果有 email，附上 customerId/email
            if (userInfo.email) {
                // 先嘗試建立或取得客戶資料
                try {
                    const customerResponse = await apiCall('/customers', {
                        method: 'POST',
                        body: JSON.stringify({
                            email: userInfo.email,
                            name: userInfo.name || userInfo.email.split('@')[0]
                        })
                    });
                    
                    if (customerResponse.success && customerResponse.data) {
                        payload.customerId = customerResponse.data._id;
                    }
                } catch (customerError) {
                    console.warn('建立客戶資料失敗，使用匿名對話:', customerError);
                }
            }

            // 如果沒有 customerId，建立匿名客戶
            if (!payload.customerId) {
                const anonymousCustomer = await apiCall('/customers', {
                    method: 'POST',
                    body: JSON.stringify({
                        email: `anonymous_${Date.now()}@temp.local`,
                        name: '匿名使用者'
                    })
                });
                
                if (anonymousCustomer.success && anonymousCustomer.data) {
                    payload.customerId = anonymousCustomer.data._id;
                }
            }

            const response = await apiCall('/conversations', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (response.success && response.data) {
                conversationId = response.data._id;
                console.log('對話建立成功:', conversationId);
                return conversationId;
            } else {
                throw new Error('建立對話失敗');
            }
        } catch (error) {
            console.error('建立對話失敗:', error);
            enableOfflineMode('無法連接到伺服器，已啟用離線回覆');
            return null;
        }
    }

    // 儲存訊息到後端
    async function saveMessage(content, role = 'user') {
        if (!conversationId || isOfflineMode) return null;

        try {
            const response = await apiCall(`/conversations/${conversationId}/messages`, {
                method: 'POST',
                body: JSON.stringify({
                    role: role,
                    content: content
                })
            });

            if (response.success && response.data) {
                return response.data._id;
            }
        } catch (error) {
            console.error('儲存訊息失敗:', error);
        }
        return null;
    }

    // 取得 AI 回覆 (使用 SSE 串流)
    async function getAIReplyStream(userMessage, onDelta, onComplete) {
        if (isOfflineMode) {
            const fallback = getFallbackReply(userMessage);
            onComplete(fallback);
            return;
        }

        try {
            const response = await fetch(`${API_BASE}/ai/stream`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-aicare-key': 'your_widget_public_key_here'
                },
                body: JSON.stringify({
                    conversationId: conversationId,
                    userMessage: userMessage
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullReply = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop(); // 保留不完整的行

                for (const line of lines) {
                    if (line.startsWith('event: ')) {
                        const event = line.substring(7);
                        const nextLine = lines[lines.indexOf(line) + 1];
                        
                        if (nextLine && nextLine.startsWith('data: ')) {
                            const data = JSON.parse(nextLine.substring(6));
                            
                            if (event === 'delta') {
                                fullReply += data.content;
                                onDelta(data.content);
                            } else if (event === 'done') {
                                onComplete({
                                    reply: data.fullReply || fullReply,
                                    confidence: data.confidence,
                                    sensitiveFlags: data.sensitiveFlags || [],
                                    isAI: true
                                });
                                return;
                            } else if (event === 'error') {
                                throw new Error(data.error);
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.error('AI 串流回覆失敗:', error);
            enableOfflineMode('AI 服務暫時無法使用，已啟用離線回覆');
            const fallback = getFallbackReply(userMessage);
            onComplete(fallback);
        }
    }

    // 取得 AI 回覆 (舊版本，保留向後相容)
    async function getAIReply(userMessage) {
        if (isOfflineMode) {
            return getFallbackReply(userMessage);
        }

        try {
            const response = await apiCall('/ai/reply', {
                method: 'POST',
                body: JSON.stringify({
                    conversationId: conversationId,
                    userMessage: userMessage
                })
            });

            return {
                reply: response.reply,
                confidence: response.confidence,
                sensitiveFlags: response.sensitiveFlags || [],
                isAI: true
            };
        } catch (error) {
            console.error('AI 回覆失敗:', error);
            enableOfflineMode('AI 服務暫時無法使用，已啟用離線回覆');
            return getFallbackReply(userMessage);
        }
    }

    // 啟用離線模式
    function enableOfflineMode(message) {
        isOfflineMode = true;
        showSystemMessage(message);
    }

    // 本地 fallback 回覆機制
    function getFallbackReply(message) {
        const fallbackReplies = [
            "感謝您的訊息，我們的客服人員會盡快回覆您。",
            "抱歉目前無法即時回應，請留下您的聯絡方式，我們會主動聯繫您。",
            "您的問題已收到，我們會在24小時內回覆您。",
            "感謝您的耐心等待，請問還有其他問題嗎？",
            "目前系統維護中，如有緊急問題請撥打客服專線。"
        ];

        const randomReply = fallbackReplies[Math.floor(Math.random() * fallbackReplies.length)];
        
        return {
            reply: randomReply,
            confidence: 0,
            sensitiveFlags: ['offline'],
            isAI: false
        };
    }

    // 顯示系統訊息
    function showSystemMessage(message) {
        const chatMessages = document.getElementById('aicare-messages');
        if (chatMessages) {
            const systemMsg = document.createElement('div');
            systemMsg.className = 'aicare-message aicare-system-message';
            systemMsg.innerHTML = `
                <div class="aicare-message-content">
                    <i class="aicare-icon-warning"></i>
                    ${message}
                </div>
            `;
            chatMessages.appendChild(systemMsg);
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    }

    // 處理發送訊息的完整流程 (使用 SSE 串流)
    async function handleSendMessage(message) {
        if (!message.trim()) return;

        // 顯示使用者訊息
        addMessage(message, 'user');

        // 顯示「正在輸入...」泡泡
        const typingId = showTypingIndicator();

        try {
            // 1. 如果沒有 conversationId，先建立對話
            if (!conversationId && !isOfflineMode) {
                await createConversation();
            }

            // 2. 儲存使用者訊息
            await saveMessage(message, 'user');

            // 3. 建立空的 bot 訊息容器用於串流顯示
            const botMessageId = createStreamingMessage();
            let fullReply = '';

            // 4. 使用 SSE 串流取得 AI 回覆
            await getAIReplyStream(
                message,
                // onDelta: 處理每個文字片段
                (content) => {
                    fullReply += content;
                    updateStreamingMessage(botMessageId, fullReply);
                },
                // onComplete: 處理完成
                async (aiResponse) => {
                    // 移除「正在輸入...」指示器
                    removeTypingIndicator(typingId);
                    
                    // 完成串流訊息顯示
                    completeStreamingMessage(botMessageId, aiResponse.reply, {
                        confidence: aiResponse.confidence,
                        sensitiveFlags: aiResponse.sensitiveFlags
                    });

                    // 5. 儲存完整的 AI 回覆
                    if (aiResponse.isAI && !isOfflineMode) {
                        await saveMessage(aiResponse.reply, 'assistant');
                    }
                }
            );

        } catch (error) {
            console.error('發送訊息失敗:', error);
            removeTypingIndicator(typingId);
            
            // 如果還沒啟用離線模式，現在啟用
            if (!isOfflineMode) {
                enableOfflineMode('連線異常，已啟用離線回覆');
                const fallbackResponse = getFallbackReply(message);
                addMessage(fallbackResponse.reply, 'bot', {
                    confidence: fallbackResponse.confidence,
                    sensitiveFlags: fallbackResponse.sensitiveFlags
                });
            }
        }
    }

    // 顯示「正在輸入...」指示器
    function showTypingIndicator() {
        const chatMessages = document.getElementById('aicare-messages');
        const typingId = 'typing-' + Date.now();
        const typingDiv = document.createElement('div');
        typingDiv.id = typingId;
        typingDiv.className = 'aicare-message aicare-bot-message aicare-typing';
        typingDiv.innerHTML = `
            <div class="aicare-message-content">
                <div class="aicare-typing-indicator">
                    <span>正在輸入</span>
                    <div class="aicare-typing-dots">
                        <span></span>
                        <span></span>
                        <span></span>
                    </div>
                </div>
            </div>
        `;
        chatMessages.appendChild(typingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return typingId;
    }

    // 移除「正在輸入...」指示器
    function removeTypingIndicator(typingId) {
        const typingElement = document.getElementById(typingId);
        if (typingElement) {
            typingElement.remove();
        }
    }

    // 建立串流訊息容器
    function createStreamingMessage() {
        const chatMessages = document.getElementById('aicare-messages');
        const messageId = 'stream-' + Date.now();
        const messageDiv = document.createElement('div');
        messageDiv.id = messageId;
        messageDiv.className = 'aicare-message aicare-bot-message aicare-streaming';
        messageDiv.innerHTML = `
            <div class="aicare-message-content">
                <span class="aicare-streaming-text"></span>
                <span class="aicare-cursor">|</span>
            </div>
        `;
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return messageId;
    }

    // 更新串流訊息內容
    function updateStreamingMessage(messageId, content) {
        const messageElement = document.getElementById(messageId);
        if (messageElement) {
            const textElement = messageElement.querySelector('.aicare-streaming-text');
            if (textElement) {
                textElement.textContent = content;
                // 自動滾動到底部
                const chatMessages = document.getElementById('aicare-messages');
                chatMessages.scrollTop = chatMessages.scrollHeight;
            }
        }
    }

    // 完成串流訊息
    function completeStreamingMessage(messageId, content, metadata = {}) {
        const messageElement = document.getElementById(messageId);
        if (messageElement) {
            // 移除串流樣式和游標
            messageElement.classList.remove('aicare-streaming');
            const cursor = messageElement.querySelector('.aicare-cursor');
            if (cursor) cursor.remove();
            
            // 更新最終內容
            const textElement = messageElement.querySelector('.aicare-streaming-text');
            if (textElement) {
                textElement.textContent = content;
                textElement.classList.remove('aicare-streaming-text');
            }

            // 添加元數據顯示
            if (metadata.confidence !== undefined || metadata.sensitiveFlags) {
                addMessageMetadata(messageElement, metadata);
            }
        }
    }

    // 顯示載入中動畫
    function showLoading() {
        const chatMessages = document.getElementById('aicare-messages');
        const loadingId = 'loading-' + Date.now();
        const loadingDiv = document.createElement('div');
        loadingDiv.id = loadingId;
        loadingDiv.className = 'aicare-message aicare-bot-message aicare-loading';
        loadingDiv.innerHTML = `
            <div class="aicare-message-content">
                <div class="aicare-typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                </div>
            </div>
        `;
        chatMessages.appendChild(loadingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
        return loadingId;
    }

    // 移除載入中動畫
    function removeLoading(loadingId) {
        const loadingElement = document.getElementById(loadingId);
        if (loadingElement) {
            loadingElement.remove();
        }
    }

    // 添加訊息到聊天視窗
    function addMessage(content, sender, metadata = {}) {
        const chatMessages = document.getElementById('aicare-messages');
        const messageDiv = document.createElement('div');
        
        messageDiv.className = `aicare-message aicare-${sender}-message`;
        
        let confidenceIndicator = '';
        if (metadata.confidence !== undefined && sender === 'bot') {
            const confidenceLevel = metadata.confidence > 0.8 ? 'high' : 
                                  metadata.confidence > 0.5 ? 'medium' : 'low';
            confidenceIndicator = `<div class="aicare-confidence aicare-confidence-${confidenceLevel}" title="回覆信心度: ${Math.round(metadata.confidence * 100)}%"></div>`;
        }

        let sensitiveWarning = '';
        if (metadata.sensitiveFlags && metadata.sensitiveFlags.length > 0 && !metadata.sensitiveFlags.includes('offline')) {
            sensitiveWarning = '<div class="aicare-sensitive-warning" title="此回覆可能包含敏感內容">⚠️</div>';
        }

        messageDiv.innerHTML = `
            <div class="aicare-message-content">
                ${content}
                ${confidenceIndicator}
                ${sensitiveWarning}
            </div>
            <div class="aicare-message-time">${new Date().toLocaleTimeString()}</div>
        `;
        
        chatMessages.appendChild(messageDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;

        // 儲存到本地歷史
        messageHistory.push({
            content,
            sender,
            timestamp: new Date(),
            metadata
        });
    }

    // 創建 Widget HTML
    function createWidget() {
        const widgetHTML = `
            <!-- 聊天按鈕 -->
            <div id="aicare-chat-button" class="aicare-chat-button">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM20 16H5.17L4 17.17V4H20V16Z" fill="white"/>
                    <path d="M7 9H17V11H7V9ZM7 12H15V14H7V12Z" fill="white"/>
                </svg>
                <span class="aicare-notification-badge" id="aicare-notification" style="display: none;">1</span>
            </div>

            <!-- 聊天視窗 -->
            <div id="aicare-chat-window" class="aicare-chat-window" style="display: none;">
                <div class="aicare-chat-header">
                    <div class="aicare-header-info">
                        <div class="aicare-header-title">智能客服</div>
                        <div class="aicare-header-status" id="aicare-status">
                            <span class="aicare-status-dot ${isOfflineMode ? 'offline' : 'online'}"></span>
                            ${isOfflineMode ? '離線模式' : '線上服務'}
                        </div>
                    </div>
                    <button id="aicare-close-button" class="aicare-close-button">×</button>
                </div>
                
                <div class="aicare-chat-messages" id="aicare-messages">
                    <div class="aicare-message aicare-bot-message">
                        <div class="aicare-message-content">
                            您好！我是智能客服助理，有什麼可以幫助您的嗎？
                        </div>
                        <div class="aicare-message-time">${new Date().toLocaleTimeString()}</div>
                    </div>
                </div>
                
                <div class="aicare-chat-input">
                    <input type="text" id="aicare-input" placeholder="輸入您的問題..." maxlength="2000">
                    <button id="aicare-send-button">發送</button>
                </div>
            </div>
        `;

        // 創建容器並插入 HTML
        const container = document.createElement('div');
        container.id = 'aicare-widget';
        container.innerHTML = widgetHTML;
        document.body.appendChild(container);
    }

    // 創建 CSS 樣式
    function createStyles() {
        const styles = `
            #aicare-widget {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 10000;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }

            .aicare-chat-button {
                width: 60px;
                height: 60px;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                transition: all 0.3s ease;
                position: relative;
            }

            .aicare-chat-button:hover {
                transform: scale(1.1);
                box-shadow: 0 6px 20px rgba(0,0,0,0.2);
            }

            .aicare-notification-badge {
                position: absolute;
                top: -5px;
                right: -5px;
                background: #ff4757;
                color: white;
                border-radius: 50%;
                width: 20px;
                height: 20px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
                font-weight: bold;
            }

            .aicare-chat-window {
                width: 350px;
                height: 500px;
                background: white;
                border-radius: 12px;
                box-shadow: 0 8px 30px rgba(0,0,0,0.12);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                position: absolute;
                bottom: 80px;
                right: 0;
            }

            .aicare-chat-header {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 16px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }

            .aicare-header-title {
                font-weight: 600;
                font-size: 16px;
            }

            .aicare-header-status {
                font-size: 12px;
                opacity: 0.9;
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .aicare-status-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #2ed573;
            }

            .aicare-status-dot.offline {
                background: #ff6b6b;
            }

            .aicare-close-button {
                background: none;
                border: none;
                color: white;
                font-size: 24px;
                cursor: pointer;
                padding: 0;
                width: 30px;
                height: 30px;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 50%;
                transition: background-color 0.2s;
            }

            .aicare-close-button:hover {
                background-color: rgba(255,255,255,0.1);
            }

            .aicare-chat-messages {
                flex: 1;
                padding: 16px;
                overflow-y: auto;
                background: #f8f9fa;
            }

            .aicare-message {
                margin-bottom: 16px;
                animation: fadeInUp 0.3s ease;
            }

            @keyframes fadeInUp {
                from {
                    opacity: 0;
                    transform: translateY(10px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }

            .aicare-user-message {
                text-align: right;
            }

            .aicare-user-message .aicare-message-content {
                background: #667eea;
                color: white;
                padding: 12px 16px;
                border-radius: 18px 18px 4px 18px;
                display: inline-block;
                max-width: 80%;
                word-wrap: break-word;
            }

            .aicare-bot-message .aicare-message-content {
                background: white;
                color: #333;
                padding: 12px 16px;
                border-radius: 18px 18px 18px 4px;
                display: inline-block;
                max-width: 80%;
                word-wrap: break-word;
                box-shadow: 0 1px 2px rgba(0,0,0,0.1);
                position: relative;
            }

            .aicare-system-message .aicare-message-content {
                background: #fff3cd;
                color: #856404;
                padding: 8px 12px;
                border-radius: 8px;
                font-size: 12px;
                text-align: center;
                border: 1px solid #ffeaa7;
            }

            .aicare-message-time {
                font-size: 11px;
                color: #999;
                margin-top: 4px;
            }

            .aicare-user-message .aicare-message-time {
                text-align: right;
            }

            .aicare-confidence {
                position: absolute;
                top: -8px;
                right: -8px;
                width: 16px;
                height: 16px;
                border-radius: 50%;
                border: 2px solid white;
            }

            .aicare-confidence-high { background: #2ed573; }
            .aicare-confidence-medium { background: #ffa502; }
            .aicare-confidence-low { background: #ff6b6b; }

            .aicare-sensitive-warning {
                position: absolute;
                top: -8px;
                left: -8px;
                font-size: 12px;
            }

            .aicare-loading .aicare-typing-indicator {
                display: flex;
                gap: 4px;
            }

            .aicare-typing-indicator span {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #999;
                animation: typing 1.4s infinite ease-in-out;
            }

            .aicare-typing-indicator span:nth-child(1) { animation-delay: -0.32s; }
            .aicare-typing-indicator span:nth-child(2) { animation-delay: -0.16s; }

            @keyframes typing {
                0%, 80%, 100% { transform: scale(0.8); opacity: 0.5; }
                40% { transform: scale(1); opacity: 1; }
            }

            .aicare-chat-input {
                padding: 16px;
                background: white;
                border-top: 1px solid #eee;
                display: flex;
                gap: 8px;
            }

            .aicare-chat-input input {
                flex: 1;
                padding: 12px 16px;
                border: 1px solid #ddd;
                border-radius: 24px;
                outline: none;
                font-size: 14px;
            }

            .aicare-chat-input input:focus {
                border-color: #667eea;
            }

            .aicare-chat-input button {
                padding: 12px 20px;
                background: #667eea;
                color: white;
                border: none;
                border-radius: 24px;
                cursor: pointer;
                font-size: 14px;
                font-weight: 500;
                transition: background-color 0.2s;
            }

            .aicare-chat-input button:hover {
                background: #5a6fd8;
            }

            .aicare-chat-input button:disabled {
                background: #ccc;
                cursor: not-allowed;
            }

            /* 響應式設計 */
            @media (max-width: 480px) {
                #aicare-widget {
                    bottom: 10px;
                    right: 10px;
                    left: 10px;
                }
                
                .aicare-chat-window {
                    width: 100%;
                    height: 70vh;
                    bottom: 70px;
                    right: 0;
                }
            }
        `;

        const styleSheet = document.createElement('style');
        styleSheet.textContent = styles;
        document.head.appendChild(styleSheet);
    }

    // 綁定事件監聽器
    function bindEvents() {
        const chatButton = document.getElementById('aicare-chat-button');
        const chatWindow = document.getElementById('aicare-chat-window');
        const closeButton = document.getElementById('aicare-close-button');
        const sendButton = document.getElementById('aicare-send-button');
        const input = document.getElementById('aicare-input');

        // 開啟/關閉聊天視窗
        chatButton.addEventListener('click', () => {
            isOpen = !isOpen;
            chatWindow.style.display = isOpen ? 'flex' : 'none';
            
            if (isOpen) {
                input.focus();
                // 隱藏通知徽章
                document.getElementById('aicare-notification').style.display = 'none';
            }
        });

        closeButton.addEventListener('click', () => {
            isOpen = false;
            chatWindow.style.display = 'none';
        });

        // 發送訊息
        sendButton.addEventListener('click', () => {
            const message = input.value.trim();
            if (message) {
                handleSendMessage(message);
                input.value = '';
            }
        });

        // Enter 鍵發送
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const message = input.value.trim();
                if (message) {
                    handleSendMessage(message);
                    input.value = '';
                }
            }
        });

        // 點擊外部關閉
        document.addEventListener('click', (e) => {
            if (isOpen && !chatWindow.contains(e.target) && !chatButton.contains(e.target)) {
                isOpen = false;
                chatWindow.style.display = 'none';
            }
        });
    }

    // 初始化 Widget
    function init() {
        // 等待 DOM 載入完成
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
            return;
        }

        createStyles();
        createWidget();
        bindEvents();

        console.log('AICare Widget 已載入');
        
        // 初次開啟時的歡迎訊息
        setTimeout(() => {
            if (!isOpen) {
                document.getElementById('aicare-notification').style.display = 'block';
            }
        }, 3000);
    }

    // 公開 API
    window.AICareWidget = {
        open: () => {
            document.getElementById('aicare-chat-window').style.display = 'flex';
            document.getElementById('aicare-input').focus();
            isOpen = true;
        },
        close: () => {
            document.getElementById('aicare-chat-window').style.display = 'none';
            isOpen = false;
        },
        sendMessage: handleSendMessage,
        setUserInfo: saveUserInfo,
        getUserInfo: getUserInfo,
        getHistory: () => messageHistory
    };

    // 啟動 Widget
    init();

})();