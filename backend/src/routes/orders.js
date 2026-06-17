const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin, requireCraftsman } = require('../middleware/auth');

const router = express.Router();

function addOrderHistory(orderId, status, userId, notes, callback) {
  db.run(
    'INSERT INTO order_history (order_id, status, user_id, notes) VALUES (?, ?, ?, ?)',
    [orderId, status, userId, notes],
    callback
  );
}

function checkWorkstationBusy(workstationId, excludeOrderId = null, callback) {
  let sql = `
    SELECT COUNT(*) as count 
    FROM orders 
    WHERE workstation_id = ? 
    AND status IN ('forming', 'trimming', 'testing', 'reblowing', 'repairing')
  `;
  let params = [workstationId];
  
  if (excludeOrderId) {
    sql += ' AND id != ?';
    params.push(excludeOrderId);
  }
  
  db.get(sql, params, (err, row) => {
    callback(err, row.count > 0);
  });
}

function checkWorkstationType(workstationId, requiredType, callback) {
  db.get('SELECT type, name FROM workstations WHERE id = ?', [workstationId], (err, row) => {
    if (err) return callback(err, null);
    if (!row) return callback(null, { valid: false, error: '工位不存在' });
    if (row.type !== requiredType) {
      return callback(null, { valid: false, error: `该工位类型为"${row.type}"，需要"${requiredType}"类型工位` });
    }
    callback(null, { valid: true, workstationName: row.name });
  });
}

const ABNORMAL_THRESHOLDS = {
  pending_forming: 24,
  forming: 12,
  forming_done: 24,
  pending_trimming: 24,
  trimming: 12,
  trimming_done: 24,
  pending_testing: 24,
  testing: 8,
  testing_done: 24,
  pending_reblowing: 8,
  reblowing: 8,
  reblowing_done: 24,
  repairing: 8
}

const REPAIR_COUNT_THRESHOLD = 2
const REBLOW_COUNT_THRESHOLD = 2

function computeAbnormalInfo(order) {
  const reasons = []
  const status = order.status
  if (status && ABNORMAL_THRESHOLDS[status] !== undefined) {
    const updatedAt = new Date(order.updated_at)
    const now = new Date()
    const hoursElapsed = (now - updatedAt) / (1000 * 60 * 60)
    const threshold = ABNORMAL_THRESHOLDS[status]
    if (hoursElapsed > threshold) {
      reasons.push(`在${getStatusLabel(status)}环节停留超过${threshold}小时（已${Math.round(hoursElapsed)}小时）`)
    }
  }
  if (order.repair_count >= REPAIR_COUNT_THRESHOLD) {
    reasons.push(`返修次数达${order.repair_count}次，超过阈值${REPAIR_COUNT_THRESHOLD}次`)
  }
  if (order.reblow_count >= REBLOW_COUNT_THRESHOLD) {
    reasons.push(`复吹次数达${order.reblow_count}次，超过阈值${REBLOW_COUNT_THRESHOLD}次`)
  }
  return {
    is_abnormal: reasons.length > 0,
    abnormal_reasons: reasons
  }
}

function getStatusLabel(status) {
  const map = {
    pending_forming: '待成型', forming: '成型中', forming_done: '成型完成',
    pending_trimming: '待修口', trimming: '修口中', trimming_done: '修口完成',
    pending_testing: '待试吹', testing: '试吹中', testing_done: '试吹完成',
    pending_reblowing: '待复吹', reblowing: '复吹中', reblowing_done: '复吹完成',
    repairing: '返修中', completed: '已完成', scrapped: '报废'
  }
  return map[status] || status
}

