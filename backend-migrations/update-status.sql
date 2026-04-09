-- 更新 bookings 表状态枚举值
ALTER TABLE bookings 
MODIFY COLUMN status ENUM('pending', 'contacted', 'intention', 'quoted', 'negotiating', 'closed', 'lost') 
DEFAULT 'pending';

-- 创建状态变更记录表
CREATE TABLE IF NOT EXISTS status_history (
    id INT PRIMARY KEY AUTO_INCREMENT,
    booking_id INT NOT NULL,
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL,
    remark TEXT,
    operator_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_booking_id (booking_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 添加 handler_id 字段（如果不存在）
SET @exist := (SELECT COUNT(*) FROM information_schema.columns 
               WHERE table_name = 'bookings' AND column_name = 'handler_id' AND table_schema = DATABASE());
SET @sql := IF(@exist = 0, 'ALTER TABLE bookings ADD COLUMN handler_id INT NULL AFTER handled_by, ADD FOREIGN KEY (handler_id) REFERENCES users(id) ON DELETE SET NULL', 'SELECT "handler_id already exists"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
