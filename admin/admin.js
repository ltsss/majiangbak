// 無界茶台后台管理系统 JavaScript
const API_BASE = '/api';
let token = localStorage.getItem('token');
let currentUser = null;
let isAdmin = false;
let usersCache = [];
let currentCustomerId = null;
let currentCustomerData = null;
let customersPagination = { page: 1, totalPages: 1 };

// 初始化
if (token) {
    const payload = JSON.parse(atob(token.split('.')[1]));
    currentUser = payload;
    isAdmin = payload.role === 'admin';
    showAdmin();
    setupPermissions();
    loadDashboard();
}

// 登录
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginBtn');
    btn.disabled = true; btn.textContent = '登录中...';
    try {
        const res = await fetch(\`\${API_BASE}/auth/login\`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: document.getElementById('username').value, password: document.getElementById('password').value })
        });
        const data = await res.json();
        if (data.success) {
            token = data.data.token; localStorage.setItem('token', token);
            currentUser = data.data.user;
            isAdmin = currentUser.role === 'admin';
            showAdmin(); setupPermissions(); loadDashboard(); showToast('登录成功', 'success');
        } else { showToast(data.message || '登录失败', 'error'); }
    } catch (err) { showToast('网络错误', 'error'); }
    finally { btn.disabled = false; btn.textContent = '登录'; }
});

function showAdmin() { document.getElementById('loginPage').classList.add('hidden'); document.getElementById('adminLayout').style.display = 'block'; }
function logout() { localStorage.removeItem('token'); token = null; location.reload(); }
function refreshData() { const page = document.querySelector('.nav-item.active').dataset.page; if (page === 'dashboard') loadDashboard(); if (page === 'customers') loadCustomers(); if (page === 'unassigned') loadUnassigned(); if (page === 'sales') loadSales(); if (page === 'visitors') loadVisitors(); if (page === 'users') loadUsers(); }

function setupPermissions() {
    if (!isAdmin) {
        document.querySelectorAll('.admin-only').forEach(el => el.style.display = 'none');
        document.getElementById('salesRanking').parentElement.style.display = 'none';
    }
    if (currentUser) {
        document.getElementById('currentUserName').textContent = currentUser.name || currentUser.username;
        document.querySelector('.user-avatar').textContent = (currentUser.name || currentUser.username)?.[0] || '用';
    }
}

document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => { document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active')); item.classList.add('active'); showPage(item.dataset.page); });
});

function showPage(page) {
    document.querySelectorAll('[id\$="Page"]').forEach(p => p.classList.add('hidden')); document.getElementById(page + 'Page').classList.remove('hidden');
    const titles = { dashboard: '首页仪表盘', customers: '客户管理', unassigned: '待分配客户', sales: '销售团队', visitors: '访客追踪', users: '账号管理' };
    document.getElementById('pageTitle').textContent = titles[page];
    if (page === 'dashboard') loadDashboard(); if (page === 'customers') loadCustomers(); if (page === 'unassigned') loadUnassigned(); if (page === 'sales') loadSales(); if (page === 'visitors') loadVisitors(); if (page === 'users') loadUsers();
}

async function loadDashboard() {
    try {
        const res = await fetch(\`\${API_BASE}/admin/dashboard\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            document.getElementById('statTodayBookings').textContent = data.data.today_new || 0;
            document.getElementById('statUnassigned').textContent = data.data.unassigned || 0;
            document.getElementById('statTodayVisitors').textContent = data.data.today_visitors || 0;
            document.getElementById('statTotalBookings').textContent = data.data.total_bookings || 0;
        }
    } catch (err) { console.error('加载仪表盘失败:', err); }
}

async function loadCustomers(page = 1) {
    try {
        const status = document.getElementById('customerStatusFilter').value;
        const search = document.getElementById('customerSearch')?.value?.trim() || '';
        let url = \`\${API_BASE}/bookings?page=\${page}&limit=10\`;
        if (status) url += \`&status=\${status}\`;
        if (search) url += \`&search=\${encodeURIComponent(search)}\`;
        
        const res = await fetch(url, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            const tbody = document.getElementById('customersTable');
            tbody.innerHTML = data.data.map(b => {
                // 判断是否可以修改状态（自己的客户或管理员）
                const canEditStatus = isAdmin || (b.handler_id === currentUser.id);
                const statusSelect = canEditStatus 
                    ? \`<select class="status-select tag tag-\${b.status}" onchange="quickUpdateStatus(\${b.id}, this.value, '\${b.status}')" onclick="event.stopPropagation()">
                        <option value="pending" \${b.status === 'pending' ? 'selected' : ''}>待跟进</option>
                        <option value="contacted" \${b.status === 'contacted' ? 'selected' : ''}>已联系</option>
                        <option value="intention" \${b.status === 'intention' ? 'selected' : ''}>有意向</option>
                        <option value="quoted" \${b.status === 'quoted' ? 'selected' : ''}>已报价</option>
                        <option value="negotiating" \${b.status === 'negotiating' ? 'selected' : ''}>谈判中</option>
                        <option value="closed" \${b.status === 'closed' ? 'selected' : ''}>已成交</option>
                        <option value="lost" \${b.status === 'lost' ? 'selected' : ''}>已流失</option>
                       </select>\`
                    : \`<span class="tag tag-\${b.status}">\${statusText(b.status)}</span>\`;
                
                return \`<tr>
                    <td>\${b.id}</td>
                    <td>\${b.customer_name}</td>
                    <td>\${b.customer_phone}</td>
                    <td>\${b.product_series}</td>
                    <td>\${b.handler_name || '<span style="color:#999">未分配</span>'}</td>
                    <td>\${statusSelect}</td>
                    <td>\${formatDate(b.created_at)}</td>
                    <td><button class="btn-sm" onclick="event.stopPropagation(); viewCustomer(\${b.id})">查看</button></td>
                </tr>\`;
            }).join('') || '<tr><td colspan="8" style="text-align:center;color:#999;">暂无数据</td></tr>';
            
            customersPagination = data.pagination || { page: 1, totalPages: 1 };
            renderPagination('customersPagination', customersPagination, loadCustomers);
        }
    } catch (err) { console.error('加载客户失败:', err); }
}

// 快捷更新客户状态（列表页）
async function quickUpdateStatus(bookingId, newStatus, oldStatus) {
    if (newStatus === oldStatus) return;
    
    const confirmed = confirm(\`确定将客户状态从「\${statusText(oldStatus)}」变更为「\${statusText(newStatus)}」吗？\`);
    if (!confirmed) {
        loadCustomers(customersPagination.page);
        return;
    }
    
    try {
        const res = await fetch(\`\${API_BASE}/bookings/\${bookingId}/status\`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json', 
                'Authorization': \`Bearer \${token}\` 
            },
            body: JSON.stringify({ 
                status: newStatus,
                remark: ''
            })
        });
        const data = await res.json();
        
        if (data.success) {
            showToast('状态更新成功', 'success');
            loadCustomers(customersPagination.page);
        } else {
            showToast(data.message || '更新失败', 'error');
            loadCustomers(customersPagination.page);
        }
    } catch (err) {
        console.error('更新状态失败:', err);
        showToast('网络错误', 'error');
        loadCustomers(customersPagination.page);
    }
}

// 在详情页更新客户状态（带备注）
async function updateCustomerStatus(bookingId, newStatus, oldStatus) {
    if (newStatus === oldStatus) return;
    
    const remark = document.getElementById('statusRemark')?.value?.trim() || '';
    
    try {
        const res = await fetch(\`\${API_BASE}/bookings/\${bookingId}/status\`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json', 
                'Authorization': \`Bearer \${token}\` 
            },
            body: JSON.stringify({ 
                status: newStatus,
                remark: remark
            })
        });
        const data = await res.json();
        
        if (data.success) {
            showToast('状态更新成功', 'success');
            viewCustomer(bookingId);
            loadCustomers(customersPagination.page);
        } else {
            showToast(data.message || '更新失败', 'error');
        }
    } catch (err) {
        console.error('更新状态失败:', err);
        showToast('网络错误', 'error');
    }
}

async function loadUnassigned() {
    try {
        const res = await fetch(\`\${API_BASE}/admin/bookings/unassigned\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            const tbody = document.getElementById('unassignedTable');
            tbody.innerHTML = data.data.map(b => \`<tr><td>\${b.id}</td><td>\${b.customer_name}</td><td>\${b.customer_phone}</td><td>\${b.product_series}</td><td>\${formatDate(b.created_at)}</td><td><button class="btn-sm">分配</button></td></tr>\`).join('') || '<tr><td colspan="6" style="text-align:center;color:#999;">暂无待分配客户</td></tr>';
        }
    } catch (err) { console.error('加载待分配客户失败:', err); }
}

async function loadSales() {
    try {
        const res = await fetch(\`\${API_BASE}/admin/sales\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            const tbody = document.getElementById('salesTable');
            tbody.innerHTML = data.data.map(s => \`<tr><td>\${s.id}</td><td>\${s.name}</td><td>\${s.phone || '-'}</td><td>\${s.is_active ? '在职' : '离职'}</td><td><button class="btn-sm">编辑</button></td></tr>\`).join('') || '<tr><td colspan="5" style="text-align:center;color:#999;">暂无数据</td></tr>';
        }
    } catch (err) { console.error('加载销售失败:', err); }
}

async function loadVisitors() {
    try {
        const res = await fetch(\`\${API_BASE}/logs/stats\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            document.getElementById('visitorUV').textContent = data.data.uv || 0;
            document.getElementById('visitorPV').textContent = data.data.pv || 0;
            document.getElementById('visitorDuration').textContent = formatDuration(data.data.avg_duration);
            const mobileCount = data.data.device_distribution?.find(d => d.device_type === 'mobile')?.count || 0;
            const total = data.data.uv || 1;
            document.getElementById('visitorMobile').textContent = Math.round(mobileCount / total * 100) + '%';
        }
        const listRes = await fetch(\`\${API_BASE}/logs?page=1&limit=20\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const listData = await listRes.json();
        if (listData.success) {
            const tbody = document.getElementById('visitorsTable');
            tbody.innerHTML = listData.data.map(v => \`<tr><td>\${v.visitor_id?.substring(0, 16) || '-'}</td><td>\${v.device_type || '-'}</td><td>\${v.device_model || '-'}</td><td>\${v.os || '-'}</td><td>\${v.browser || '-'}</td><td>\${v.ip_address || '-'}</td><td>\${formatLocation(v)}</td><td>\${formatDate(v.created_at)}</td></tr>\`).join('') || '<tr><td colspan="8" style="text-align:center;color:#999;">暂无访客数据</td></tr>';
        }
    } catch (err) { console.error('加载访客失败:', err); }
}

async function loadUsers() {
    try {
        const res = await fetch(\`\${API_BASE}/auth/users\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            usersCache = data.data || [];
            const tbody = document.getElementById('usersTable');
            tbody.innerHTML = data.data.map(u => \`<tr><td>\${u.id}</td><td>\${u.username}</td><td>\${u.name || '-'}</td><td><span class="tag tag-\${u.role}">\${u.role === 'admin' ? '管理员' : '销售'}</span></td><td>\${u.phone || '-'}</td><td>\${u.is_active ? '正常' : '禁用'}</td><td>\${formatDate(u.created_at)}</td><td><button class="btn-sm" onclick="editUser(\${u.id})">编辑</button></td></tr>\`).join('') || '<tr><td colspan="8" style="text-align:center;color:#999;">暂无用户</td></tr>';
        }
    } catch (err) { console.error('加载用户失败:', err); }
}

// 账号管理
function openUserModal(isEdit = false) {
    document.getElementById('userModal').classList.add('show');
    document.getElementById('modalTitle').textContent = isEdit ? '编辑账号' : '新建账号';
    document.getElementById('modalPassword').required = !isEdit;
    document.getElementById('modalPasswordConfirm').required = !isEdit;
    document.getElementById('modalUsername').readOnly = isEdit;
    document.getElementById('modalUsername').style.background = isEdit ? '#f5f5f5' : 'white';
    if (!isEdit) {
        document.getElementById('userForm').reset();
        document.getElementById('userId').value = '';
        document.getElementById('modalUsername').readOnly = false;
        document.getElementById('modalUsername').style.background = 'white';
    }
}

function closeUserModal() { document.getElementById('userModal').classList.remove('show'); }

async function saveUser() {
    const userId = document.getElementById('userId').value;
    const isEdit = !!userId;
    const username = document.getElementById('modalUsername').value.trim();
    const name = document.getElementById('modalName').value.trim();
    const password = document.getElementById('modalPassword').value;
    const passwordConfirm = document.getElementById('modalPasswordConfirm').value;
    const role = document.getElementById('modalRole').value;
    const phone = document.getElementById('modalPhone').value.trim();
    const email = document.getElementById('modalEmail').value.trim();
    const isActive = document.getElementById('modalStatus').value === '1';

    if (!username || !name || !role) { showToast('请填写必填项', 'error'); return; }
    if (username.length < 3 || username.length > 20) { showToast('用户名长度应为3-20位', 'error'); return; }
    if (!isEdit && !password) { showToast('请输入密码', 'error'); return; }
    if (password && password.length < 6) { showToast('密码至少6位', 'error'); return; }
    if (password && password !== passwordConfirm) { showToast('两次密码输入不一致', 'error'); return; }

    try {
        let res, data;
        if (isEdit) {
            const updateData = { name, role, phone, email, is_active: isActive };
            if (password) updateData.password = password;
            res = await fetch(\`\${API_BASE}/auth/users/\${userId}\`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
                body: JSON.stringify(updateData)
            });
            data = await res.json();
            if (data.success) { showToast('账号更新成功', 'success'); closeUserModal(); loadUsers(); }
            else { showToast(data.message || '更新失败', 'error'); }
        } else {
            const userData = { username, password, name, role, phone, email };
            res = await fetch(\`\${API_BASE}/auth/register\`, {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
                body: JSON.stringify(userData)
            });
            data = await res.json();
            if (data.success) { showToast('账号创建成功', 'success'); closeUserModal(); loadUsers(); }
            else { showToast(data.message || '创建失败', 'error'); }
        }
    } catch (err) { showToast('网络错误', 'error'); }
}

function editUser(id) {
    const user = usersCache.find(u => u.id == id);
    if (!user) { showToast('用户数据未找到', 'error'); return; }
    openUserModal(true);
    document.getElementById('userId').value = user.id || '';
    document.getElementById('modalUsername').value = user.username || '';
    document.getElementById('modalName').value = user.name || '';
    document.getElementById('modalRole').value = user.role || '';
    document.getElementById('modalPhone').value = user.phone || '';
    document.getElementById('modalEmail').value = user.email || '';
    document.getElementById('modalStatus').value = (user.is_active === false || user.is_active === 0) ? '0' : '1';
    document.getElementById('modalPassword').value = '';
    document.getElementById('modalPasswordConfirm').value = '';
}

// 客户详情
function openCustomerModal() { document.getElementById('customerModal').classList.add('show'); }
function closeCustomerModal() { document.getElementById('customerModal').classList.remove('show'); currentCustomerId = null; currentCustomerData = null; }

async function viewCustomer(id) {
    currentCustomerId = id; openCustomerModal();
    document.getElementById('customerDetailBody').innerHTML = '<div class="loading">加载中...</div>';
    try {
        const res = await fetch(\`\${API_BASE}/bookings/\${id}\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) { currentCustomerData = data.data; renderCustomerDetail(data.data); }
        else { document.getElementById('customerDetailBody').innerHTML = '<div class="loading">加载失败</div>'; }
    } catch (err) { document.getElementById('customerDetailBody').innerHTML = '<div class="loading">加载失败</div>'; }
}

function renderCustomerDetail(customer) {
    // 判断是否可以编辑（管理员或自己的客户）
    const canEditStatus = isAdmin || (customer.handler_id === currentUser.id);
    
    const html = \`
        <div class="detail-section"><h4>基本信息</h4><div class="detail-grid">
            <div class="detail-item"><div class="detail-label">客户姓名</div><div class="detail-value">\${customer.customer_name || '-'}</div></div>
            <div class="detail-item"><div class="detail-label">联系电话</div><div class="detail-value">\${customer.customer_phone || '-'}</div></div>
            <div class="detail-item"><div class="detail-label">产品系列</div><div class="detail-value">\${customer.product_series || '-'}</div></div>
            <div class="detail-item"><div class="detail-label">产品型号</div><div class="detail-value">\${customer.product_model || '-'}</div></div>
            <div class="detail-item"><div class="detail-label">大理石类型</div><div class="detail-value">\${customer.marble_type || '-'}</div></div>
            <div class="detail-item"><div class="detail-label">预算范围</div><div class="detail-value">\${customer.estimated_price || '-'}</div></div>
            <div class="detail-item detail-full"><div class="detail-label">页面来源</div><div class="detail-value">\${customer.page_url || '-'}</div></div>
        </div></div>
        <div class="detail-section">
            <h4>跟进状态</h4>
            <div class="detail-grid">
                <div class="detail-item"><div class="detail-label">当前状态</div><div class="detail-value">
                    \${canEditStatus 
                        ? \`<select class="status-select tag tag-\${customer.status}" onchange="updateCustomerStatus(\${customer.id}, this.value, '\${customer.status}')">
                            <option value="pending" \${customer.status === 'pending' ? 'selected' : ''}>待跟进</option>
                            <option value="contacted" \${customer.status === 'contacted' ? 'selected' : ''}>已联系</option>
                            <option value="intention" \${customer.status === 'intention' ? 'selected' : ''}>有意向</option>
                            <option value="quoted" \${customer.status === 'quoted' ? 'selected' : ''}>已报价</option>
                            <option value="negotiating" \${customer.status === 'negotiating' ? 'selected' : ''}>谈判中</option>
                            <option value="closed" \${customer.status === 'closed' ? 'selected' : ''}>已成交</option>
                            <option value="lost" \${customer.status === 'lost' ? 'selected' : ''}>已流失</option>
                           </select>\`
                        : \`<span class="tag tag-\${customer.status}">\${statusText(customer.status)}</span>\`
                    }
                </div></div>
                <div class="detail-item"><div class="detail-label">负责销售</div><div class="detail-value">\${customer.handler_name || '未分配'}</div></div>
                <div class="detail-item"><div class="detail-label">提交时间</div><div class="detail-value">\${formatDate(customer.created_at)}</div></div>
                <div class="detail-item"><div class="detail-label">更新时间</div><div class="detail-value">\${customer.updated_at ? formatDate(customer.updated_at) : '-'}</div></div>
            </div>
            \${canEditStatus ? \`
            <div style="margin-top: 16px;">
                <div class="form-group-modal">
                    <label>状态变更备注（可选）</label>
                    <input type="text" id="statusRemark" placeholder="记录状态变更原因或跟进情况..." style="width: 100%; padding: 10px 14px; border: 1px solid var(--border); border-radius: 8px;">
                </div>
            </div>\` : ''}
        </div>
        \${customer.status_history && customer.status_history.length > 0 ? \`
        <div class="detail-section status-history">
            <h4>状态变更记录</h4>
            \${customer.status_history.map(log => \`
                <div class="status-log-item">
                    <span class="status-log-time">\${formatDate(log.created_at)}</span>
                    <span class="tag tag-\${log.old_status}">\${statusText(log.old_status)}</span>
                    <span class="status-log-arrow">→</span>
                    <span class="tag tag-\${log.new_status}">\${statusText(log.new_status)}</span>
                    \${log.remark ? \`<span style="color: #666; margin-left: 8px;">\${log.remark}</span>\` : ''}
                    <span class="status-log-user">\${log.operator_name || '系统'}</span>
                </div>
            \`).join('')}
        </div>\` : ''}
        \${customer.notes ? \`<div class="detail-section"><h4>备注</h4><div class="detail-item detail-full"><div class="detail-value">\${customer.notes}</div></div></div>\` : ''}
    \`;
    document.getElementById('customerDetailBody').innerHTML = html;
}

// 分配销售
function showAssignModal() { if (!currentCustomerId) return; closeCustomerModal(); document.getElementById('assignModal').classList.add('show'); loadSalesForAssign(); }
function closeAssignModal() { document.getElementById('assignModal').classList.remove('show'); document.getElementById('assignSalesId').value = ''; document.getElementById('assignHint').textContent = ''; }

async function loadSalesForAssign() {
    try {
        const res = await fetch(\`\${API_BASE}/admin/sales\`, { headers: { 'Authorization': \`Bearer \${token}\` } });
        const data = await res.json();
        if (data.success) {
            const select = document.getElementById('assignSalesId');
            select.innerHTML = '<option value="">请选择销售</option>' + data.data.filter(s => s.is_active).map(s => \`<option value="\${s.id}">\${s.name} (\${s.role === 'admin' ? '管理员' : '销售'})</option>\`).join('');
        }
    } catch (err) { console.error('加载销售列表失败:', err); }
}

async function saveAssign() {
    const salesId = document.getElementById('assignSalesId').value;
    if (!salesId) { showToast('请选择销售', 'error'); return; }
    try {
        const res = await fetch(\`\${API_BASE}/admin/bookings/assign\`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': \`Bearer \${token}\` },
            body: JSON.stringify({ booking_id: currentCustomerId, sales_id: salesId })
        });
        const data = await res.json();
        if (data.success) { showToast('分配成功', 'success'); closeAssignModal(); loadCustomers(); }
        else { showToast(data.message || '分配失败', 'error'); }
    } catch (err) { showToast('网络错误', 'error'); }
}

// 分页
function renderPagination(id, pagination, callback) {
    const { page, totalPages } = pagination;
    if (totalPages <= 1) { document.getElementById(id).innerHTML = ''; return; }
    let html = \`<button class="page-btn" onclick="\${callback.name}(\${page - 1})" \${page <= 1 ? 'disabled' : ''}>上一页</button>\`;
    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) html += \`<button class="page-btn \${i === page ? 'active' : ''}" onclick="\${callback.name}(\${i})">\${i}</button>\`;
        else if (i === page - 2 || i === page + 2) html += '<span>...</span>';
    }
    html += \`<button class="page-btn" onclick="\${callback.name}(\${page + 1})" \${page >= totalPages ? 'disabled' : ''}>下一页</button>\`;
    document.getElementById(id).innerHTML = html;
}

// 工具函数
function statusText(status) { 
    const map = { 
        pending: '待跟进', 
        contacted: '已联系', 
        intention: '有意向',
        quoted: '已报价', 
        negotiating: '谈判中',
        closed: '已成交',
        lost: '已流失'
    }; 
    return map[status] || status; 
}

function getStatusColor(status) {
    const colors = {
        pending: '#fa8c16',
        contacted: '#1890ff',
        intention: '#13c2c2',
        quoted: '#52c41a',
        negotiating: '#722ed1',
        closed: '#999',
        lost: '#999'
    };
    return colors[status] || '#999';
}
function formatDate(date) { return new Date(date).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function formatDuration(seconds) { if (!seconds) return '0秒'; if (seconds < 60) return seconds + '秒'; if (seconds < 3600) return Math.floor(seconds / 60) + '分'; return Math.floor(seconds / 3600) + '小时' + Math.floor((seconds % 3600) / 60) + '分'; }
function formatLocation(v) { if (!v || (!v.country && !v.region && !v.city)) return '-'; if (v.country === '本地' || v.country === '-') return v.country; const parts = [v.country, v.region, v.city].filter(Boolean); return parts.join(' '); }
function showToast(msg, type) { const div = document.createElement('div'); div.className = \`toast \${type}\`; div.textContent = msg; document.body.appendChild(div); setTimeout(() => div.remove(), 3000); }

// 点击遮罩关闭
document.getElementById('userModal')?.addEventListener('click', (e) => { if (e.target.id === 'userModal') closeUserModal(); });
document.getElementById('customerModal')?.addEventListener('click', (e) => { if (e.target.id === 'customerModal') closeCustomerModal(); });
document.getElementById('assignModal')?.addEventListener('click', (e) => { if (e.target.id === 'assignModal') closeAssignModal(); });