router.get('/', authenticateToken, (req, res) => {
  const { instrument_type_id, workstation_id, craftsman_id, status, start_date, end_date, abnormal_status, handle_status } = req.query;
  
  let sql = `
    SELECT o.*, 
           it.name as instrument_type_name,
           cb.batch_no as clay_batch_no,
           w.name as workstation_name,
           u.name as craftsman_name,
           fu.name as forming_user_name,
           tu.name as trimming_user_name,
           teu.name as testing_user_name,
           ru.name as reblowing_user_name,
           rpu.name as repair_user_name,
           (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 as hours_in_status,
           afu.id as latest_follow_up_id,
           afu.handle_status,
           afu.follow_user_id,
           afu.expected_handle_time,
           afu.created_at as follow_up_created_at,
           afu_u.name as follow_user_name
    FROM orders o
    LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
    LEFT JOIN clay_batches cb ON o.clay_batch_id = cb.id
    LEFT JOIN workstations w ON o.workstation_id = w.id
    LEFT JOIN users u ON o.craftsman_id = u.id
    LEFT JOIN users fu ON o.forming_user_id = fu.id
    LEFT JOIN users tu ON o.trimming_user_id = tu.id
    LEFT JOIN users teu ON o.testing_user_id = teu.id
    LEFT JOIN users ru ON o.reblowing_user_id = ru.id
    LEFT JOIN users rpu ON o.repair_user_id = rpu.id
    LEFT JOIN abnormal_follow_ups afu ON afu.id = (
      SELECT id FROM abnormal_follow_ups 
      WHERE order_id = o.id 
      ORDER BY created_at DESC 
      LIMIT 1
    )
    LEFT JOIN users afu_u ON afu.follow_user_id = afu_u.id
    WHERE 1=1
  `;
  
  let params = [];
  
  if (instrument_type_id) {
    sql += ' AND o.instrument_type_id = ?';
    params.push(instrument_type_id);
  }
  if (workstation_id) {
    sql += ' AND o.workstation_id = ?';
    params.push(workstation_id);
  }
  if (craftsman_id) {
    sql += ' AND o.craftsman_id = ?';
    params.push(craftsman_id);
  }
  if (status) {
    sql += ' AND o.status = ?';
    params.push(status);
  }
  if (start_date) {
    sql += ' AND date(o.created_at) >= ?';
    params.push(start_date);
  }
  if (end_date) {
    sql += ' AND date(o.created_at) <= ?';
    params.push(end_date);
  }

  if (abnormal_status === 'abnormal') {
    sql += ` AND (
      (o.status IN ('pending_forming', 'forming', 'forming_done', 'pending_trimming', 'trimming', 'trimming_done', 'pending_testing', 'testing', 'testing_done', 'pending_reblowing', 'reblowing', 'reblowing_done', 'repairing')
       AND (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 > CASE o.status
         WHEN 'pending_forming' THEN 24
         WHEN 'forming' THEN 12
         WHEN 'forming_done' THEN 24
         WHEN 'pending_trimming' THEN 24
         WHEN 'trimming' THEN 12
         WHEN 'trimming_done' THEN 24
         WHEN 'pending_testing' THEN 24
         WHEN 'testing' THEN 8
         WHEN 'testing_done' THEN 24
         WHEN 'pending_reblowing' THEN 8
         WHEN 'reblowing' THEN 8
         WHEN 'reblowing_done' THEN 24
         WHEN 'repairing' THEN 8
         ELSE 9999
       END)
      OR o.repair_count >= ${REPAIR_COUNT_THRESHOLD}
      OR o.reblow_count >= ${REBLOW_COUNT_THRESHOLD}
    )`;
  } else if (abnormal_status === 'normal') {
    sql += ` AND NOT (
      (o.status IN ('pending_forming', 'forming', 'forming_done', 'pending_trimming', 'trimming', 'trimming_done', 'pending_testing', 'testing', 'testing_done', 'pending_reblowing', 'reblowing', 'reblowing_done', 'repairing')
       AND (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 > CASE o.status
         WHEN 'pending_forming' THEN 24
         WHEN 'forming' THEN 12
         WHEN 'forming_done' THEN 24
         WHEN 'pending_trimming' THEN 24
         WHEN 'trimming' THEN 12
         WHEN 'trimming_done' THEN 24
         WHEN 'pending_testing' THEN 24
         WHEN 'testing' THEN 8
         WHEN 'testing_done' THEN 24
         WHEN 'pending_reblowing' THEN 8
         WHEN 'reblowing' THEN 8
         WHEN 'reblowing_done' THEN 24
         WHEN 'repairing' THEN 8
         ELSE 9999
       END)
      OR o.repair_count >= ${REPAIR_COUNT_THRESHOLD}
      OR o.reblow_count >= ${REBLOW_COUNT_THRESHOLD}
    )`;
  }

  if (handle_status) {
    if (handle_status === 'none') {
      sql += ' AND afu.id IS NULL';
    } else {
      sql += ' AND afu.handle_status = ?';
      params.push(handle_status);
    }
  }
  
  sql += ' ORDER BY o.created_at DESC';
  
  db.all(sql, params, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    const result = rows.map(row => {
      const abnormalInfo = computeAbnormalInfo(row)
      return { ...row, ...abnormalInfo }
    })
    res.json(result);
  });
});

