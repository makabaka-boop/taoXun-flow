<template>
  <div class="page">
    <el-card shadow="hover">
      <template #header>
        <div class="card-header">
          <span>试吹批次管理</span>
          <el-button type="primary" @click="showCreateDialog">
            <el-icon><Plus /></el-icon>
            新增批次
          </el-button>
        </div>
      </template>

      <el-table :data="list" style="width: 100%">
        <el-table-column prop="batch_no" label="批次编号" width="150" />
        <el-table-column prop="instrument_type_name" label="器型" width="120" />
        <el-table-column prop="clay_batch_no" label="泥料批次" width="120" />
        <el-table-column prop="test_date" label="试吹日期" width="120" />
        <el-table-column prop="tester_name" label="测试员" width="100" />
        <el-table-column prop="notes" label="备注" />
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
        <el-form-item label="器型" prop="instrument_type_id">
          <el-select v-model="form.instrument_type_id" style="width: 100%">
            <el-option v-for="item in instrumentTypes" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="泥料批次" prop="clay_batch_id">
          <el-select v-model="form.clay_batch_id" style="width: 100%">
            <el-option v-for="item in clayBatches" :key="item.id" :label="item.batch_no" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="试吹日期" prop="test_date">
          <el-date-picker v-model="form.test_date" type="date" style="width: 100%" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="测试员" prop="tester_id">
          <el-select v-model="form.tester_id" style="width: 100%" clearable>
            <el-option v-for="item in craftsmen" :key="item.id" :label="item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注" prop="notes">
          <el-input type="textarea" v-model="form.notes" :rows="3" />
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
import { testBatches as testBatchesApi, instrumentTypes as instrumentTypesApi, clayBatches as clayBatchesApi, users as usersApi } from '@/api'

const list = ref([])
const instrumentTypes = ref([])
const clayBatches = ref([])
const craftsmen = ref([])
const dialogVisible = ref(false)
const formRef = ref()
const isEdit = ref(false)
const editId = ref(null)

const form = reactive({
  batch_no: '',
  instrument_type_id: '',
  clay_batch_id: '',
  test_date: '',
  tester_id: '',
  notes: ''
})

const rules = {
  batch_no: [{ required: true, message: '请输入批次编号', trigger: 'blur' }],
  instrument_type_id: [{ required: true, message: '请选择器型', trigger: 'change' }],
  clay_batch_id: [{ required: true, message: '请选择泥料批次', trigger: 'change' }],
  test_date: [{ required: true, message: '请选择试吹日期', trigger: 'change' }]
}

async function fetchData() {
  const [tb, it, cb, craft] = await Promise.all([
    testBatchesApi.list(),
    instrumentTypesApi.list(),
    clayBatchesApi.list(),
    usersApi.craftsmen()
  ])
  list.value = tb
  instrumentTypes.value = it
  clayBatches.value = cb
  craftsmen.value = craft
}

function showCreateDialog() {
  isEdit.value = false
  editId.value = null
  form.batch_no = `TEST${Date.now()}`
  form.instrument_type_id = ''
  form.clay_batch_id = ''
  form.test_date = ''
  form.tester_id = ''
  form.notes = ''
  dialogVisible.value = true
}

function showEditDialog(row) {
  isEdit.value = true
  editId.value = row.id
  form.batch_no = row.batch_no
  form.instrument_type_id = row.instrument_type_id
  form.clay_batch_id = row.clay_batch_id
  form.test_date = row.test_date
  form.tester_id = row.tester_id
  form.notes = row.notes
  dialogVisible.value = true
}

async function submit() {
  if (!formRef.value) return
  
  await formRef.value.validate(async (valid) => {
    if (valid) {
      if (isEdit.value) {
        await testBatchesApi.update(editId.value, form)
        ElMessage.success('更新成功')
      } else {
        await testBatchesApi.create(form)
        ElMessage.success('创建成功')
      }
      dialogVisible.value = false
      fetchData()
    }
  })
}

async function deleteItem(row) {
  await ElMessageBox.confirm('确定要删除这个试吹批次吗？', '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  })
  
  await testBatchesApi.delete(row.id)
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
