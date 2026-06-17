<template>
  <div class="dashboard">
    <el-row :gutter="20" class="stat-cards">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-content">
            <div class="stat-icon blue">
              <el-icon><Document /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ pendingOrders }}</div>
              <div class="stat-label">待处理工单</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-content">
            <div class="stat-icon green">
              <el-icon><CircleCheck /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ completedOrders }}</div>
              <div class="stat-label">已完成</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-content">
            <div class="stat-icon orange">
              <el-icon><Warning /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ repairingOrders }}</div>
              <div class="stat-label">返修中</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-content">
            <div class="stat-icon red">
              <el-icon><CircleClose /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ abnormalOverview.totalAbnormal || 0 }}</div>
              <div class="stat-label">异常工单</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="stat-cards">
      <el-col :span="8">
        <el-card shadow="hover" class="breakdown-card">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">超时滞留</span>
              <span class="breakdown-value timeout">{{ abnormalOverview.breakdown?.timeout_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover" class="breakdown-card">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">返修超限</span>
              <span class="breakdown-value repair">{{ abnormalOverview.breakdown?.repair_exceed_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover" class="breakdown-card">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">复吹超限</span>
              <span class="breakdown-value reblow">{{ abnormalOverview.breakdown?.reblow_exceed_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="stat-cards">
      <el-col :span="6">
        <el-card shadow="hover" class="breakdown-card handling-card-stat">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">未跟进</span>
              <span class="breakdown-value unhandled">{{ abnormalOverview.handlingSummary?.unhandled_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="breakdown-card handling-card-stat">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">待处理</span>
              <span class="breakdown-value pending">{{ abnormalOverview.handlingSummary?.pending_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="breakdown-card handling-card-stat">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">处理中</span>
              <span class="breakdown-value processing">{{ abnormalOverview.handlingSummary?.processing_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="breakdown-card handling-card-stat">
          <div class="breakdown-content">
            <div class="breakdown-item">
              <span class="breakdown-label">已处理</span>
              <span class="breakdown-value resolved">{{ abnormalOverview.handlingSummary?.resolved_count || 0 }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="charts-row">
      <el-col :span="12">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>工位负载</span>
          </template>
          <div ref="workstationChart" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>器型分布</span>
          </template>
          <div ref="instrumentChart" class="chart"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="charts-row">
      <el-col :span="12">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>返修原因统计</span>
          </template>
          <div ref="repairChart" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>异常提醒</span>
          </template>
          <div class="alerts">
            <el-alert
              v-if="highScrapBatches.length > 0"
              title="高报废泥料批次"
              type="error"
              :closable="false"
              class="alert-item"
            >
              <ul>
                <li v-for="batch in highScrapBatches" :key="batch.id">
                  {{ batch.batch_no }} - 报废率 {{ batch.scrap_rate }}%
                </li>
              </ul>
            </el-alert>
            <el-alert
              v-if="reblowBacklog.pending_reblow_count > 5"
              title="复吹积压预警"
              type="warning"
              :closable="false"
              class="alert-item"
            >
              待复吹工单: {{ reblowBacklog.pending_reblow_count }} 个，平均复吹次数: {{ reblowBacklog.avg_reblow_count?.toFixed(1) || 0 }} 次
            </el-alert>
            <el-alert
              v-if="repairAnomalies.length > 0"
              title="返修异常工单"
              type="warning"
              :closable="false"
              class="alert-item"
            >
              <ul>
                <li v-for="order in repairAnomalies" :key="order.id">
                  {{ order.order_no }} - 返修 {{ order.repair_count }} 次
                </li>
              </ul>
            </el-alert>
            <el-alert
              v-if="unhandledAbnormalCount > 0"
              title="异常工单未跟进"
              type="error"
              :closable="false"
              class="alert-item"
            >
              有 {{ unhandledAbnormalCount }} 个异常工单尚未跟进处理，请及时安排处理
            </el-alert>
            <el-empty v-if="!hasAlerts" description="暂无异常" :image-size="100" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="charts-row">
      <el-col :span="8">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>异常分布 - 按工位</span>
          </template>
          <div ref="abnormalWorkstationChart" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>异常分布 - 按责任人</span>
          </template>
          <div ref="abnormalCraftsmanChart" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="hover" class="chart-card">
          <template #header>
            <span>异常分布 - 按器型</span>
          </template>
          <div ref="abnormalInstrumentChart" class="chart"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="hover" class="pending-table">
      <template #header>
        <div class="table-header">
          <span>待处理工单列表</span>
          <el-select v-model="handlingStatusFilter" placeholder="处理状态" clearable size="small" style="width: 130px" @change="filterPendingList">
            <el-option label="全部" value="" />
            <el-option label="未跟进" value="unhandled" />
            <el-option label="待处理" value="pending" />
            <el-option label="处理中" value="processing" />
            <el-option label="已处理" value="resolved" />
          </el-select>
        </div>
      </template>
      <el-table :data="filteredPendingList" style="width: 100%">
        <el-table-column prop="order_no" label="工单编号" width="120" />
        <el-table-column prop="instrument_type_name" label="器型" width="100" />
        <el-table-column prop="clay_batch_no" label="泥料批次" width="120" />
        <el-table-column prop="workstation_name" label="工位" width="100" />
        <el-table-column prop="craftsman_name" label="责任人" width="100" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常处理" width="100">
          <template #default="{ row }">
            <el-tag
              v-if="row.is_abnormal"
              :type="getExceptionHandlingStatusType(row.exception_handling_status)"
              size="small"
            >
              {{ getExceptionHandlingStatusLabel(row.exception_handling_status) }}
            </el-tag>
            <span v-else style="color: #c0c4cc; font-size: 12px">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="180" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import * as echarts from 'echarts'
import { Document, CircleCheck, Warning, CircleClose } from '@element-plus/icons-vue'
import { statistics, orders } from '@/api'
import { getStatusLabel, getStatusType, getExceptionHandlingStatusLabel, getExceptionHandlingStatusType } from '@/utils/status'

const workstationChart = ref()
const instrumentChart = ref()
const repairChart = ref()
const abnormalWorkstationChart = ref()
const abnormalCraftsmanChart = ref()
const abnormalInstrumentChart = ref()

const dashboardData = ref({})
const pendingList = ref([])
const highScrapBatches = ref([])
const reblowBacklog = ref({ pending_reblow_count: 0, avg_reblow_count: 0 })
const repairAnomalies = ref([])
const abnormalOverview = ref({})
const abnormalDistribution = ref({})
const handlingStatusFilter = ref('')

const pendingOrders = computed(() => {
  const summary = dashboardData.value.statusSummary || []
  const pendingStatuses = ['pending_forming', 'forming', 'forming_done', 'pending_trimming', 'trimming', 'trimming_done', 'pending_testing', 'testing', 'pending_reblowing', 'reblowing']
  return summary.filter(s => pendingStatuses.includes(s.status)).reduce((sum, s) => sum + s.count, 0)
})

const completedOrders = computed(() => {
  const summary = dashboardData.value.statusSummary || []
  return summary.find(s => s.status === 'completed')?.count || 0
})

const repairingOrders = computed(() => {
  const summary = dashboardData.value.statusSummary || []
  return summary.find(s => s.status === 'repairing')?.count || 0
})

const scrappedOrders = computed(() => {
  const summary = dashboardData.value.statusSummary || []
  return summary.find(s => s.status === 'scrapped')?.count || 0
})

const unhandledAbnormalCount = computed(() => {
  return abnormalOverview.value.handlingSummary?.unhandled_count || 0
})

const hasAlerts = computed(() => {
  return highScrapBatches.value.length > 0 || 
         reblowBacklog.value.pending_reblow_count > 5 || 
         repairAnomalies.value.length > 0 ||
         unhandledAbnormalCount.value > 0
})

const filteredPendingList = computed(() => {
  if (!handlingStatusFilter.value) return pendingList.value
  if (handlingStatusFilter.value === 'unhandled') {
    return pendingList.value.filter(o => o.is_abnormal && !o.exception_handling_status)
  }
  return pendingList.value.filter(o => o.exception_handling_status === handlingStatusFilter.value)
})

function filterPendingList() {}

async function fetchData() {
  const [dashboard, pending, scrap, reblow, repair, overview, distribution] = await Promise.all([
    statistics.dashboard(),
    orders.pending(),
    statistics.highScrapBatches(),
    statistics.reblowBacklog(),
    statistics.repairAnomalies(),
    statistics.abnormalOverview(),
    statistics.abnormalDistribution()
  ])
  
  dashboardData.value = dashboard
  pendingList.value = pending
  highScrapBatches.value = scrap
  reblowBacklog.value = reblow
  repairAnomalies.value = repair
  abnormalOverview.value = overview
  abnormalDistribution.value = distribution
  
  initCharts()
}

function initCharts() {
  initWorkstationChart()
  initInstrumentChart()
  initRepairChart()
  initAbnormalWorkstationChart()
  initAbnormalCraftsmanChart()
  initAbnormalInstrumentChart()
}

function initWorkstationChart() {
  const data = dashboardData.value.workstationLoad || []
  const chart = echarts.init(workstationChart.value)
  
  const option = {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: data.map(d => d.name)
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 1,
      interval: 1
    },
    series: [{
      data: data.map(d => d.active_orders),
      type: 'bar',
      itemStyle: {
        color: (params) => {
          return data[params.dataIndex].status === 'idle' ? '#67c23a' : '#409eff'
        }
      }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

function initInstrumentChart() {
  const data = dashboardData.value.instrumentDistribution || []
  const chart = echarts.init(instrumentChart.value)
  
  const option = {
    tooltip: { trigger: 'item' },
    legend: { bottom: '5%' },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      data: data.map(d => ({ value: d.order_count, name: d.name })),
      emphasis: {
        itemStyle: {
          shadowBlur: 10,
          shadowOffsetX: 0,
          shadowColor: 'rgba(0, 0, 0, 0.5)'
        }
      }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

function initRepairChart() {
  const data = dashboardData.value.repairReasons || []
  const chart = echarts.init(repairChart.value)
  
  const option = {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'value'
    },
    yAxis: {
      type: 'category',
      data: data.map(d => d.reason || '未知')
    },
    series: [{
      data: data.map(d => d.count),
      type: 'bar',
      itemStyle: { color: '#e6a23c' }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

function initAbnormalWorkstationChart() {
  const data = abnormalDistribution.value.byWorkstation || []
  const chart = echarts.init(abnormalWorkstationChart.value)
  
  const option = {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: data.map(d => d.name),
      axisLabel: { rotate: 30, fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      minInterval: 1
    },
    series: [{
      data: data.map(d => d.abnormal_count),
      type: 'bar',
      itemStyle: { color: '#f56c6c' }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

function initAbnormalCraftsmanChart() {
  const data = abnormalDistribution.value.byCraftsman || []
  const chart = echarts.init(abnormalCraftsmanChart.value)
  
  const option = {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: data.map(d => d.name),
      axisLabel: { rotate: 30, fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      minInterval: 1
    },
    series: [{
      data: data.map(d => d.abnormal_count),
      type: 'bar',
      itemStyle: { color: '#e6a23c' }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

function initAbnormalInstrumentChart() {
  const data = abnormalDistribution.value.byInstrumentType || []
  const chart = echarts.init(abnormalInstrumentChart.value)
  
  const option = {
    tooltip: { trigger: 'item' },
    legend: { bottom: '5%' },
    series: [{
      type: 'pie',
      radius: ['35%', '65%'],
      data: data.map(d => ({ value: d.abnormal_count, name: d.name })),
      emphasis: {
        itemStyle: {
          shadowBlur: 10,
          shadowOffsetX: 0,
          shadowColor: 'rgba(0, 0, 0, 0.5)'
        }
      }
    }]
  }
  
  chart.setOption(option)
  window.addEventListener('resize', () => chart.resize())
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.dashboard {
  padding: 0;
}

.stat-cards {
  margin-bottom: 20px;
}

.stat-card {
  height: 100px;
}

.stat-content {
  display: flex;
  align-items: center;
  gap: 15px;
}

.stat-icon {
  width: 50px;
  height: 50px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: white;
}

.stat-icon.blue { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
.stat-icon.green { background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%); }
.stat-icon.orange { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); }
.stat-icon.red { background: linear-gradient(135deg, #eb3349 0%, #f45c43 100%); }

.stat-value {
  font-size: 28px;
  font-weight: bold;
  color: #303133;
}

.stat-label {
  font-size: 14px;
  color: #909399;
}

.breakdown-card {
  height: 80px;
}

.breakdown-content {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
}

.breakdown-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.breakdown-label {
  font-size: 14px;
  color: #909399;
}

.breakdown-value {
  font-size: 24px;
  font-weight: bold;
}

.breakdown-value.timeout {
  color: #f56c6c;
}

.breakdown-value.repair {
  color: #e6a23c;
}

.breakdown-value.reblow {
  color: #409eff;
}

.breakdown-value.unhandled {
  color: #909399;
}

.breakdown-value.pending {
  color: #f56c6c;
}

.breakdown-value.processing {
  color: #e6a23c;
}

.breakdown-value.resolved {
  color: #67c23a;
}

.charts-row {
  margin-bottom: 20px;
}

.chart-card {
  height: 350px;
}

.chart {
  height: 280px;
  width: 100%;
}

.alerts {
  max-height: 280px;
  overflow-y: auto;
}

.alert-item {
  margin-bottom: 10px;
}

.pending-table {
  margin-bottom: 20px;
}

.table-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
