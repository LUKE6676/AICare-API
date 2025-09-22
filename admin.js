/**
 * AICare 後台管理系統 JavaScript
 * 版本: 1.0.0
 * 功能: 整合後端 API，提供完整的後台管理功能
 */

(function() {
    'use strict';

    // API 設定
    const API_BASE = "http://localhost:3000/api";
    
    // 全域狀態
    let currentConversationId = null;
    let currentEditingArticleId = null;
    let conversations = [];
    let articles = [];
    let settings = {};
    let isLoggedIn = false;
    let currentUser = null;

    // DOM 元素
    const elements = {
        // 導航
        sidebarLinks: document.querySelectorAll('.sidebar-nav a'),
        pageContents: document.querySelectorAll('.page-content'),
        
        // 登入
        loginModal: document.getElementById('login-modal'),
        loginForm: document.getElementById('login-form'),
        loginUsername: document.getElementById('login-username'),
        loginPassword: document.getElementById('login-password'),
        loginError: document.getElementById('login-error'),
        
        // 客服面板
        conversationList: document.getElementById('conversation-list'),
        conversationHeader: document.getElementById('conversation-header'),
        messageList: document.getElementById('message-list'),
        messageInputArea: document.getElementById('message-input-area'),
        agentMessageInput: document.getElementById('agent-message-input'),
        sendAgentMessageBtn: document.getElementById('send-agent-message'),
        sendAIReplyBtn: document.getElementById('send-ai-reply'),
        
        // 知識庫
        addArticleBtn: document.getElementById('add-article-btn'),
        articlesTableContainer: document.getElementById('articles-table-container'),
        articleModal: document.getElementById('article-modal'),
        articleForm: document.getElementById('article-form'),
        articleModalTitle: document.getElementById('article-modal-title'),
        articleTitle: document.getElementById('article-title'),
        articleCategory: document.getElementById('article-category'),
        articleTags: document.getElementById('article-tags'),
        articleContent: document.getElementById('article-content'),
        cancelArticleBtn: document.getElementById('cancel-article'),
        
        // 分析報表
        totalConversations: document.getElementById('total-conversations'),
        totalMessages: document.getElementById('total-messages'),
        todayConversations: document.getElementById('today-conversations'),
        activeConversations: document.getElementById('active-conversations'),
        statusChart: document.getElementById('status-chart'),
        
        // 設定
        settingsForm: document.getElementById('settings-form'),
        brandTone: document.getElementById('brand-tone'),
        replyLength: document.getElementById('reply-length'),
        offlineGreeting: document.getElementById('offline-greeting'),
        timeoutReply: document.getElementById('timeout-reply')
    };

    // API 呼叫輔助函數
    async function apiCall(endpoint, options = {}) {
        try {
            const token = getAuthToken();
            const headers = {
                'Content-Type': 'application/json',
                ...options.headers
            };

            // 如果有 JWT Token，加入 Authorization header
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch(`${API_BASE}${endpoint}`, {
                headers,
                ...options
            });

            if (!response.ok) {
                // 如果是 401 錯誤，可能是 token 過期，導向登入頁面
                if (response.status === 401 || response.status === 403) {
                    handleAuthError();
                    return;
                }
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('API 呼叫失敗:', error);
            showToast('API 呼叫失敗: ' + error.message, 'error');
            throw error;
        }
    }

    // 取得儲存的認證 Token
    function getAuthToken() {
        return sessionStorage.getItem('aicare_admin_token');
    }

    // 儲存認證 Token
    function setAuthToken(token) {
        sessionStorage.setItem('aicare_admin_token', token);
    }

    // 清除認證 Token
    function clearAuthToken() {
        sessionStorage.removeItem('aicare_admin_token');
        sessionStorage.removeItem('aicare_admin_user');
    }

    // 處理認證錯誤
    function handleAuthError() {
        clearAuthToken();
        isLoggedIn = false;
        currentUser = null;
        showLoginModal();
        showToast('登入已過期，請重新登入', 'warning');
    }

    // Toast 通知系統
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        // 顯示動畫
        setTimeout(() => toast.classList.add('show'), 100);

        // 自動隱藏
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => document.body.removeChild(toast), 300);
        }, 3000);
    }

    // 頁面導航
    function initNavigation() {
        elements.sidebarLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const targetPage = link.dataset.page;
                showPage(targetPage);
                
                // 更新活躍狀態
                elements.sidebarLinks.forEach(l => l.classList.remove('active'));
                link.classList.add('active');
            });
        });
    }

    function showPage(pageId) {
        elements.pageContents.forEach(page => {
            page.classList.remove('active');
        });
        
        const targetPage = document.getElementById(pageId);
        if (targetPage) {
            targetPage.classList.add('active');
            
            // 載入頁面資料
            switch(pageId) {
                case 'customer-service':
                    loadConversations();
                    break;
                case 'knowledge-base':
                    loadArticles();
                    break;
                case 'analytics':
                    loadAnalytics();
                    break;
                case 'settings':
                    loadSettings();
                    break;
            }
        }
    }

    // ==================== 客服面板功能 ====================
    
    async function loadConversations() {
        try {
            elements.conversationList.innerHTML = '<div class="loading" style="margin: 20px auto;"></div>';
            
            const response = await apiCall('/conversations');
            conversations = response.data || response;
            
            renderConversationList();
        } catch (error) {
            elements.conversationList.innerHTML = '<p style="text-align: center; color: #666;">載入對話失敗</p>';
        }
    }

    function renderConversationList() {
        if (!conversations || conversations.length === 0) {
            elements.conversationList.innerHTML = '<p style="text-align: center; color: #666;">暫無對話</p>';
            return;
        }

        const html = conversations.map(conv => `
            <div class="conversation-item" data-id="${conv._id}" style="
                padding: 15px;
                border: 1px solid #eee;
                border-radius: 6px;
                margin-bottom: 10px;
                cursor: pointer;
                transition: all 0.3s ease;
            " onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background='white'">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <strong>${conv.customerId?.name || '匿名用戶'}</strong>
                    <span class="status-badge status-${conv.status}">${getStatusText(conv.status)}</span>
                </div>
                <div style="font-size: 12px; color: #666;">
                    ${conv.channel} • ${conv.priority} • ${formatDate(conv.updatedAt)}
                </div>
                ${conv.tags && conv.tags.length > 0 ? `
                    <div style="margin-top: 8px;">
                        ${conv.tags.map(tag => `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 6px; border-radius: 10px; font-size: 11px; margin-right: 5px;">${tag}</span>`).join('')}
                    </div>
                ` : ''}
            </div>
        `).join('');

        elements.conversationList.innerHTML = html;

        // 綁定點擊事件
        document.querySelectorAll('.conversation-item').forEach(item => {
            item.addEventListener('click', () => {
                const conversationId = item.dataset.id;
                selectConversation(conversationId);
                
                // 更新選中狀態
                document.querySelectorAll('.conversation-item').forEach(i => {
                    i.style.background = 'white';
                    i.style.borderColor = '#eee';
                });
                item.style.background = '#e3f2fd';
                item.style.borderColor = '#3498db';
            });
        });
    }

    async function selectConversation(conversationId) {
        currentConversationId = conversationId;
        const conversation = conversations.find(c => c._id === conversationId);
        
        if (!conversation) return;

        // 更新對話標題
        elements.conversationHeader.innerHTML = `
            <h3>${conversation.customerId?.name || '匿名用戶'}</h3>
            <p style="color: #666; font-size: 14px;">
                ${conversation.customerId?.email || ''} • 
                <span class="status-badge status-${conversation.status}">${getStatusText(conversation.status)}</span>
            </p>
        `;

        // 載入訊息
        await loadMessages(conversationId);
        
        // 顯示輸入區域
        elements.messageInputArea.style.display = 'block';
    }

    async function loadMessages(conversationId) {
        try {
            elements.messageList.innerHTML = '<div class="loading" style="margin: 20px auto;"></div>';
            
            const response = await apiCall(`/conversations/${conversationId}/messages`);
            const messages = response.data || response;
            
            renderMessages(messages);
        } catch (error) {
            elements.messageList.innerHTML = '<p style="text-align: center; color: #666;">載入訊息失敗</p>';
        }
    }

    function renderMessages(messages) {
        if (!messages || messages.length === 0) {
            elements.messageList.innerHTML = '<p style="text-align: center; color: #666;">暫無訊息</p>';
            return;
        }

        const html = messages.map(msg => `
            <div style="margin-bottom: 15px; ${msg.role === 'user' ? 'text-align: right;' : ''}">
                <div style="
                    display: inline-block;
                    max-width: 70%;
                    padding: 10px 15px;
                    border-radius: 18px;
                    ${msg.role === 'user' 
                        ? 'background: #3498db; color: white; border-bottom-right-radius: 4px;' 
                        : 'background: white; color: #333; border: 1px solid #eee; border-bottom-left-radius: 4px;'
                    }
                ">
                    ${msg.content}
                </div>
                <div style="font-size: 11px; color: #999; margin-top: 5px;">
                    ${msg.role === 'user' ? '用戶' : msg.role === 'agent' ? '客服' : 'AI'} • ${formatTime(msg.createdAt)}
                </div>
            </div>
        `).join('');

        elements.messageList.innerHTML = html;
        elements.messageList.scrollTop = elements.messageList.scrollHeight;
    }

    // 使用 SSE 串流發送 AI 回覆
    async function sendAIReplyStream(conversationId, userMessage) {
        try {
            // 顯示「正在輸入...」指示器
            const typingIndicator = showTypingIndicator();

            const response = await fetch(`${API_BASE}/ai/stream`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getAuthToken()}`
                },
                body: JSON.stringify({
                    conversationId: conversationId,
                    userMessage: userMessage
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            // 建立串流訊息容器
            const streamMessageId = createStreamingMessage();
            let fullReply = '';

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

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
                                updateStreamingMessage(streamMessageId, fullReply);
                            } else if (event === 'done') {
                                // 移除「正在輸入...」指示器
                                removeTypingIndicator(typingIndicator);
                                
                                // 完成串流訊息
                                completeStreamingMessage(streamMessageId, data.fullReply || fullReply);
                                
                                // 重新載入訊息以確保同步
                                setTimeout(() => loadMessages(conversationId), 500);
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
            showToast('AI 回覆失敗', 'error');
            removeTypingIndicator();
        }
    }

    // 顯示「正在輸入...」指示器
    function showTypingIndicator() {
        const messageList = elements.messageList;
        const typingDiv = document.createElement('div');
        typingDiv.className = 'message-item bot-message typing-indicator';
        typingDiv.innerHTML = `
            <div class="message-content">
                <div class="typing-animation">
                    <span>AI 正在輸入</span>
                    <div class="typing-dots">
                        <span></span>
                        <span></span>
                        <span></span>
                    </div>
                </div>
            </div>
        `;
        messageList.appendChild(typingDiv);
        messageList.scrollTop = messageList.scrollHeight;
        return typingDiv;
    }

    // 移除「正在輸入...」指示器
    function removeTypingIndicator(indicator) {
        if (indicator && indicator.parentNode) {
            indicator.parentNode.removeChild(indicator);
        } else {
            // 如果沒有指定指示器，移除所有打字指示器
            const indicators = elements.messageList.querySelectorAll('.typing-indicator');
            indicators.forEach(el => el.remove());
        }
    }

    // 建立串流訊息容器
    function createStreamingMessage() {
        const messageList = elements.messageList;
        const messageDiv = document.createElement('div');
        const messageId = 'stream-' + Date.now();
        messageDiv.id = messageId;
        messageDiv.className = 'message-item bot-message streaming-message';
        messageDiv.innerHTML = `
            <div class="message-content">
                <span class="streaming-text"></span>
                <span class="cursor">|</span>
            </div>
        `;
        messageList.appendChild(messageDiv);
        messageList.scrollTop = messageList.scrollHeight;
        return messageId;
    }

    // 更新串流訊息內容
    function updateStreamingMessage(messageId, content) {
        const messageElement = document.getElementById(messageId);
        if (messageElement) {
            const textElement = messageElement.querySelector('.streaming-text');
            if (textElement) {
                textElement.textContent = content;
                elements.messageList.scrollTop = elements.messageList.scrollHeight;
            }
        }
    }

    // 完成串流訊息
    function completeStreamingMessage(messageId, content) {
        const messageElement = document.getElementById(messageId);
        if (messageElement) {
            // 移除串流樣式和游標
            messageElement.classList.remove('streaming-message');
            const cursor = messageElement.querySelector('.cursor');
            if (cursor) cursor.remove();
            
            // 更新最終內容
            const textElement = messageElement.querySelector('.streaming-text');
            if (textElement) {
                textElement.textContent = content;
                textElement.classList.remove('streaming-text');
            }
        }
    }

    // 發送 AI 回覆
    async function sendAIReply() {
        if (!currentConversationId) {
            showToast('請先選擇一個對話', 'warning');
            return;
        }

        // 取得最後一則使用者訊息
        const messages = await getConversationMessages(currentConversationId);
        const lastUserMessage = messages.reverse().find(msg => msg.role === 'user');
        
        if (!lastUserMessage) {
            showToast('找不到使用者訊息', 'warning');
            return;
        }

        // 使用 SSE 串流發送 AI 回覆
        await sendAIReplyStream(currentConversationId, lastUserMessage.content);
    }

    // 取得對話訊息
    async function getConversationMessages(conversationId) {
        try {
            const response = await apiCall(`/conversations/${conversationId}/messages`);
            return response.data || response;
        } catch (error) {
            console.error('取得訊息失敗:', error);
            return [];
        }
    }

    async function sendAgentMessage() {
        const message = elements.agentMessageInput.value.trim();
        if (!message || !currentConversationId) return;

        try {
            // 儲存訊息
            await apiCall(`/conversations/${currentConversationId}/messages`, {
                method: 'POST',
                body: JSON.stringify({
                    role: 'agent',
                    content: message
                })
            });

            // 清空輸入框
            elements.agentMessageInput.value = '';
            
            // 重新載入訊息
            await loadMessages(currentConversationId);
            
            showToast('訊息發送成功', 'success');
        } catch (error) {
            showToast('發送訊息失敗', 'error');
        }
    }

    // ==================== 知識庫功能 ====================
    
    async function loadArticles() {
        try {
            elements.articlesTableContainer.innerHTML = '<div class="loading" style="margin: 20px auto;"></div>';
            
            const response = await apiCall('/articles');
            articles = response.data || response;
            
            renderArticlesTable();
        } catch (error) {
            elements.articlesTableContainer.innerHTML = '<p style="text-align: center; color: #666;">載入文章失敗</p>';
        }
    }

    function renderArticlesTable() {
        if (!articles || articles.length === 0) {
            elements.articlesTableContainer.innerHTML = '<p style="text-align: center; color: #666;">暫無文章</p>';
            return;
        }

        const html = `
            <table class="table">
                <thead>
                    <tr>
                        <th>標題</th>
                        <th>分類</th>
                        <th>標籤</th>
                        <th>建立時間</th>
                        <th>操作</th>
                    </tr>
                </thead>
                <tbody>
                    ${articles.map(article => `
                        <tr>
                            <td><strong>${article.title}</strong></td>
                            <td>${article.category}</td>
                            <td>
                                ${article.tags ? article.tags.map(tag => 
                                    `<span style="background: #e3f2fd; color: #1976d2; padding: 2px 6px; border-radius: 10px; font-size: 11px; margin-right: 5px;">${tag}</span>`
                                ).join('') : ''}
                            </td>
                            <td>${formatDate(article.createdAt)}</td>
                            <td>
                                <button class="btn btn-secondary" onclick="editArticle('${article._id}')" style="margin-right: 5px; padding: 5px 10px; font-size: 12px;">編輯</button>
                                <button class="btn btn-danger" onclick="deleteArticle('${article._id}')" style="padding: 5px 10px; font-size: 12px;">刪除</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;

        elements.articlesTableContainer.innerHTML = html;
    }

    function showArticleModal(article = null) {
        currentEditingArticleId = article ? article._id : null;
        
        elements.articleModalTitle.textContent = article ? '編輯文章' : '新增文章';
        elements.articleTitle.value = article ? article.title : '';
        elements.articleCategory.value = article ? article.category : '';
        elements.articleTags.value = article && article.tags ? article.tags.join(', ') : '';
        elements.articleContent.value = article ? article.content : '';
        
        elements.articleModal.style.display = 'block';
    }

    function hideArticleModal() {
        elements.articleModal.style.display = 'none';
        currentEditingArticleId = null;
    }

    async function saveArticle(formData) {
        try {
            const articleData = {
                title: formData.get('title'),
                category: formData.get('category'),
                tags: formData.get('tags').split(',').map(tag => tag.trim()).filter(tag => tag),
                content: formData.get('content')
            };

            if (currentEditingArticleId) {
                // 更新文章
                await apiCall(`/articles/${currentEditingArticleId}`, {
                    method: 'PUT',
                    body: JSON.stringify(articleData)
                });
                showToast('文章更新成功', 'success');
            } else {
                // 新增文章
                await apiCall('/articles', {
                    method: 'POST',
                    body: JSON.stringify(articleData)
                });
                showToast('文章新增成功', 'success');
            }

            hideArticleModal();
            await loadArticles();
        } catch (error) {
            showToast('儲存文章失敗', 'error');
        }
    }

    // 全域函數供 HTML 呼叫
    window.editArticle = async function(articleId) {
        const article = articles.find(a => a._id === articleId);
        if (article) {
            showArticleModal(article);
        }
    };

    window.deleteArticle = async function(articleId) {
        if (!confirm('確定要刪除這篇文章嗎？')) return;

        try {
            await apiCall(`/articles/${articleId}`, {
                method: 'DELETE'
            });
            showToast('文章刪除成功', 'success');
            await loadArticles();
        } catch (error) {
            showToast('刪除文章失敗', 'error');
        }
    };

    // ==================== 分析報表功能 ====================
    
    async function loadAnalytics() {
        try {
            // 載入對話資料
            const conversationsResponse = await apiCall('/conversations');
            const allConversations = conversationsResponse.data || conversationsResponse;
            
            // 載入訊息資料
            const messagesResponse = await apiCall('/messages');
            const allMessages = messagesResponse.data || messagesResponse;
            
            // 計算統計資料
            calculateAnalytics(allConversations, allMessages);
        } catch (error) {
            showToast('載入分析資料失敗', 'error');
        }
    }

    function calculateAnalytics(conversations, messages) {
        // 總對話數
        elements.totalConversations.textContent = conversations.length;
        
        // 總訊息數
        elements.totalMessages.textContent = messages.length;
        
        // 今日對話數
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayConversations = conversations.filter(conv => 
            new Date(conv.createdAt) >= today
        );
        elements.todayConversations.textContent = todayConversations.length;
        
        // 活躍對話數
        const activeConversations = conversations.filter(conv => 
            conv.status === 'open' || conv.status === 'pending'
        );
        elements.activeConversations.textContent = activeConversations.length;
        
        // 狀態分布圖表
        renderStatusChart(conversations);
    }

    function renderStatusChart(conversations) {
        const statusCounts = conversations.reduce((acc, conv) => {
            acc[conv.status] = (acc[conv.status] || 0) + 1;
            return acc;
        }, {});

        const statusLabels = {
            'open': '進行中',
            'pending': '等待中',
            'resolved': '已解決',
            'closed': '已關閉'
        };

        const html = Object.entries(statusCounts).map(([status, count]) => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #eee;">
                <span class="status-badge status-${status}">${statusLabels[status] || status}</span>
                <span style="font-weight: bold;">${count}</span>
            </div>
        `).join('');

        elements.statusChart.innerHTML = html || '<p style="text-align: center; color: #666;">暫無資料</p>';
    }

    // ==================== 系統設定功能 ====================
    
    async function loadSettings() {
        try {
            const response = await apiCall('/settings');
            settings = response.data || response;
            
            // 填入表單
            if (settings) {
                elements.brandTone.value = settings.brandTone || 'friendly';
                elements.replyLength.value = settings.replyLength || 'medium';
                elements.offlineGreeting.value = settings.offlineGreeting || '';
                elements.timeoutReply.value = settings.timeoutReply || '';
            }
        } catch (error) {
            showToast('載入設定失敗', 'error');
        }
    }

    async function saveSettings(formData) {
        try {
            const settingsData = {
                brandTone: formData.get('brandTone'),
                replyLength: formData.get('replyLength'),
                offlineGreeting: formData.get('offlineGreeting'),
                timeoutReply: formData.get('timeoutReply')
            };

            await apiCall('/settings', {
                method: 'PUT',
                body: JSON.stringify(settingsData)
            });

            showToast('設定儲存成功', 'success');
        } catch (error) {
            showToast('儲存設定失敗', 'error');
        }
    }

    // ==================== 輔助函數 ====================
    
    function getStatusText(status) {
        const statusMap = {
            'open': '進行中',
            'pending': '等待中',
            'resolved': '已解決',
            'closed': '已關閉'
        };
        return statusMap[status] || status;
    }

    function formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('zh-TW') + ' ' + date.toLocaleTimeString('zh-TW', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function formatTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleTimeString('zh-TW', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // ==================== 登入認證功能 ====================
    
    // 顯示登入模態框
    function showLoginModal() {
        if (elements.loginModal) {
            elements.loginModal.style.display = 'block';
            if (elements.loginUsername) {
                elements.loginUsername.focus();
            }
        }
    }

    // 隱藏登入模態框
    function hideLoginModal() {
        if (elements.loginModal) {
            elements.loginModal.style.display = 'none';
            if (elements.loginError) {
                elements.loginError.style.display = 'none';
            }
            if (elements.loginForm) {
                elements.loginForm.reset();
            }
        }
    }

    // 處理登入
    async function handleLogin(formData) {
        try {
            const loginData = {
                username: formData.get('username'),
                password: formData.get('password')
            };

            const response = await fetch(`${API_BASE}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(loginData)
            });

            const result = await response.json();

            if (result.success) {
                // 儲存 token 和使用者資訊
                setAuthToken(result.data.token);
                sessionStorage.setItem('aicare_admin_user', JSON.stringify(result.data.user));
                
                isLoggedIn = true;
                currentUser = result.data.user;
                
                hideLoginModal();
                showToast('登入成功', 'success');
                
                // 重新載入當前頁面資料
                const activePage = document.querySelector('.sidebar-nav a.active');
                if (activePage) {
                    const pageId = activePage.dataset.page;
                    showPage(pageId);
                }
            } else {
                if (elements.loginError) {
                    elements.loginError.textContent = result.message || '登入失敗';
                    elements.loginError.style.display = 'block';
                }
            }

        } catch (error) {
            console.error('登入錯誤:', error);
            if (elements.loginError) {
                elements.loginError.textContent = '登入過程發生錯誤';
                elements.loginError.style.display = 'block';
            }
        }
    }

    // 檢查登入狀態
    function checkAuthStatus() {
        const token = getAuthToken();
        const userInfo = sessionStorage.getItem('aicare_admin_user');
        
        if (token && userInfo) {
            try {
                currentUser = JSON.parse(userInfo);
                isLoggedIn = true;
                return true;
            } catch (error) {
                console.error('解析使用者資訊失敗:', error);
                clearAuthToken();
            }
        }
        
        isLoggedIn = false;
        currentUser = null;
        return false;
    }

    // 登出
    function logout() {
        clearAuthToken();
        isLoggedIn = false;
        currentUser = null;
        showLoginModal();
        showToast('已登出', 'info');
    }

    // ==================== 事件綁定 ====================
    
    function bindEvents() {
        // 登入相關事件
        if (elements.loginForm) {
            elements.loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                handleLogin(formData);
            });
        }

        // 登入模態框外部點擊關閉
        if (elements.loginModal) {
            elements.loginModal.addEventListener('click', (e) => {
                if (e.target === elements.loginModal) {
                    hideLoginModal();
                }
            });
        }

        // 客服面板事件
        if (elements.sendAgentMessageBtn) {
            elements.sendAgentMessageBtn.addEventListener('click', sendAgentMessage);
        }
        
        if (elements.sendAIReplyBtn) {
            elements.sendAIReplyBtn.addEventListener('click', sendAIReply);
        }
        
        if (elements.agentMessageInput) {
            elements.agentMessageInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendAgentMessage();
                }
            });
        }

        // 知識庫事件
        if (elements.addArticleBtn) {
            elements.addArticleBtn.addEventListener('click', () => showArticleModal());
        }
        
        if (elements.cancelArticleBtn) {
            elements.cancelArticleBtn.addEventListener('click', hideArticleModal);
        }
        
        if (elements.articleForm) {
            elements.articleForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                saveArticle(formData);
            });
        }

        // 設定頁面事件
        if (elements.settingsForm) {
            elements.settingsForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                saveSettings(formData);
            });
        }

        // 模態框外部點擊關閉
        if (elements.articleModal) {
            elements.articleModal.addEventListener('click', (e) => {
                if (e.target === elements.articleModal) {
                    hideArticleModal();
                }
            });
        }
    }

    // ==================== 初始化 ====================
    
    function init() {
        // 等待 DOM 載入完成
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
            return;
        }

        // 檢查登入狀態
        if (!checkAuthStatus()) {
            showLoginModal();
        }

        initNavigation();
        bindEvents();
        
        console.log('AICare 後台管理系統已載入');
        showToast('系統載入完成', 'success');
    }

    // 啟動系統
    init();

})();