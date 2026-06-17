const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '../../taoxun.db');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('数据库连接失败:', err.message);
  } else {
    console.log('数据库连接成功');
    initDatabase();
  }
});

function initDatabase() {
  db.serialize(() => {
    db.run(`PRAGMA foreign_keys = ON`);

    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'craftsman')),
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS instrument_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      hole_count INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS clay_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      material TEXT NOT NULL,
      production_date DATE NOT NULL,
      quantity INTEGER NOT NULL,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS workstations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('forming', 'trimming', 'testing', 'reblowing', 'repairing')),
      status TEXT DEFAULT 'idle',
      current_order_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS test_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      instrument_type_id INTEGER NOT NULL,
      clay_batch_id INTEGER NOT NULL,
      test_date DATE NOT NULL,
      tester_id INTEGER,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (instrument_type_id) REFERENCES instrument_types(id),
      FOREIGN KEY (clay_batch_id) REFERENCES clay_batches(id),
      FOREIGN KEY (tester_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      instrument_type_id INTEGER NOT NULL,
      clay_batch_id INTEGER NOT NULL,
      workstation_id INTEGER,
      quantity INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_forming' CHECK(status IN (
        'pending_forming', 'forming', 'forming_done',
        'pending_trimming', 'trimming', 'trimming_done',
        'pending_testing', 'testing', 'testing_done',
        'pending_reblowing', 'reblowing', 'reblowing_done',
        'repairing', 'completed', 'scrapped'
      )),
      craftsman_id INTEGER,
      forming_user_id INTEGER,
      trimming_user_id INTEGER,
      testing_user_id INTEGER,
      reblowing_user_id INTEGER,
      repair_user_id INTEGER,
      forming_notes TEXT,
      trimming_notes TEXT,
      testing_notes TEXT,
      reblowing_notes TEXT,
      repair_notes TEXT,
      tone_notes TEXT,
      hole_adjustment TEXT,
      scrap_reason TEXT,
      repair_count INTEGER DEFAULT 0,
      reblow_count INTEGER DEFAULT 0,
      abnormal_handle_status TEXT DEFAULT NULL CHECK(abnormal_handle_status IN ('pending', 'processing', 'completed')),
      abnormal_responsible_user_id INTEGER,
      abnormal_expected_time DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      FOREIGN KEY (instrument_type_id) REFERENCES instrument_types(id),
      FOREIGN KEY (clay_batch_id) REFERENCES clay_batches(id),
      FOREIGN KEY (workstation_id) REFERENCES workstations(id),
      FOREIGN KEY (craftsman_id) REFERENCES users(id),
      FOREIGN KEY (forming_user_id) REFERENCES users(id),
      FOREIGN KEY (trimming_user_id) REFERENCES users(id),
      FOREIGN KEY (testing_user_id) REFERENCES users(id),
      FOREIGN KEY (reblowing_user_id) REFERENCES users(id),
      FOREIGN KEY (repair_user_id) REFERENCES users(id),
      FOREIGN KEY (abnormal_responsible_user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS order_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      user_id INTEGER,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS abnormal_follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      handle_status TEXT NOT NULL CHECK(handle_status IN ('pending', 'processing', 'completed')),
      handler_opinion TEXT,
      responsible_user_id INTEGER,
      expected_handle_time DATETIME,
      actual_handle_time DATETIME,
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (responsible_user_id) REFERENCES users(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    )`);

    db.get("SELECT COUNT(*) as count FROM users", (err, row) => {
      if (row.count === 0) {
        const bcrypt = require('bcryptjs');
        const adminPassword = bcrypt.hashSync('admin123', 10);
        const craftsmanPassword = bcrypt.hashSync('craftsman123', 10);
        
        db.run(`INSERT INTO users (username, password, role, name) VALUES 
          ('admin', ?, 'admin', '系统管理员'),
          ('craftsman1', ?, 'craftsman', '工匠张三')`,
          [adminPassword, craftsmanPassword]
        );
        console.log('默认用户已创建: admin/admin123, craftsman1/craftsman123');
      }
    });

    migrateDatabase();
  });
}

function migrateDatabase() {
  db.serialize(() => {
    db.all("PRAGMA table_info(orders)", (err, columns) => {
      if (err) return
      const colNames = columns.map(c => c.name)
      
      if (!colNames.includes('abnormal_handle_status')) {
        db.run("ALTER TABLE orders ADD COLUMN abnormal_handle_status TEXT", (err) => {
          if (!err) console.log('迁移: 新增 orders.abnormal_handle_status 列')
        })
      }
      if (!colNames.includes('abnormal_responsible_user_id')) {
        db.run("ALTER TABLE orders ADD COLUMN abnormal_responsible_user_id INTEGER", (err) => {
          if (!err) console.log('迁移: 新增 orders.abnormal_responsible_user_id 列')
        })
      }
      if (!colNames.includes('abnormal_expected_time')) {
        db.run("ALTER TABLE orders ADD COLUMN abnormal_expected_time DATETIME", (err) => {
          if (!err) console.log('迁移: 新增 orders.abnormal_expected_time 列')
        })
      }
    })
  })
}

module.exports = db;
