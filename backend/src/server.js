require('dotenv').config();
const express = require('express');
const cors = require('cors');
const db = require('./utils/database');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const instrumentTypeRoutes = require('./routes/instrumentTypes');
const clayBatchRoutes = require('./routes/clayBatches');
const workstationRoutes = require('./routes/workstations');
const testBatchRoutes = require('./routes/testBatches');
const orderRoutes = require('./routes/orders');
const statisticsRoutes = require('./routes/statistics');
const exceptionHandlingRoutes = require('./routes/exceptionHandling');

const app = express();
const PORT = process.env.PORT || 8084;

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/instrument-types', instrumentTypeRoutes);
app.use('/api/clay-batches', clayBatchRoutes);
app.use('/api/workstations', workstationRoutes);
app.use('/api/test-batches', testBatchRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/exception-handling', exceptionHandlingRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: '陶埙工位排单与复吹记录平台 API 运行正常' });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
