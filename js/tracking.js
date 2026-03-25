/**
 * 無界茶台 - 用户行为追踪系统
 * 自动追踪：页面停留时间、点击次数、滚动深度
 */
(function() {
    'use strict';

    // 配置
    const CONFIG = {
        API_BASE: '/api/tracking',
        HEARTBEAT_INTERVAL: 30000,  // 心跳间隔 30秒
        SCROLL_TRACK_INTERVAL: 1000, // 滚动追踪间隔 1秒
        SESSION_KEY: '_wujie_session_id'
    };

    // 追踪数据
    const trackingData = {
        sessionId: null,
        pagePath: window.location.pathname,
        pageUrl: window.location.href,
        entryTime: Date.now(),
        clickCount: 0,
        clicks: [],
        maxScrollDepth: 0,
        isActive: true
    };

    // 工具函数
    const utils = {
        // 生成唯一ID
        generateId: function() {
            return Math.random().toString(36).substring(2, 15) + 
                   Math.random().toString(36).substring(2, 15);
        },

        // 获取或创建会话ID
        getSessionId: function() {
            let sessionId = sessionStorage.getItem(CONFIG.SESSION_KEY);
            if (!sessionId) {
                sessionId = this.generateId();
                sessionStorage.setItem(CONFIG.SESSION_KEY, sessionId);
            }
            return sessionId;
        },

        // 发送请求
        send: function(endpoint, data) {
            return fetch(CONFIG.API_BASE + endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
                keepalive: true
            }).catch(err => console.error('Tracking error:', err));
        },

        // 获取屏幕分辨率
        getScreenResolution: function() {
            return window.screen.width + 'x' + window.screen.height;
        },

        // 获取滚动深度百分比
        getScrollDepth: function() {
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            const docHeight = Math.max(
                document.body.scrollHeight,
                document.body.offsetHeight,
                document.documentElement.clientHeight,
                document.documentElement.scrollHeight,
                document.documentElement.offsetHeight
            );
            const winHeight = window.innerHeight;
            
            if (docHeight <= winHeight) return 100;
            
            const scrollPercent = (scrollTop / (docHeight - winHeight)) * 100;
            return Math.min(Math.round(scrollPercent), 100);
        },

        // 获取元素选择器
        getElementSelector: function(el) {
            if (el.id) return '#' + el.id;
            if (el.className) return '.' + el.className.split(' ')[0];
            return el.tagName.toLowerCase();
        }
    };

    // 追踪器
    const tracker = {
        // 初始化
        init: function() {
            trackingData.sessionId = utils.getSessionId();
            
            // 上报页面进入
            this.trackEntry();
            
            // 绑定事件
            this.bindEvents();
            
            // 启动心跳
            this.startHeartbeat();
            
            // 启动滚动追踪
            this.startScrollTracking();
            
            console.log('[Tracking] Initialized, session:', trackingData.sessionId);
        },

        // 上报页面进入
        trackEntry: function() {
            utils.send('/entry', {
                session_id: trackingData.sessionId,
                page_url: trackingData.pageUrl,
                page_path: trackingData.pagePath,
                referrer: document.referrer,
                screen_resolution: utils.getScreenResolution()
            });
        },

        // 上报页面离开
        trackExit: function() {
            const stayDuration = Math.round((Date.now() - trackingData.entryTime) / 1000);
            
            utils.send('/exit', {
                session_id: trackingData.sessionId,
                page_path: trackingData.pagePath,
                stay_duration: stayDuration,
                click_count: trackingData.clickCount,
                scroll_depth: trackingData.maxScrollDepth,
                click_details: trackingData.clicks
            });
            
            console.log('[Tracking] Exit tracked, duration:', stayDuration, 'clicks:', trackingData.clickCount);
        },

        // 上报点击
        trackClick: function(e) {
            trackingData.clickCount++;
            
            const clickInfo = {
                element: utils.getElementSelector(e.target),
                x: e.clientX,
                y: e.clientY,
                timestamp: Date.now()
            };
            
            trackingData.clicks.push(clickInfo);
            
            // 实时上报点击（可选，这里只存储，退出时上报）
            // utils.send('/click', {
            //     session_id: trackingData.sessionId,
            //     page_path: trackingData.pagePath,
            //     ...clickInfo
            // });
        },

        // 心跳
        heartbeat: function() {
            if (!trackingData.isActive) return;
            
            utils.send('/heartbeat', {
                session_id: trackingData.sessionId,
                page_path: trackingData.pagePath
            });
        },

        // 更新滚动深度
        updateScrollDepth: function() {
            const depth = utils.getScrollDepth();
            if (depth > trackingData.maxScrollDepth) {
                trackingData.maxScrollDepth = depth;
            }
        },

        // 绑定事件
        bindEvents: function() {
            // 点击追踪
            document.addEventListener('click', (e) => this.trackClick(e), true);
            
            // 页面离开前上报
            window.addEventListener('beforeunload', () => this.trackExit());
            window.addEventListener('pagehide', () => this.trackExit());
            
            // 页面可见性变化
            document.addEventListener('visibilitychange', () => {
                trackingData.isActive = !document.hidden;
                if (document.hidden) {
                    this.trackExit();
                } else {
                    // 重新进入页面，创建新会话
                    trackingData.sessionId = utils.generateId();
                    sessionStorage.setItem(CONFIG.SESSION_KEY, trackingData.sessionId);
                    trackingData.entryTime = Date.now();
                    trackingData.clickCount = 0;
                    trackingData.clicks = [];
                    trackingData.maxScrollDepth = 0;
                    this.trackEntry();
                }
            });
        },

        // 启动心跳
        startHeartbeat: function() {
            setInterval(() => this.heartbeat(), CONFIG.HEARTBEAT_INTERVAL);
        },

        // 启动滚动追踪
        startScrollTracking: function() {
            let scrollTimer;
            window.addEventListener('scroll', () => {
                clearTimeout(scrollTimer);
                scrollTimer = setTimeout(() => this.updateScrollDepth(), 100);
            }, { passive: true });
            
            // 定时更新
            setInterval(() => this.updateScrollDepth(), CONFIG.SCROLL_TRACK_INTERVAL);
        }
    };

    // 自动初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => tracker.init());
    } else {
        tracker.init();
    }

    // 暴露全局接口
    window.WujieTracker = tracker;
    window.WujieTrackingData = trackingData;

})();
