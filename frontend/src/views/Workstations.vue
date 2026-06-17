<template>
  <div class="page">
    <el-card shadow="hover">
      <template #header>
        <div class="card-header">
          <span>工位管理</span>
          <el-button type="primary" @click="showCreateDialog">
            <el-icon><Plus /></el-icon>
            新增工位
          </el-button>
        </div>
      </template>

      <el-table :data="list" style="width: 100%" :row-class-name="tableRowClassName">
        <el-table-column prop="name" label="工位名称" width="180" />
        <el-table-column label="工位类型" width="150">
          <template #default="{ row }">
            <el-tag>{{ getWorkstationTypeLabel(row.type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="row.status === 'idle' ? 'success' : 'warning'">
              {{ row.status === 'idle' ? '空闲' : '使用中' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="current_order_no" label="当前工单" width="150" />
        <el-table-column label="活跃工单" width="100">
          <template #default="{ row }">
            <span>{{ row.active_orders || 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="异常工单" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.abnormal_orders > 0" type="danger" effect="dark">
              {{ row.abnormal_orders }} 个异常
            </el-tag>
            <span v-else class="normal-text">无异常</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="180" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button type="primary" link @click="showEditDialog(row)">编辑</el-button>
            <el-button type="danger" link @click="deleteItem(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑工位' : '新增工位'" width="500px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="工位名称" prop="name">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="工位类型" prop="type">
          <el-select v-model="form.type" style="width: 100%">
            <el-option label="成型工位" value="forming" />
            <el-option label="修口工位" value="trimming" />
            <el-option label="试吹工位" value="testing" />
            <el-option label="复吹工位" value="reblowing" />
            <el-option label="返修工位" value="repairing" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态" prop="status" v-if="isEdit">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="空闲" value="idle" />
            <el-option label="使用中" value="busy" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { workstations } from '@/api'
import { getWorkstationTypeLabel } from '@/utils/status'

const list = ref([])
const dialogVisible = ref(false)
const formRef = ref()
const isEdit = ref(false)
const editId = ref(null)

const form = reactive({
  name: '',
  type: 'forming',
  status: 'idle'
})

const rules = {
  name: [{ required: true, message: '请输入工位名称', trigger: 'blur' }],
  type: [{ required: true, message: '请选择工位类型', trigger: 'change' }]
}

function tableRowClassName({ row }) {
  if (row.abnormal_orders > 0) return 'ws-abnormal-row'
  return ''
}

async function fetchData() {
  list.value = await workstations.list()
}

function showCreateDialog() {
  isEdit.value = false
  editId.value = null
  form.name = ''
  form.type = 'forming'
  form.status = 'idle'
  dialogVisible.value = true
}

function showEditDialog(row) {
  isEdit.value = true
  editId.value = row.id
  form.name = row.name
  form.type = row.type
  form.status = row.status
  dialogVisible.value = true
}

async function submit() {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (valid) {
      if (isEdit.value) {
        await workstations.update(editId.value, form)
        ElMessage.success('更新成功')
      } else {
        await workstations.create(form)
        ElMessage.success('创建成功')
      }
      dialogVisible.value = false
      fetchData()
    }
  })
}

async function deleteItem(row) {
  await ElMessageBox.confirm('确定要删除这个工位吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
  
  await workstations.delete(row.id)
  ElMessage.success('删除成功')
  fetchData()
}

onMounted(() => {
  fetchData()
})
</script>

<style scoped>
.page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.normal-text {
  color: #67c23a;
  font-size: 13px;
}
</style>

<style>
.el-table .ws-abnormal-row {
  background-color: #fdf6ec !important;
}

.el-table .ws-abnormal-row:hover > td {
  background-color: #faecd8 !important;
}
</style>
