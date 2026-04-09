const { pool } = require('../config/database');

class BookingModel {
    // 创建预约
    static async create({ customer_name, customer_phone, product_series, product_model, marble_type, estimated_price, page_url }) {
        const [result] = await pool.execute(
            `INSERT INTO bookings (customer_name, customer_phone, product_series, product_model, marble_type, estimated_price, page_url) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [customer_name, customer_phone, product_series, product_model, marble_type, estimated_price, page_url]
        );
        return result.insertId;
    }

    // 获取所有预约
    static async findAll({ status, page = 1, limit = 20, search = '' }) {
        let whereClause = '';
        const params = [];

        if (status) {
            whereClause = 'WHERE b.status = ?';
            params.push(status);
        }

        if (search) {
            whereClause = whereClause ? whereClause + ' AND' : 'WHERE';
            whereClause += ' (b.customer_name LIKE ? OR b.customer_phone LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
        }

        const offset = (page - 1) * limit;
        
        const [rows] = await pool.execute(
            `SELECT b.*, u.name as handler_name, u.id as handler_id
             FROM bookings b 
             LEFT JOIN users u ON b.handled_by = u.id 
             ${whereClause}
             ORDER BY b.created_at DESC 
             LIMIT ? OFFSET ?`,
            [...params, parseInt(limit), parseInt(offset)]
        );

        // 获取总数
        const [countResult] = await pool.execute(
            `SELECT COUNT(*) as total FROM bookings b ${whereClause}`,
            params
        );

        return {
            data: rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: countResult[0].total,
                totalPages: Math.ceil(countResult[0].total / limit)
            }
        };
    }

    // 根据 ID 查找预约
    static async findById(id) {
        const [rows] = await pool.execute(
            `SELECT b.*, u.name as handler_name, u.id as handler_id
             FROM bookings b 
             LEFT JOIN users u ON b.handled_by = u.id 
             WHERE b.id = ?`,
            [id]
        );
        
        if (!rows[0]) return null;
        
        // 获取状态变更历史
        const [history] = await pool.execute(
            `SELECT sh.*, u.name as operator_name
             FROM status_history sh
             LEFT JOIN users u ON sh.operator_id = u.id
             WHERE sh.booking_id = ?
             ORDER BY sh.created_at DESC`,
            [id]
        );
        
        rows[0].status_history = history;
        return rows[0];
    }

    // 更新预约
    static async update(id, updates) {
        const fields = [];
        const values = [];

        for (const [key, value] of Object.entries(updates)) {
            if (value !== undefined) {
                fields.push(`${key} = ?`);
                values.push(value);
            }
        }

        if (fields.length === 0) return false;

        values.push(id);
        const [result] = await pool.execute(
            `UPDATE bookings SET ${fields.join(', ')} WHERE id = ?`,
            values
        );
        return result.affectedRows > 0;
    }

    // 更新状态（带历史记录）
    static async updateStatus(id, { oldStatus, newStatus, operatorId, remark }) {
        const connection = await pool.getConnection();
        
        try {
            await connection.beginTransaction();
            
            // 更新预约状态
            await connection.execute(
                'UPDATE bookings SET status = ?, updated_at = NOW() WHERE id = ?',
                [newStatus, id]
            );
            
            // 记录状态变更历史
            await connection.execute(
                `INSERT INTO status_history (booking_id, old_status, new_status, operator_id, remark) 
                 VALUES (?, ?, ?, ?, ?)`,
                [id, oldStatus, newStatus, operatorId, remark || null]
            );
            
            await connection.commit();
            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    // 删除预约
    static async delete(id) {
        const [result] = await pool.execute(
            'DELETE FROM bookings WHERE id = ?',
            [id]
        );
        return result.affectedRows > 0;
    }

    // 统计
    static async getStats() {
        const [rows] = await pool.execute(
            `SELECT 
                COUNT(*) as total,
                SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
                SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) as contacted,
                SUM(CASE WHEN status = 'intention' THEN 1 ELSE 0 END) as intention,
                SUM(CASE WHEN status = 'quoted' THEN 1 ELSE 0 END) as quoted,
                SUM(CASE WHEN status = 'negotiating' THEN 1 ELSE 0 END) as negotiating,
                SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
                SUM(CASE WHEN status = 'lost' THEN 1 ELSE 0 END) as lost
             FROM bookings`
        );
        return rows[0];
    }

    // 获取待分配客户
    static async findUnassigned() {
        const [rows] = await pool.execute(
            `SELECT b.* 
             FROM bookings b 
             WHERE b.handled_by IS NULL
             ORDER BY b.created_at DESC`
        );
        return rows;
    }

    // 分配客户给销售
    static async assignToSales(bookingId, salesId) {
        const [result] = await pool.execute(
            'UPDATE bookings SET handled_by = ? WHERE id = ?',
            [salesId, bookingId]
        );
        return result.affectedRows > 0;
    }
}

module.exports = BookingModel;
