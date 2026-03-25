/**
 * 無界茶台 - 用户行为追踪
 * 功能：
 * 1. 生成访客唯一ID
 * 2. 解析设备信息
 * 3. 追踪页面停留时长
 * 4. 记录点击事件
 */
(function() {
    'use strict';
    
    const API_BASE = '/api';
    
    // 生成或获取访客ID
    function getVisitorId() {
        let visitorId = localStorage.getItem('wj_visitor_id');
        if (!visitorId) {
            visitorId = 'v_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            localStorage.setItem('wj_visitor_id', visitorId);
        }
        return visitorId;
    }
    
    // 生成会话ID
    function getSessionId() {
        let sessionId = sessionStorage.getItem('wj_session_id');
        if (!sessionId) {
            sessionId = 's_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            sessionStorage.setItem('wj_session_id', sessionId);
        }
        return sessionId;
    }
    
    // 解析User-Agent获取设备信息
    function getDeviceInfo() {
        const ua = navigator.userAgent;
        const info = {
            device_type: 'desktop',
            device_model: 'Unknown',
            os: 'Unknown',
            browser: 'Unknown'
        };
        
        // 判断设备类型
        if (/Mobile|Android|iPhone|iPad|iPod/i.test(ua)) {
            info.device_type = 'mobile';
        }
        if (/iPad/i.test(ua)) {
            info.device_type = 'tablet';
        }
        
        // 解析操作系统
        if (/Windows NT 10/.test(ua)) info.os = 'Windows 10';
        else if (/Windows NT 6.3/.test(ua)) info.os = 'Windows 8.1';
        else if (/Windows NT 6.2/.test(ua)) info.os = 'Windows 8';
        else if (/Windows NT 6.1/.test(ua)) info.os = 'Windows 7';
        else if (/Mac OS X/.test(ua)) info.os = 'macOS';
        else if (/iPhone|iPad|iPod/.test(ua)) {
            const match = ua.match(/OS (\d+)[._](\d+)/);
            info.os = match ? `iOS ${match[1]}.${match[2]}` : 'iOS';
        }
        else if (/Android/.test(ua)) {
            const match = ua.match(/Android (\d+\.?\d*)/);
            info.os = match ? `Android ${match[1]}` : 'Android';
        }
        
        // 解析浏览器
        if (/Chrome\/(\d+)/.test(ua) && !/Edg/.test(ua)) {
            const match = ua.match(/Chrome\/(\d+)/);
            info.browser = `Chrome ${match[1]}`;
        } else if (/Safari\/(\d+)/.test(ua) && /Apple Computer/.test(ua)) {
            info.browser = 'Safari';
        } else if (/Firefox\/(\d+)/.test(ua)) {
            const match = ua.match(/Firefox\/(\d+)/);
            info.browser = `Firefox ${match[1]}`;
        } else if (/Edg\/(\d+)/.test(ua)) {
            const match = ua.match(/Edg\/(\d+)/);
            info.browser = `Edge ${match[1]}`;
        }
        
        // 解析设备型号（简化版）
        if (/iPhone/.test(ua)) {
            if (/iPhone14,2/.test(ua)) info.device_model = 'iPhone 13 Pro';
            else if (/iPhone14,3/.test(ua)) info.device_model = 'iPhone 13 Pro Max';
            else if (/iPhone13,2/.test(ua)) info.device_model = 'iPhone 12';
            else if (/iPhone12,1/.test(ua)) info.device_model = 'iPhone 11';
            else info.device_model = 'iPhone';
        } else if (/iPad/.test(ua)) {
            info.device_model = 'iPad';
        } else if (/Android/.test(ua)) {
            // 尝试提取手机品牌
            const brands = ['Samsung', 'Huawei', 'Xiaomi', 'OPPO', 'vivo', 'OnePlus', 'Google'];
            for (const brand of brands) {
                if (ua.includes(brand)) {
                    info.device_model = brand;
                    break;
                }
            }
            if (info.device_model === 'Unknown') info.device_model = 'Android Phone';
        }
        
        return info;
    }
    
    // 发送追踪数据
    function track(action, details = {}, duration = 0) {
        const deviceInfo = getDeviceInfo();
        const data = {
            visitor_id: getVisitorId(),
            session_id: getSessionId(),
            action: action,
            details: details,
            page_url: window.location.href,
            referrer: document.referrer || '',
            duration: duration,
            ...deviceInfo
        };
        
        fetch(`${API_BASE}/logs/track`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        }).catch(err => console.error('Track error:', err));
    }
    
    // 页面加载时发送pageview
    function trackPageView() {
        track('pageview', {
            title: document.title,
            path: window.location.pathname
        });
    }
    
    // 追踪点击事件
    function trackClick(element) {
        const tagName = element.tagName;
        const id = element.id;
        const className = element.className;
        const text = element.innerText?.substring(0, 50) || '';
        
        track('click', {
            tag: tagName,
            id: id,
            class: className,
            text: text,
            path: getElementPath(element)
        });
    }
    
    // 获取元素路径
    function getElementPath(element) {
        const path = [];
        let current = element;
        while (current && current.tagName !== 'BODY') {
            let selector = current.tagName.toLowerCase();
            if (current.id) selector += `#${current.id}`;
            else if (current.className) selector += `.${current.className.split(' ')[0]}`;
            path.unshift(selector);
            current = current.parentElement;
        }
        return path.join(' > ');
    }
    
    // 页面停留时长追踪
    let pageStartTime = Date.now();
    let pageViews = 0;
    
    function trackStayTime() {
        const duration = Math.round((Date.now() - pageStartTime) / 1000);
        track('stay', { path: window.location.pathname }, duration);
    }
    
    // 初始化
    function init() {
        const deviceInfo = getDeviceInfo();
        
        // 会话开始
        fetch(`${API_BASE}/logs/session/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                session_id: getSessionId(),
                visitor_id: getVisitorId(),
                ...deviceInfo
            })
        }).catch(() => {});
        
        // 页面浏览
        trackPageView();
        pageViews++;
        
        // 监听点击事件
        document.addEventListener('click', function(e) {
            trackClick(e.target);
        });
        
        // 页面离开前记录停留时长
        window.addEventListener('beforeunload', function() {
            trackStayTime();
            
            // 结束会话
            const duration = Math.round((Date.now() - pageStartTime) / 1000);
            navigator.sendBeacon(`${API_BASE}/logs/session/end`, JSON.stringify({
                session_id: getSessionId(),
                duration: duration,
                page_views: pageViews
            }));
        });
        
        // 每30秒记录一次心跳（用于计算停留时长）
        setInterval(trackStayTime, 30000);
    }
    
    // DOM加载完成后初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    
    // 暴露全局方法（可选）
    window.wjTrack = track;
})();

// 获取访客信息（供预约提交使用）
function getVisitorInfo() {
    const deviceInfo = getDeviceInfo();
    return {
        visitor_id: getVisitorId(),
        session_id: getSessionId(),
        device_type: deviceInfo.device_type,
        device_model: deviceInfo.device_model,
        os: deviceInfo.os,
        browser: deviceInfo.browser,
        page_url: window.location.href
    };
}

// 暴露全局方法
window.wjTrack = track;
window.getVisitorInfo = getVisitorInfo;
