<template>
  <div class="page">
    <el-card shadow="hover">
      <template #header>
        <div class="card-header">
          <span>泥料批次管理</span>
          <el-button type="primary" @click="showCreateDialog">
            <el-icon><Plus /></el-icon>
            新增批次
          </el-button>
        </div>
      </template>

      <el-table :data="list" style="width: 100%">
        <el-table-column prop="batch_no" label="批次编号" width="150" />
        <el-table-column prop="material" label="泥料材质" width="150" />
        <el-table-column prop="production_date" label="生产日期" width="120" />
        <el-table-column prop="quantity" label="数量" width="100" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'info'">
              {{ row.status === 'active' ? '可用' : '停用' }}
            </el-tag>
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

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑批次' : '新增批次'" width="500px">
      <el-form :model="form" :rules="rules" ref="formRef" label-width="100px">
        <el-form-item label="批次编号" prop="batch_no">
          <el-input v-model="form.batch_no" />
        </el-form-item>
        <el-form-item label="泥料材质" prop="material">
          <el-input v-model="form.material" />
        </el-form-item>
        <el-form-item label="生产日期" prop="production_date">
          <el-date-picker v-model="form.production_date" type="date" style="width: 100%" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="数量" prop="quantity">
          <el-input-number v-model="form.quantity" :min="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="form.status" style="width: 100%">
            <el-option label="可用" value="active" />
            <el-option label="停用" value="inactive" />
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
import { clayBatches } from '@/api'

const list = ref([])
const dialogVisible = ref(false)
const formRef = ref()
const isEdit = ref(false)
const editId = ref(null)

const form = reactive({
  batch_no: '',
  material: '',
  production_date: '',
  quantity: 1,
  status: 'active'
})

const rules = {
  batch_no: [{ required: true, message: '请输入批次编号', trigger: 'blur' }],
  material: [{ required: true, message: '请输入泥料材质', trigger: 'blur' }],
  production_date: [{ required: true, message: '请选择生产日期', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }]
}

async function fetchData() {
  list.value = await clayBatches.list()
}

function showCreateDialog() {
  isEdit.value = false
  editId.value = null
  form.batch_no = `CLAY${Date.now()}`
  form.material = ''
  form.production_date = ''
  form.quantity = 1
  form.status = 'active'
  dialogVisible.value = true
}

function showEditDialog(row) {
  isEdit.value = true
  editId.value = row.id
  form.batch_no = row.batch_no
  form.material = row.material
  form.production_date = row.production_date
  form.quantity = row.quantity
  form.status = row.status
  dialogVisible.value = true
}

async function submit() {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (valid) {
      if (isEdit.value) {
        await clayBatches.update(editId.value, form)
        ElMessage.success('更新成功')
      } else {
        await clayBatches.create(form)
        ElMessage.success('创建成功')
      }
      dialogVisible.value = false
      fetchData()
    }
  })
}

async function deleteItem(row) {
  await ElMessageBox.confirm('确定要删除这个泥料批次吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
  
  await clayBatches.delete(row.id)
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
</style>
