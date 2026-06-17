<template>
  <div class="craftsman-page">
    <el-card shadow="hover">
      <template #header>
        <div class="card-header">
          <span>工匠操作</span>
          <el-button type="primary" @click="fetchData">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
        </div>
      </template>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="待处理工单" name="pending">
          <el-alert
            v-if="myExceptionHandlings.length > 0"
            title="您有异常工单需要跟进处理"
            type="warning"
            :closable="false"
            show-icon
            class="exception-alert"
          >
            <div class="exception-alert-content">
              <span>您有 <strong>{{ myExceptionHandlings.length }}</strong> 个异常工单待跟进处理：</span>
              <div class="exception-handling-list">
                <div v-for="item in myExceptionHandlings" :key="item.id" class="exception-handling-item">
                  <el-tag :type="item.handling_status === 'pending' ? 'danger' : 'warning'" size="small">
                    {{ item.handling_status === 'pending' ? '待处理' : '处理中' }}
                  </el-tag>
                  <span class="handling-order-no">{{ item.order_no }}</span>
                  <span class="handling-opinion-text">{{ item.handling_opinion }}</span>
                  <span v-if="item.expected_completion_time" class="handling-deadline">
                    预计处理时间：{{ item.expected_completion_time }}
                  </span>
                </div>
              </div>
            </div>
          </el-alert>

          <el-table :data="pendingOrders" style="width: 100%" border>
            <el-table-column prop="order_no" label="工单编号" width="120" />
            <el-table-column prop="instrument_type_name" label="器型" width="100" />
            <el-table-column prop="clay_batch_no" label="泥料批次" width="120" />
            <el-table-column label="当前状态" width="120">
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
            <el-table-column label="可用操作" width="300">
              <template #default="{ row }">
                <template v-if="row.status === 'pending_forming'">
                  <el-button type="primary" size="small" @click="startProcess(row, 'forming')">开始成型</el-button>
                </template>
                <template v-else-if="row.status === 'forming'">
                  <el-button type="success" size="small" @click="completeProcess(row, 'forming')">完成成型</el-button>
                </template>
                <template v-else-if="row.status === 'forming_done'">
                  <el-button type="primary" size="small" @click="startProcess(row, 'trimming')">开始修口</el-button>
                </template>
                <template v-else-if="row.status === 'trimming'">
                  <el-button type="success" size="small" @click="completeProcess(row, 'trimming')">完成修口</el-button>
                </template>
                <template v-else-if="row.status === 'trimming_done' || row.status === 'pending_testing'">
                  <el-button type="primary" size="small" @click="startProcess(row, 'testing')">开始试吹</el-button>
                </template>
                <template v-else-if="row.status === 'testing'">
                  <el-button type="success" size="small" @click="completeProcess(row, 'testing')">完成试吹</el-button>
                </template>
                <template v-else-if="row.status === 'pending_reblowing'">
                  <el-button type="primary" size="small" @click="startProcess(row, 'reblowing')">开始复吹</el-button>
                </template>
                <template v-else-if="row.status === 'reblowing'">
                  <el-button type="success" size="small" @click="completeProcess(row, 'reblowing')">完成复吹</el-button>
                </template>
                <template v-else-if="row.status === 'testing_done' || row.status === 'reblowing_done'">
                  <el-button type="success" size="small" @click="completeOrder(row)">完工</el-button>
                  <el-button type="warning" size="small" @click="startProcess(row, 'repair')">返修</el-button>
                </template>
                <template v-else-if="row.status === 'repairing'">
                  <el-button type="success" size="small" @click="completeProcess(row, 'repair')">完成返修</el-button>
                </template>
                <el-button type="danger" size="small" @click="scrapOrder(row)">报废</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="异常跟进" name="exception" v-if="myExceptionHandlings.length > 0">
          <el-table :data="myExceptionHandlings" style="width: 100%" border>
            <el-table-column prop="order_no" label="工单编号" width="120" />
            <el-table-column prop="instrument_type_name" label="器型" width="100" />
            <el-table-column label="工单状态" width="100">
              <template #default="{ row }">
                <el-tag :type="getStatusType(row.order_status)">
                  {{ getStatusLabel(row.order_status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="跟进状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.handling_status === 'pending' ? 'danger' : 'warning'" size="small">
                  {{ row.handling_status === 'pending' ? '待处理' : '处理中' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="handling_opinion" label="处理意见" min-width="200" />
            <el-table-column prop="expected_completion_time" label="预计处理时间" width="180" />
            <el-table-column prop="created_at" label="创建时间" width="180" />
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="我的工位" name="workstations">
          <el-row :gutter="20">
            <el-col :span="8" v-for="ws in workstationList" :key="ws.id">
              <el-card shadow="hover" class="workstation-card" :class="{ 'busy': ws.active_orders > 0 }">
                <div class="ws-header">
                  <span class="ws-name">{{ ws.name }}</span>
                  <el-tag :type="ws.active_orders > 0 ? 'danger' : 'success'">
                    {{ ws.active_orders > 0 ? '占用中' : '空闲' }}
                  </el-tag>
                </div>
                <div class="ws-type">
                  <el-tag>{{ getWorkstationTypeLabel(ws.type) }}</el-tag>
                </div>
                <div v-if="ws.current_order_no" class="ws-order">
                  当前工单: {{ ws.current_order_no }}
                </div>
              </el-card>
            </el-col>
          </el-row>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-dialog v-model="processDialogVisible" :title="dialogTitle" width="500px">
      <el-form :model="processForm" label-width="100px">
        <el-form-item label="选择工位" v-if="isStartProcess">
          <el-select v-model="processForm.workstation_id" style="width: 100%">
            <el-option 
              v-for="ws in availableWorkstations" 
              :key="ws.id" 
              :label="ws.name" 
              :value="ws.id" 
            />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input type="textarea" v-model="processForm.notes" :rows="3" />
        </el-form-item>
        <template v-if="processType === 'testing' || processType === 'reblowing'">
          <el-form-item label="音区备注">
            <el-input type="textarea" v-model="processForm.tone_notes" :rows="2" />
          </el-form-item>
          <el-form-item label="孔位调整">
            <el-input type="textarea" v-model="processForm.hole_adjustment" :rows="2" />
          </el-form-item>
          <el-form-item v-if="processType === 'testing'" label="需要复吹">
            <el-switch v-model="processForm.need_reblow" />
          </el-form-item>
          <el-form-item v-if="processType === 'reblowing'" label="需要返修">
            <el-switch v-model="processForm.need_repair" />
          </el-form-item>
        </template>
        <template v-if="processType === 'repair' && !isStartProcess">
          <el-form-item label="需要重新试吹">
            <el-switch v-model="processForm.need_retest" />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="processDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmProcess">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="scrapDialogVisible" title="报废确认" width="400px">
      <el-form :model="scrapForm" label-width="100px">
        <el-form-item label="报废原因">
          <el-input type="textarea" v-model="scrapForm.scrap_reason" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="scrapDialogVisible = false">取消</el-button>
        <el-button type="danger" @click="confirmScrap">确认报废</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { orders, workstations, exceptionHandling } from '@/api'
import { getStatusLabel, getStatusType, getWorkstationTypeLabel, getExceptionHandlingStatusLabel, getExceptionHandlingStatusType } from '@/utils/status'

const activeTab = ref('pending')
const pendingOrders = ref([])
const workstationList = ref([])
const allWorkstations = ref([])
const myExceptionHandlings = ref([])

const processDialogVisible = ref(false)
const scrapDialogVisible = ref(false)
const currentOrder = ref(null)
const processType = ref('')
const isStartProcess = ref(false)

const processForm = reactive({
  workstation_id: '',
  notes: '',
  tone_notes: '',
  hole_adjustment: '',
  need_reblow: false,
  need_repair: false,
  need_retest: false
})

const scrapForm = reactive({
  scrap_reason: ''
})

const dialogTitle = computed(() => {
  const titles = {
    forming: isStartProcess.value ? '开始成型' : '完成成型',
    trimming: isStartProcess.value ? '开始修口' : '完成修口',
    testing: isStartProcess.value ? '开始试吹' : '完成试吹',
    reblowing: isStartProcess.value ? '开始复吹' : '完成复吹',
    repair: isStartProcess.value ? '开始返修' : '完成返修'
  }
  return titles[processType.value] || ''
})

const availableWorkstations = computed(() => {
  const typeMap = {
    forming: 'forming',
    trimming: 'trimming',
    testing: 'testing',
    reblowing: 'reblowing',
    repair: 'repairing'
  }
  const requiredType = typeMap[processType.value]
  return allWorkstations.value.filter(w => {
    if (requiredType && w.type !== requiredType) return false
    return !w.current_order_no
  })
})

async function fetchData() {
  const [pending, ws, myHandlings] = await Promise.all([
    orders.pending(),
    workstations.list(),
    exceptionHandling.myPending().catch(() => [])
  ])
  pendingOrders.value = pending
  workstationList.value = ws
  allWorkstations.value = ws
  myExceptionHandlings.value = myHandlings
}

function startProcess(row, type) {
  currentOrder.value = row
  processType.value = type
  isStartProcess.value = true
  processForm.workstation_id = ''
  processForm.notes = ''
  processForm.tone_notes = ''
  processForm.hole_adjustment = ''
  processForm.need_reblow = false
  processForm.need_repair = false
  processForm.need_retest = false
  processDialogVisible.value = true
}

function completeProcess(row, type) {
  currentOrder.value = row
  processType.value = type
  isStartProcess.value = false
  processForm.notes = ''
  processForm.tone_notes = ''
  processForm.hole_adjustment = ''
  processForm.need_reblow = false
  processForm.need_repair = false
  processForm.need_retest = false
  processDialogVisible.value = true
}

async function confirmProcess() {
  let apiMethod
  
  if (isStartProcess.value) {
    const startMethods = {
      forming: orders.startForming,
      trimming: orders.startTrimming,
      testing: orders.startTesting,
      reblowing: orders.startReblowing,
      repair: orders.startRepair
    }
    apiMethod = startMethods[processType.value]
  } else {
    const completeMethods = {
      forming: orders.completeForming,
      trimming: orders.completeTrimming,
      testing: orders.completeTesting,
      reblowing: orders.completeReblowing,
      repair: orders.completeRepair
    }
    apiMethod = completeMethods[processType.value]
  }
  
  if (apiMethod) {
    const data = { ...processForm }
    if (processType.value === 'testing' && !isStartProcess.value) {
      data.need_reblow = processForm.need_reblow
    }
    if (processType.value === 'reblowing' && !isStartProcess.value) {
      data.need_repair = processForm.need_repair
    }
    
    await apiMethod(currentOrder.value.id, data)
    ElMessage.success('操作成功')
    processDialogVisible.value = false
    fetchData()
  }
}

async function completeOrder(row) {
  await orders.complete(row.id, { notes: '工单完工' })
  ElMessage.success('工单已完工')
  fetchData()
}

function scrapOrder(row) {
  currentOrder.value = row
  scrapForm.scrap_reason = ''
  scrapDialogVisible.value = true
}

async function confirmScrap() {
  await orders.scrap(currentOrder.value.id, scrapForm)
  ElMessage.success('工单已报废')
  scrapDialogVisible.value = false
  fetchData()
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.craftsman-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.exception-alert {
  margin-bottom: 16px;
}

.exception-alert-content {
  font-size: 14px;
}

.exception-handling-list {
  margin-top: 8px;
}

.exception-handling-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px dashed #ebeef5;
  font-size: 13px;
}

.exception-handling-item:last-child {
  border-bottom: none;
}

.handling-order-no {
  font-weight: 500;
  color: #303133;
}

.handling-opinion-text {
  color: #606266;
  flex: 1;
}

.handling-deadline {
  color: #e6a23c;
  font-size: 12px;
  white-space: nowrap;
}

.workstation-card {
  margin-bottom: 20px;
  transition: all 0.3s;
}

.workstation-card.busy {
  border-color: #f56c6c;
}

.ws-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.ws-name {
  font-size: 16px;
  font-weight: bold;
}

.ws-type {
  margin-bottom: 10px;
}

.ws-order {
  color: #909399;
  font-size: 14px;
}
</style>
