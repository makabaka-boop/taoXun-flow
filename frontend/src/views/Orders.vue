<template>
  <div class="orders-page">
    <el-card shadow="hover">
      <template #header>
        <div class="card-header">
          <span>订单列表</span>
          <el-button type="primary" @click="showCreateDialog" v-if="userStore.isAdmin">
            <el-icon><Plus /></el-icon>
            新建订单
          </el-button>
        </div>
      </template>

      <el-form :inline="true" :model="filterForm" class="filter-form">
        <el-form-item label="器型">
          <el-select v-model="filterForm.instrument_type_id" placeholder="全部" clearable style="width: 150px">
            <el-option v-for="item in instrumentTypes" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="工位">
          <el-select v-model="filterForm.workstation_id" placeholder="全部" clearable style="width: 150px">
            <el-option v-for="item in workstations" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="责任人">
          <el-select v-model="filterForm.craftsman_id" placeholder="全部" clearable style="width: 150px">
            <el-option v-for="item in craftsmen" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filterForm.status" placeholder="全部" clearable style="width: 150px">
            <el-option v-for="(value, key) in statusMap" :key="key" :label="value.label" :value="key" />
          </el-select>
        </el-form-item>
        <el-form-item label="异常状态">
          <el-select v-model="filterForm.abnormal_status" placeholder="全部" clearable style="width: 150px">
            <el-option label="正常" value="normal" />
            <el-option label="异常" value="abnormal" />
          </el-select>
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select v-model="filterForm.handle_status" placeholder="全部" clearable style="width: 150px">
            <el-option label="未跟进" value="none" />
            <el-option label="待处理" value="pending" />
            <el-option label="处理中" value="processing" />
            <el-option label="已处理" value="resolved" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 280px"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="fetchOrders">查询</el-button>
          <el-button @click="resetFilter">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="orderList" style="width: 100%" border :row-class-name="tableRowClassName">
        <el-table-column prop="order_no" label="工单编号" width="120" fixed>
          <template #default="{ row }">
            <span>{{ row.order_no }}</span>
            <el-tag v-if="row.is_abnormal" type="danger" size="small" effect="dark" class="abnormal-badge">异常</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="instrument_type_name" label="器型" width="100" />
        <el-table-column prop="clay_batch_no" label="泥料批次" width="120" />
        <el-table-column prop="workstation_name" label="工位" width="100" />
        <el-table-column prop="craftsman_name" label="责任人" width="100" />
        <el-table-column prop="quantity" label="数量" width="80" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">
              {{ getStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="返修/复吹" width="120">
          <template #default="{ row }">
            <span :class="{ 'count-warning': row.repair_count >= 2 }">返修: {{ row.repair_count || 0 }}次</span><br/>
            <span :class="{ 'count-warning': row.reblow_count >= 2 }">复吹: {{ row.reblow_count || 0 }}次</span>
          </template>
        </el-table-column>
        <el-table-column label="停留时长" width="120">
          <template #default="{ row }">
            <span :class="{ 'time-warning': row.is_abnormal && row.hours_in_status }">
              {{ formatHoursInStatus(row.hours_in_status) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="处理状态" width="110">
          <template #default="{ row }">
            <el-tag v-if="row.handle_status" :type="getHandleStatusType(row.handle_status)" size="small">
              {{ getHandleStatusLabel(row.handle_status) }}
            </el-tag>
            <span v-else class="no-follow">未跟进</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="180" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row)">详情</el-button>
            <el-button type="danger" link @click="deleteOrder(row)" v-if="userStore.isAdmin">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="createDialogVisible" title="新建订单" width="500px">
      <el-form :model="orderForm" :rules="orderRules" ref="orderFormRef" label-width="100px">
        <el-form-item label="工单编号" prop="order_no">
          <el-input v-model="orderForm.order_no" />
        </el-form-item>
        <el-form-item label="器型" prop="instrument_type_id">
          <el-select v-model="orderForm.instrument_type_id" style="width: 100%">
            <el-option v-for="item in instrumentTypes" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="泥料批次" prop="clay_batch_id">
          <el-select v-model="orderForm.clay_batch_id" style="width: 100%">
            <el-option v-for="item in clayBatches" :key="item.id" :label="item.batch_no" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="工位" prop="workstation_id">
          <el-select v-model="orderForm.workstation_id" style="width: 100%" clearable>
            <el-option v-for="item in workstations" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="责任人" prop="craftsman_id">
          <el-select v-model="orderForm.craftsman_id" style="width: 100%" clearable>
            <el-option v-for="item in craftsmen" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="数量" prop="quantity">
          <el-input-number v-model="orderForm.quantity" :min="1" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="createOrder">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detailDialogVisible" title="订单详情" width="700px">
      <el-descriptions :column="2" border v-if="currentOrder">
        <el-descriptions-item label="工单编号">{{ currentOrder.order_no }}</el-descriptions-item>
        <el-descriptions-item label="器型">{{ currentOrder.instrument_type_name }}</el-descriptions-item>
        <el-descriptions-item label="泥料批次">{{ currentOrder.clay_batch_no }}</el-descriptions-item>
        <el-descriptions-item label="工位">{{ currentOrder.workstation_name }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="getStatusType(currentOrder.status)">{{ getStatusLabel(currentOrder.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="数量">{{ currentOrder.quantity }}</el-descriptions-item>
        <el-descriptions-item label="当前环节停留时长">
          <span :class="{ 'time-warning': currentOrder.is_abnormal }">
            {{ formatHoursInStatus(currentOrder.hours_in_status) }}
          </span>
        </el-descriptions-item>
        <el-descriptions-item label="最近流转时间">{{ currentOrder.last_status_change_at || '-' }}</el-descriptions-item>
        <el-descriptions-item label="音区备注" :span="2">{{ currentOrder.tone_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="孔位调整" :span="2">{{ currentOrder.hole_adjustment || '-' }}</el-descriptions-item>
        <el-descriptions-item label="成型备注" :span="2">{{ currentOrder.forming_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="修口备注" :span="2">{{ currentOrder.trimming_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="试吹备注" :span="2">{{ currentOrder.testing_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="复吹备注" :span="2">{{ currentOrder.reblowing_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="返修备注" :span="2">{{ currentOrder.repair_notes || '-' }}</el-descriptions-item>
        <el-descriptions-item label="报废原因" :span="2">{{ currentOrder.scrap_reason || '-' }}</el-descriptions-item>
      </el-descriptions>

      <div v-if="currentOrder && currentOrder.is_abnormal" class="abnormal-section">
        <el-alert
          title="异常预警"
          type="error"
          :closable="false"
          show-icon
        >
          <ul class="abnormal-reasons">
            <li v-for="(reason, idx) in currentOrder.abnormal_reasons" :key="idx">{{ reason }}</li>
          </ul>
          <div v-if="currentOrder.handle_status" class="follow-status-bar">
            <el-tag :type="getHandleStatusType(currentOrder.handle_status)" size="small">
              {{ getHandleStatusLabel(currentOrder.handle_status) }}
            </el-tag>
            <span v-if="currentOrder.follow_user_name" class="follow-info">
              跟进人：{{ currentOrder.follow_user_name }}
            </span>
            <span v-if="currentOrder.expected_handle_time" class="follow-info">
              预计处理：{{ currentOrder.expected_handle_time }}
            </span>
          </div>
        </el-alert>
      </div>

      <div v-if="currentOrder && currentOrder.is_abnormal" class="follow-up-section">
        <div class="section-header">
          <span>异常处理跟进</span>
          <el-button 
            type="primary" 
            size="small" 
            @click="showCreateFollowUpDialog"
            v-if="userStore.isAdmin"
          >
            <el-icon><Plus /></el-icon>
            新增跟进
          </el-button>
        </div>

        <el-timeline v-if="followUpList.length > 0" class="follow-up-timeline">
          <el-timeline-item
            v-for="item in followUpList"
            :key="item.id"
            :timestamp="item.created_at"
            placement="top"
          >
            <div class="follow-up-item">
              <div class="follow-up-header">
                <el-tag :type="getHandleStatusType(item.handle_status)" size="small">
                  {{ getHandleStatusLabel(item.handle_status) }}
                </el-tag>
                <span class="follow-up-user">{{ item.created_by_name || '系统' }}</span>
                <div class="follow-up-actions" v-if="userStore.isAdmin">
                  <el-button type="primary" link size="small" @click="showEditFollowUpDialog(item)">
                    编辑
                  </el-button>
                  <el-button type="danger" link size="small" @click="deleteFollowUp(item)">
                    删除
                  </el-button>
                </div>
              </div>
              <div class="follow-up-content">
                <p v-if="item.handle_opinion"><strong>处理意见：</strong>{{ item.handle_opinion }}</p>
                <p v-if="item.follow_user_name"><strong>跟进责任人：</strong>{{ item.follow_user_name }}</p>
                <p v-if="item.expected_handle_time"><strong>预计处理时间：</strong>{{ item.expected_handle_time }}</p>
              </div>
            </div>
          </el-timeline-item>
        </el-timeline>
        <el-empty v-else description="暂无跟进记录" :image-size="80" />
      </div>
      
      <h4 style="margin: 20px 0 10px">操作历史</h4>
      <el-timeline>
        <el-timeline-item
          v-for="item in orderHistory"
          :key="item.id"
          :timestamp="item.created_at"
          placement="top"
        >
          <el-tag :type="getStatusType(item.status)">{{ getStatusLabel(item.status) }}</el-tag>
          <span style="margin-left: 10px">{{ item.user_name || '系统' }}</span>
          <p v-if="item.notes" style="margin-top: 5px; color: #606266">{{ item.notes }}</p>
        </el-timeline-item>
      </el-timeline>
    </el-dialog>

    <el-dialog v-model="followUpDialogVisible" :title="isEditFollowUp ? '编辑跟进记录' : '新增跟进记录'" width="500px">
      <el-form :model="followUpForm" :rules="followUpRules" ref="followUpFormRef" label-width="100px">
        <el-form-item label="处理状态" prop="handle_status">
          <el-select v-model="followUpForm.handle_status" style="width: 100%">
            <el-option label="待处理" value="pending" />
            <el-option label="处理中" value="processing" />
            <el-option label="已处理" value="resolved" />
          </el-select>
        </el-form-item>
        <el-form-item label="跟进责任人" prop="follow_user_id">
          <el-select v-model="followUpForm.follow_user_id" style="width: 100%" clearable>
            <el-option v-for="user in allUsers" :key="user.id" :label="user.name" :value="user.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="预计处理时间" prop="expected_handle_time">
          <el-date-picker
            v-model="followUpForm.expected_handle_time"
            type="datetime"
            placeholder="选择日期时间"
            style="width: 100%"
            value-format="YYYY-MM-DD HH:mm:ss"
          />
        </el-form-item>
        <el-form-item label="处理意见" prop="handle_opinion">
          <el-input type="textarea" v-model="followUpForm.handle_opinion" :rows="4" placeholder="请输入处理意见" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="followUpDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitFollowUp">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useUserStore } from '@/store/user'
import { orders as ordersApi, instrumentTypes as instrumentTypesApi, clayBatches as clayBatchesApi, workstations as workstationsApi, users as usersApi } from '@/api'
import { statusMap, getStatusLabel, getStatusType, formatHoursInStatus, getHandleStatusLabel, getHandleStatusType } from '@/utils/status'

const userStore = useUserStore()

const orderList = ref([])
const instrumentTypes = ref([])
const clayBatches = ref([])
const workstations = ref([])
const craftsmen = ref([])
const allUsers = ref([])

const createDialogVisible = ref(false)
const detailDialogVisible = ref(false)
const followUpDialogVisible = ref(false)
const orderFormRef = ref()
const followUpFormRef = ref()
const currentOrder = ref(null)
const orderHistory = ref([])
const followUpList = ref([])
const dateRange = ref([])
const isEditFollowUp = ref(false)
const editingFollowUpId = ref(null)

const filterForm = reactive({
  instrument_type_id: '',
  workstation_id: '',
  craftsman_id: '',
  status: '',
  abnormal_status: '',
  handle_status: ''
})

const orderForm = reactive({
  order_no: '',
  instrument_type_id: '',
  clay_batch_id: '',
  workstation_id: '',
  craftsman_id: '',
  quantity: 1
})

const followUpForm = reactive({
  handle_status: 'pending',
  follow_user_id: '',
  expected_handle_time: '',
  handle_opinion: ''
})

const orderRules = {
  order_no: [{ required: true, message: '请输入工单编号', trigger: 'blur' }],
  instrument_type_id: [{ required: true, message: '请选择器型', trigger: 'change' }],
  clay_batch_id: [{ required: true, message: '请选择泥料批次', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }]
}

const followUpRules = {
  handle_status: [{ required: true, message: '请选择处理状态', trigger: 'change' }]
}

function tableRowClassName({ row }) {
  if (row.is_abnormal) return 'abnormal-row'
  return ''
}

async function fetchOrders() {
  const params = { ...filterForm }
  if (dateRange.value && dateRange.value.length === 2) {
    params.start_date = dateRange.value[0]
    params.end_date = dateRange.value[1]
  }
  Object.keys(params).forEach(key => {
    if (params[key] === '' || params[key] === null || params[key] === undefined) {
      delete params[key]
    }
  })
  orderList.value = await ordersApi.list(params)
}

async function fetchBaseData() {
  const [types, batches, stations, craftList, users] = await Promise.all([
    instrumentTypesApi.list(),
    clayBatchesApi.list(),
    workstationsApi.list(),
    usersApi.craftsmen(),
    usersApi.list()
  ])
  instrumentTypes.value = types
  clayBatches.value = batches
  workstations.value = stations
  craftsmen.value = craftList
  allUsers.value = users
}

function resetFilter() {
  filterForm.instrument_type_id = ''
  filterForm.workstation_id = ''
  filterForm.craftsman_id = ''
  filterForm.status = ''
  filterForm.abnormal_status = ''
  filterForm.handle_status = ''
  dateRange.value = []
  fetchOrders()
}

function showCreateDialog() {
  orderForm.order_no = `ORD${Date.now()}`
  orderForm.instrument_type_id = ''
  orderForm.clay_batch_id = ''
  orderForm.workstation_id = ''
  orderForm.craftsman_id = ''
  orderForm.quantity = 1
  createDialogVisible.value = true
}

async function createOrder() {
  if (!orderFormRef.value) return
  
  await orderFormRef.value.validate(async (valid) => {
    if (valid) {
      await ordersApi.create(orderForm)
      ElMessage.success('创建成功')
      createDialogVisible.value = false
      fetchOrders()
    }
  })
}

async function viewDetail(row) {
  const detail = await ordersApi.get(row.id)
  currentOrder.value = detail
  orderHistory.value = await ordersApi.history(row.id)
  if (detail.is_abnormal) {
    followUpList.value = await ordersApi.getAbnormalFollowUps(row.id)
  } else {
    followUpList.value = []
  }
  detailDialogVisible.value = true
}

function showCreateFollowUpDialog() {
  isEditFollowUp.value = false
  editingFollowUpId.value = null
  followUpForm.handle_status = 'pending'
  followUpForm.follow_user_id = ''
  followUpForm.expected_handle_time = ''
  followUpForm.handle_opinion = ''
  followUpDialogVisible.value = true
}

function showEditFollowUpDialog(item) {
  isEditFollowUp.value = true
  editingFollowUpId.value = item.id
  followUpForm.handle_status = item.handle_status
  followUpForm.follow_user_id = item.follow_user_id || ''
  followUpForm.expected_handle_time = item.expected_handle_time || ''
  followUpForm.handle_opinion = item.handle_opinion || ''
  followUpDialogVisible.value = true
}

async function submitFollowUp() {
  if (!followUpFormRef.value) return
  
  await followUpFormRef.value.validate(async (valid) => {
    if (valid) {
      const data = {
        handle_status: followUpForm.handle_status,
        follow_user_id: followUpForm.follow_user_id || null,
        expected_handle_time: followUpForm.expected_handle_time || null,
        handle_opinion: followUpForm.handle_opinion || null
      }
      
      if (isEditFollowUp.value) {
        await ordersApi.updateAbnormalFollowUp(currentOrder.value.id, editingFollowUpId.value, data)
        ElMessage.success('更新成功')
      } else {
        data.abnormal_reasons = currentOrder.value.abnormal_reasons
        await ordersApi.createAbnormalFollowUp(currentOrder.value.id, data)
        ElMessage.success('创建成功')
      }
      
      followUpDialogVisible.value = false
      followUpList.value = await ordersApi.getAbnormalFollowUps(currentOrder.value.id)
      const detail = await ordersApi.get(currentOrder.value.id)
      currentOrder.value = detail
      fetchOrders()
    }
  })
}

async function deleteFollowUp(item) {
  await ElMessageBox.confirm('确定要删除这条跟进记录吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
  
  await ordersApi.deleteAbnormalFollowUp(currentOrder.value.id, item.id)
  ElMessage.success('删除成功')
  followUpList.value = await ordersApi.getAbnormalFollowUps(currentOrder.value.id)
  const detail = await ordersApi.get(currentOrder.value.id)
  currentOrder.value = detail
  fetchOrders()
}

async function deleteOrder(row) {
  await ElMessageBox.confirm('确定要删除这个订单吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
  
  await ordersApi.delete(row.id)
  ElMessage.success('删除成功')
  fetchOrders()
}

onMounted(() => {
  fetchOrders()
  fetchBaseData()
})
</script>

<style scoped>
.orders-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.filter-form {
  margin-bottom: 20px;
}

.abnormal-badge {
  margin-left: 6px;
  vertical-align: middle;
}

.count-warning {
  color: #f56c6c;
  font-weight: bold;
}

.time-warning {
  color: #f56c6c;
  font-weight: bold;
}

.abnormal-section {
  margin-top: 16px;
}

.abnormal-reasons {
  margin: 4px 0 0 0;
  padding-left: 18px;
}

.abnormal-reasons li {
  line-height: 1.8;
  color: #f56c6c;
  font-size: 13px;
}

.follow-status-bar {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.follow-info {
  font-size: 12px;
  color: #606266;
}

.follow-up-section {
  margin-top: 20px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  font-weight: bold;
  font-size: 14px;
  color: #303133;
}

.follow-up-timeline {
  padding-left: 8px;
}

.follow-up-item {
  background: #f5f7fa;
  padding: 12px;
  border-radius: 6px;
}

.follow-up-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.follow-up-user {
  font-size: 13px;
  color: #606266;
}

.follow-up-actions {
  margin-left: auto;
}

.follow-up-content p {
  margin: 4px 0;
  font-size: 13px;
  color: #606266;
}

.no-follow {
  color: #909399;
  font-size: 12px;
}
</style>

<style>
.el-table .abnormal-row {
  background-color: #fef0f0 !important;
}

.el-table .abnormal-row:hover > td {
  background-color: #fde2e2 !important;
}
</style>