router.get('/pending', authenticateToken, (req, res) => {
  const sql = `
    SELECT o.*, 
           it.name as instrument_type_name,
           cb.batch_no as clay_batch_no,
           w.name as workstation_name,
           u.name as craftsman_name,
           (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 as hours_in_status,
           afu.handle_status,
           afu.handle_opinion,
           afu.follow_user_id,
           afu.expected_handle_time,
           afu_u.name as follow_user_name
    FROM orders o
    LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
    LEFT JOIN clay_batches cb ON o.clay_batch_id = cb.id
    LEFT JOIN workstations w ON o.workstation_id = w.id
    LEFT JOIN users u ON o.craftsman_id = u.id
    LEFT JOIN abnormal_follow_ups afu ON afu.id = (
      SELECT id FROM abnormal_follow_ups 
      WHERE order_id = o.id 
      ORDER BY created_at DESC 
      LIMIT 1
    )
    LEFT JOIN users afu_u ON afu.follow_user_id = afu_u.id
    WHERE o.status NOT IN ('completed', 'scrapped')
    ORDER BY o.created_at ASC
    LIMIT 20
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    const result = rows.map(row => {
      const abnormalInfo = computeAbnormalInfo(row)
      return { ...row, ...abnormalInfo }
    })
    res.json(result);
  });
});

router.get('/:id', authenticateToken, (req, res) => {
  const sql = `
    SELECT o.*, 
           it.name as instrument_type_name,
           cb.batch_no as clay_batch_no,
           w.name as workstation_name,
           u.name as craftsman_name,
           fu.name as forming_user_name,
           tu.name as trimming_user_name,
           teu.name as testing_user_name,
           ru.name as reblowing_user_name,
           rpu.name as repair_user_name,
           (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 as hours_in_status,
           (SELECT oh.created_at FROM order_history oh WHERE oh.order_id = o.id ORDER BY oh.created_at DESC LIMIT 1) as last_status_change_at,
           afu.id as latest_follow_up_id,
           afu.handle_status,
           afu.handle_opinion,
           afu.follow_user_id,
           afu.expected_handle_time,
           afu.abnormal_reasons as follow_up_abnormal_reasons,
           afu.created_at as follow_up_created_at,
           afu.updated_at as follow_up_updated_at,
           afu_u.name as follow_user_name,
           afu_cu.name as follow_up_created_by_name
    FROM orders o
    LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
    LEFT JOIN clay_batches cb ON o.clay_batch_id = cb.id
    LEFT JOIN workstations w ON o.workstation_id = w.id
    LEFT JOIN users u ON o.craftsman_id = u.id
    LEFT JOIN users fu ON o.forming_user_id = fu.id
    LEFT JOIN users tu ON o.trimming_user_id = tu.id
    LEFT JOIN users teu ON o.testing_user_id = teu.id
    LEFT JOIN users ru ON o.reblowing_user_id = ru.id
    LEFT JOIN users rpu ON o.repair_user_id = rpu.id
    LEFT JOIN abnormal_follow_ups afu ON afu.id = (
      SELECT id FROM abnormal_follow_ups 
      WHERE order_id = o.id 
      ORDER BY created_at DESC 
      LIMIT 1
    )
    LEFT JOIN users afu_u ON afu.follow_user_id = afu_u.id
    LEFT JOIN users afu_cu ON afu.created_by = afu_cu.id
    WHERE o.id = ?
  `;
  db.get(sql, [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '订单不存在' });
    }
    const abnormalInfo = computeAbnormalInfo(row)
    res.json({ ...row, ...abnormalInfo });
  });
});

router.get('/:id/history', authenticateToken, (req, res) => {
  const sql = `
    SELECT oh.*, u.name as user_name
    FROM order_history oh
    LEFT JOIN users u ON oh.user_id = u.id
    WHERE oh.order_id = ?
    ORDER BY oh.created_at DESC
  `;
  db.all(sql, [req.params.id], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { order_no, instrument_type_id, clay_batch_id, workstation_id, quantity, craftsman_id } = req.body;
  
  if (workstation_id) {
    checkWorkstationBusy(workstation_id, null, (err, isBusy) => {
      if (err) {
        return res.status(500).json({ error: '数据库错误' });
      }
      if (isBusy) {
        return res.status(400).json({ error: '该工位当前有活跃工单，无法分配' });
      }
      createOrder();
    });
  } else {
    createOrder();
  }
  
  function createOrder() {
    db.run(
      'INSERT INTO orders (order_no, instrument_type_id, clay_batch_id, workstation_id, quantity, craftsman_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [order_no, instrument_type_id, clay_batch_id, workstation_id, quantity, craftsman_id, 'pending_forming'],
      function(err) {
        if (err) {
          return res.status(500).json({ error: '创建失败' });
        }
        const orderId = this.lastID;
        addOrderHistory(orderId, 'pending_forming', req.user.id, '创建订单', () => {
          db.get('SELECT * FROM orders WHERE id = ?', [orderId], (err, row) => {
            res.status(201).json(row);
          });
        });
      }
    );
  }
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { order_no, instrument_type_id, clay_batch_id, workstation_id, quantity, craftsman_id } = req.body;
  
  if (workstation_id) {
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) {
        return res.status(500).json({ error: '数据库错误' });
      }
      if (isBusy) {
        return res.status(400).json({ error: '该工位当前有活跃工单，无法分配' });
      }
      updateOrder();
    });
  } else {
    updateOrder();
  }
  
  function updateOrder() {
    db.run(
      'UPDATE orders SET order_no = ?, instrument_type_id = ?, clay_batch_id = ?, workstation_id = ?, quantity = ?, craftsman_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [order_no, instrument_type_id, clay_batch_id, workstation_id, quantity, craftsman_id, req.params.id],
      function(err) {
        if (err) {
          return res.status(500).json({ error: '更新失败' });
        }
        if (this.changes === 0) {
          return res.status(404).json({ error: '订单不存在' });
        }
        db.get('SELECT * FROM orders WHERE id = ?', [req.params.id], (err, row) => {
          res.json(row);
        });
      }
    );
  }
});

router.post('/:id/start-forming', authenticateToken, requireCraftsman, (req, res) => {
  const { workstation_id, notes } = req.body;
  
  checkWorkstationType(workstation_id, 'forming', (err, typeCheck) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!typeCheck.valid) return res.status(400).json({ error: typeCheck.error });
    
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) return res.status(500).json({ error: '数据库错误' });
      if (isBusy) return res.status(400).json({ error: '该工位当前有活跃工单，无法开始' });
      
      db.run(
        'UPDATE orders SET status = ?, workstation_id = ?, forming_user_id = ?, forming_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
        ['forming', workstation_id, req.user.id, notes, req.params.id, 'pending_forming'],
        function(err) {
          if (err) return res.status(500).json({ error: '更新失败' });
          if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
          addOrderHistory(req.params.id, 'forming', req.user.id, notes || '开始成型', () => {
            res.json({ message: '开始成型成功' });
          });
        }
      );
    });
  });
});

router.post('/:id/complete-forming', authenticateToken, requireCraftsman, (req, res) => {
  const { notes } = req.body;
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, forming_notes = COALESCE(forming_notes, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
    ['forming_done', notes, req.params.id, 'forming'],
    function(err) {
      if (err) return res.status(500).json({ error: '更新失败' });
      if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
      addOrderHistory(req.params.id, 'forming_done', req.user.id, notes || '成型完成', () => {
        res.json({ message: '成型完成' });
      });
    }
  );
});

router.post('/:id/start-trimming', authenticateToken, requireCraftsman, (req, res) => {
  const { workstation_id, notes } = req.body;
  
  checkWorkstationType(workstation_id, 'trimming', (err, typeCheck) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!typeCheck.valid) return res.status(400).json({ error: typeCheck.error });
    
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) return res.status(500).json({ error: '数据库错误' });
      if (isBusy) return res.status(400).json({ error: '该工位当前有活跃工单，无法开始' });
      
      db.run(
        'UPDATE orders SET status = ?, workstation_id = ?, trimming_user_id = ?, trimming_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
        ['trimming', workstation_id, req.user.id, notes, req.params.id, 'forming_done'],
        function(err) {
          if (err) return res.status(500).json({ error: '更新失败' });
          if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
          addOrderHistory(req.params.id, 'trimming', req.user.id, notes || '开始修口', () => {
            res.json({ message: '开始修口成功' });
          });
        }
      );
    });
  });
});

router.post('/:id/complete-trimming', authenticateToken, requireCraftsman, (req, res) => {
  const { notes } = req.body;
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, trimming_notes = COALESCE(trimming_notes, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
    ['trimming_done', notes, req.params.id, 'trimming'],
    function(err) {
      if (err) return res.status(500).json({ error: '更新失败' });
      if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
      addOrderHistory(req.params.id, 'trimming_done', req.user.id, notes || '修口完成', () => {
        res.json({ message: '修口完成' });
      });
    }
  );
});

router.post('/:id/start-testing', authenticateToken, requireCraftsman, (req, res) => {
  const { workstation_id, notes } = req.body;
  
  checkWorkstationType(workstation_id, 'testing', (err, typeCheck) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!typeCheck.valid) return res.status(400).json({ error: typeCheck.error });
    
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) return res.status(500).json({ error: '数据库错误' });
      if (isBusy) return res.status(400).json({ error: '该工位当前有活跃工单，无法开始' });
      
      db.run(
        'UPDATE orders SET status = ?, workstation_id = ?, testing_user_id = ?, testing_notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN (?, ?)',
        ['testing', workstation_id, req.user.id, notes, req.params.id, 'trimming_done', 'pending_testing'],
        function(err) {
          if (err) return res.status(500).json({ error: '更新失败' });
          if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
          addOrderHistory(req.params.id, 'testing', req.user.id, notes || '开始试吹', () => {
            res.json({ message: '开始试吹成功' });
          });
        }
      );
    });
  });
});

router.post('/:id/complete-testing', authenticateToken, requireCraftsman, (req, res) => {
  const { notes, tone_notes, hole_adjustment, need_reblow } = req.body;
  
  const nextStatus = need_reblow ? 'pending_reblowing' : 'testing_done';
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, testing_notes = COALESCE(testing_notes, ?), tone_notes = ?, hole_adjustment = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
    [nextStatus, notes, tone_notes, hole_adjustment, req.params.id, 'testing'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(400).json({ error: '订单状态不允许此操作' });
      }
      addOrderHistory(req.params.id, nextStatus, req.user.id, notes || '试吹完成', () => {
        res.json({ message: '试吹完成', nextStatus });
      });
    }
  );
});

router.post('/:id/start-reblowing', authenticateToken, requireCraftsman, (req, res) => {
  const { workstation_id, notes } = req.body;
  
  checkWorkstationType(workstation_id, 'reblowing', (err, typeCheck) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!typeCheck.valid) return res.status(400).json({ error: typeCheck.error });
    
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) return res.status(500).json({ error: '数据库错误' });
      if (isBusy) return res.status(400).json({ error: '该工位当前有活跃工单，无法开始' });
      
      db.run(
        'UPDATE orders SET status = ?, workstation_id = ?, reblowing_user_id = ?, reblowing_notes = ?, reblow_count = reblow_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
        ['reblowing', workstation_id, req.user.id, notes, req.params.id, 'pending_reblowing'],
        function(err) {
          if (err) return res.status(500).json({ error: '更新失败' });
          if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
          addOrderHistory(req.params.id, 'reblowing', req.user.id, notes || '开始复吹', () => {
            res.json({ message: '开始复吹成功' });
          });
        }
      );
    });
  });
});

router.post('/:id/complete-reblowing', authenticateToken, requireCraftsman, (req, res) => {
  const { notes, tone_notes, hole_adjustment, need_repair } = req.body;
  
  const nextStatus = need_repair ? 'repairing' : 'reblowing_done';
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, reblowing_notes = COALESCE(reblowing_notes, ?), tone_notes = COALESCE(tone_notes, ?), hole_adjustment = COALESCE(hole_adjustment, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
    [nextStatus, notes, tone_notes, hole_adjustment, req.params.id, 'reblowing'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(400).json({ error: '订单状态不允许此操作' });
      }
      addOrderHistory(req.params.id, nextStatus, req.user.id, notes || '复吹完成', () => {
        res.json({ message: '复吹完成', nextStatus });
      });
    }
  );
});

router.post('/:id/start-repair', authenticateToken, requireCraftsman, (req, res) => {
  const { workstation_id, notes } = req.body;
  
  checkWorkstationType(workstation_id, 'repairing', (err, typeCheck) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!typeCheck.valid) return res.status(400).json({ error: typeCheck.error });
    
    checkWorkstationBusy(workstation_id, req.params.id, (err, isBusy) => {
      if (err) return res.status(500).json({ error: '数据库错误' });
      if (isBusy) return res.status(400).json({ error: '该工位当前有活跃工单，无法开始' });
      
      db.run(
        'UPDATE orders SET status = ?, workstation_id = ?, repair_user_id = ?, repair_notes = ?, repair_count = repair_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN (?, ?, ?)',
        ['repairing', workstation_id, req.user.id, notes, req.params.id, 'testing_done', 'reblowing_done', 'reblowing'],
        function(err) {
          if (err) return res.status(500).json({ error: '更新失败' });
          if (this.changes === 0) return res.status(400).json({ error: '订单状态不允许此操作' });
          addOrderHistory(req.params.id, 'repairing', req.user.id, notes || '开始返修', () => {
            res.json({ message: '开始返修成功' });
          });
        }
      );
    });
  });
});

router.post('/:id/complete-repair', authenticateToken, requireCraftsman, (req, res) => {
  const { notes, need_retest } = req.body;
  
  const nextStatus = need_retest ? 'pending_testing' : 'reblowing_done';
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, repair_notes = COALESCE(repair_notes, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?',
    [nextStatus, notes, req.params.id, 'repairing'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(400).json({ error: '订单状态不允许此操作' });
      }
      addOrderHistory(req.params.id, nextStatus, req.user.id, notes || '返修完成', () => {
        res.json({ message: '返修完成', nextStatus });
      });
    }
  );
});

router.post('/:id/complete', authenticateToken, requireCraftsman, (req, res) => {
  const { notes } = req.body;
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN (?, ?)',
    ['completed', req.params.id, 'testing_done', 'reblowing_done'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(400).json({ error: '订单状态不允许此操作' });
      }
      addOrderHistory(req.params.id, 'completed', req.user.id, notes || '订单完工', () => {
        res.json({ message: '订单已完工' });
      });
    }
  );
});

router.post('/:id/scrap', authenticateToken, requireCraftsman, (req, res) => {
  const { scrap_reason } = req.body;
  
  db.run(
    'UPDATE orders SET status = ?, workstation_id = NULL, scrap_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status NOT IN (?, ?)',
    ['scrapped', scrap_reason, req.params.id, 'completed', 'scrapped'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(400).json({ error: '订单不存在或已完成/报废' });
      }
      addOrderHistory(req.params.id, 'scrapped', req.user.id, '报废原因: ' + scrap_reason, () => {
        res.json({ message: '订单已报废' });
      });
    }
  );
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM orders WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '订单不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

router.get('/:id/abnormal-follow-ups', authenticateToken, (req, res) => {
  const sql = `
    SELECT afu.*, 
           u.name as follow_user_name,
           cu.name as created_by_name
    FROM abnormal_follow_ups afu
    LEFT JOIN users u ON afu.follow_user_id = u.id
    LEFT JOIN users cu ON afu.created_by = cu.id
    WHERE afu.order_id = ?
    ORDER BY afu.created_at DESC
  `;
  db.all(sql, [req.params.id], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.post('/:id/abnormal-follow-ups', authenticateToken, requireAdmin, (req, res) => {
  const { handle_opinion, follow_user_id, expected_handle_time, handle_status, abnormal_reasons } = req.body;
  const orderId = req.params.id;

  db.get('SELECT id FROM orders WHERE id = ?', [orderId], (err, order) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!order) return res.status(404).json({ error: '订单不存在' });

    db.run(
      `INSERT INTO abnormal_follow_ups 
       (order_id, abnormal_reasons, handle_opinion, follow_user_id, expected_handle_time, handle_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        abnormal_reasons ? JSON.stringify(abnormal_reasons) : null,
        handle_opinion || null,
        follow_user_id || null,
        expected_handle_time || null,
        handle_status || 'pending',
        req.user.id
      ],
      function(err) {
        if (err) {
          return res.status(500).json({ error: '创建失败' });
        }
        res.status(201).json({ id: this.lastID, message: '创建成功' });
      }
    );
  });
});

router.put('/:id/abnormal-follow-ups/:followUpId', authenticateToken, requireAdmin, (req, res) => {
  const { handle_opinion, follow_user_id, expected_handle_time, handle_status } = req.body;
  const { followUpId } = req.params;

  db.get('SELECT * FROM abnormal_follow_ups WHERE id = ?', [followUpId], (err, followUp) => {
    if (err) return res.status(500).json({ error: '数据库错误' });
    if (!followUp) return res.status(404).json({ error: '跟进记录不存在' });

    db.run(
      `UPDATE abnormal_follow_ups 
       SET handle_opinion = COALESCE(?, handle_opinion),
           follow_user_id = COALESCE(?, follow_user_id),
           expected_handle_time = COALESCE(?, expected_handle_time),
           handle_status = COALESCE(?, handle_status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        handle_opinion !== undefined ? handle_opinion : null,
        follow_user_id !== undefined ? follow_user_id : null,
        expected_handle_time !== undefined ? expected_handle_time : null,
        handle_status !== undefined ? handle_status : null,
        followUpId
      ],
      function(err) {
        if (err) {
          return res.status(500).json({ error: '更新失败' });
        }
        res.json({ message: '更新成功' });
      }
    );
  });
});

router.delete('/:id/abnormal-follow-ups/:followUpId', authenticateToken, requireAdmin, (req, res) => {
  const { followUpId } = req.params;

  db.run('DELETE FROM abnormal_follow_ups WHERE id = ?', [followUpId], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '跟进记录不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

function getLatestAbnormalFollowUp(orderId, callback) {
  db.get(
    `SELECT afu.*, u.name as follow_user_name
     FROM abnormal_follow_ups afu
     LEFT JOIN users u ON afu.follow_user_id = u.id
     WHERE afu.order_id = ?
     ORDER BY afu.created_at DESC
     LIMIT 1`,
    [orderId],
    (err, row) => {
      if (err) return callback(err, null);
      callback(null, row || null);
    }
  );
}

module.exports = router;
