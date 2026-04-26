<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  getCreatedCasesTrendApi,
  getClosedCasesApi,
  getNearDeadlineCasesApi,
  getOpenCasesApi,
  getOverdueCasesApi,
  getPoliceOfficersApi,
  getTotalCasesApi,
  getTotalUsersApi,
} from '@/api/statistics'
import { useAuthStore } from '@/store/auth'
import { hasPermission } from '@/utils/permissions'
const authStore = useAuthStore()
const canViewDashboardStats = computed(() => hasPermission(authStore.user, 'menuDashboard'))
const summaryLoading = ref(false)
const trendLoading = ref(false)
const summaryErrorMessage = ref('')
const trendErrorMessage = ref('')
const createdCasesTrend = ref([])
const selectedTrendGranularity = ref('DAY')
const trendStartTime = ref('')
const trendEndTime = ref('')
const summary = reactive({
  totalUsers: null,
  policeOfficers: null,
  totalCases: null,
  openCases: null,
  closedCases: null,
  overdueCases: null,
  nearDeadlineCases: null,
})
const errorMessage = computed(() => summaryErrorMessage.value || trendErrorMessage.value)
const createdCasesTrendSubtitle = computed(() => {
  const base = selectedTrendGranularity.value === 'DAY' ? '按日统计' : '按月统计'
  const filters = []
  if (trendStartTime.value) {
    filters.push(`开始：${formatDateTimeLocalDisplay(trendStartTime.value)}`)
  }
  if (trendEndTime.value) {
    filters.push(`结束：${formatDateTimeLocalDisplay(trendEndTime.value)}`)
  }
  return filters.length > 0 ? `${base}；${filters.join('，')}` : base
})
const createdCasesTrendXAxisData = computed(() => createdCasesTrend.value.map((item) => item.period))
const createdCasesTrendSeriesData = computed(() => createdCasesTrend.value.map((item) => item.count))
const createdCasesTrendChartData = computed(() =>
  createdCasesTrendXAxisData.value.map((period, index) => ({
    period,
    count: createdCasesTrendSeriesData.value[index] ?? 0,
  }))
)
const maxCreatedCasesTrendValue = computed(() => Math.max(...createdCasesTrendSeriesData.value, 1))
function normalizeCount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  const normalized = Number(value)
  return Number.isFinite(normalized) ? normalized : null
}
function normalizeCreatedCasesTrend(source) {
  let trendSource = source
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    trendSource =
      source.data ||
      source.series ||
      source.trend ||
      source.items ||
      source.points ||
      source.createdCasesTrend ||
      source.createdCasesTrendData ||
      source
  }
  const rows = Array.isArray(trendSource)
    ? trendSource
    : trendSource && typeof trendSource === 'object'
      ? Object.entries(trendSource).map(([period, count]) => ({ period, count }))
      : []
  return rows
    .map((item, index) => {
      const count = Number(item?.count ?? item?.value ?? item?.caseCount ?? item?.total ?? item?.y)
      const period =
        item?.period || item?.label || item?.date || item?.day || item?.time || item?.name || item?.x || `项${index + 1}`
      if (!Number.isFinite(count)) {
        return null
      }
      return {
        period: String(period),
        count,
      }
    })
    .filter(Boolean)
}
function formatDateTimeLocalDisplay(value) {
  if (!value) {
    return ''
  }
  return String(value).replace('T', ' ')
}
function dateTimeLocalToIso(value) {
  if (!value) {
    return ''
  }
  return value.length === 16 ? `${value}:00` : value
}
function buildTrendRequestParams() {
  const params = {
    granularity: selectedTrendGranularity.value,
  }
  if (trendStartTime.value) {
    params.startTime = dateTimeLocalToIso(trendStartTime.value)
  }
  if (trendEndTime.value) {
    params.endTime = dateTimeLocalToIso(trendEndTime.value)
  }
  return params
}
function validateTrendTimeRange() {
  if (!trendStartTime.value || !trendEndTime.value) {
    return true
  }
  return new Date(trendStartTime.value).getTime() <= new Date(trendEndTime.value).getTime()
}
async function fetchSummaryStats() {
  if (!canViewDashboardStats.value) {
    return
  }
  summaryLoading.value = true
  summaryErrorMessage.value = ''
  try {
    const requests = [
      ['totalUsers', getTotalUsersApi()],
      ['policeOfficers', getPoliceOfficersApi()],
      ['totalCases', getTotalCasesApi()],
      ['openCases', getOpenCasesApi()],
      ['closedCases', getClosedCasesApi()],
      ['overdueCases', getOverdueCasesApi()],
      ['nearDeadlineCases', getNearDeadlineCasesApi({ withinDays: 3 })],
    ]
    const results = await Promise.allSettled(requests.map(([, promise]) => promise))
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        summary[requests[index][0]] = normalizeCount(result.value)
      }
    })
    if (results.some((item) => item.status === 'rejected')) {
      summaryErrorMessage.value = '部分统计数据加载失败。'
    }
  } catch (error) {
    summaryErrorMessage.value = error.message || '工作台数据加载失败。'
  } finally {
    summaryLoading.value = false
  }
}
async function fetchCreatedCasesTrend() {
  if (!canViewDashboardStats.value) {
    return
  }
  if (!validateTrendTimeRange()) {
    trendErrorMessage.value = '开始时间不能晚于结束时间。'
    return
  }
  trendLoading.value = true
  trendErrorMessage.value = ''
  try {
    const response = await getCreatedCasesTrendApi(buildTrendRequestParams())
    createdCasesTrend.value = normalizeCreatedCasesTrend(response)
  } catch (error) {
    trendErrorMessage.value = error.message || '案件创建趋势加载失败。'
  } finally {
    trendLoading.value = false
  }
}
async function handleTrendGranularityChange(granularity) {
  if (selectedTrendGranularity.value === granularity || trendLoading.value) {
    return
  }
  selectedTrendGranularity.value = granularity
  await fetchCreatedCasesTrend()
}
async function handleTrendQuery() {
  await fetchCreatedCasesTrend()
}
async function resetTrendFilters() {
  trendStartTime.value = ''
  trendEndTime.value = ''
  await fetchCreatedCasesTrend()
}
async function fetchDashboard() {
  if (!canViewDashboardStats.value) {
    return
  }
  await Promise.all([fetchSummaryStats(), fetchCreatedCasesTrend()])
}
onMounted(fetchDashboard)
</script>
<template>
  <section>
    <h2>工作台</h2>
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px;">
      <div class="card">
        <h3>系统总人数</h3>
        <p style="font-size: 26px; color: var(--text-main);">{{ summaryLoading ? '--' : (summary.totalUsers ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>民警数</h3>
        <p style="font-size: 26px; color: var(--text-main);">{{ summaryLoading ? '--' : (summary.policeOfficers ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>总案件数</h3>
        <p style="font-size: 26px; color: var(--text-main);">{{ summaryLoading ? '--' : (summary.totalCases ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>未结案数</h3>
        <p style="font-size: 26px; color: var(--text-main);">{{ summaryLoading ? '--' : (summary.openCases ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>已结案数</h3>
        <p style="font-size: 26px; color: var(--text-main);">{{ summaryLoading ? '--' : (summary.closedCases ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>超期案件数</h3>
        <p style="font-size: 26px; color: var(--danger);">{{ summaryLoading ? '--' : (summary.overdueCases ?? '--') }}</p>
      </div>
      <div class="card">
        <h3>临期案件数</h3>
        <p style="font-size: 26px; color: var(--warning);">{{ summaryLoading ? '--' : (summary.nearDeadlineCases ?? '--') }}</p>
      </div>
    </div>
    <div class="card" style="margin-top: 14px;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
        <h3 style="margin: 0;">已创建案件趋势</h3>
        <div style="display: inline-flex; gap: 8px;">
          <button
            class="btn"
            type="button"
            :style="{
              padding: '6px 12px',
              background: selectedTrendGranularity === 'DAY' ? 'var(--primary)' : '#fff',
              color: selectedTrendGranularity === 'DAY' ? '#fff' : 'var(--text-main)',
              borderColor: selectedTrendGranularity === 'DAY' ? 'var(--primary)' : '#dbe3ef',
            }"
            @click="handleTrendGranularityChange('DAY')"
          >
            日
          </button>
          <button
            class="btn"
            type="button"
            :style="{
              padding: '6px 12px',
              background: selectedTrendGranularity === 'MONTH' ? 'var(--primary)' : '#fff',
              color: selectedTrendGranularity === 'MONTH' ? '#fff' : 'var(--text-main)',
              borderColor: selectedTrendGranularity === 'MONTH' ? 'var(--primary)' : '#dbe3ef',
            }"
            @click="handleTrendGranularityChange('MONTH')"
          >
            月
          </button>
        </div>
      </div>
      <p class="helper-text">{{ createdCasesTrendSubtitle }}</p>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-top: 12px;">
        <div>
          <label>开始时间</label>
          <input v-model="trendStartTime" class="input" type="datetime-local" />
        </div>
        <div>
          <label>结束时间</label>
          <input v-model="trendEndTime" class="input" type="datetime-local" />
        </div>
        <div style="display: flex; align-items: end; gap: 8px;">
          <button class="btn btn-primary" type="button" :disabled="trendLoading" @click="handleTrendQuery">查询</button>
          <button class="btn btn-secondary" type="button" :disabled="trendLoading" @click="resetTrendFilters">重置</button>
        </div>
      </div>
      <div v-if="trendLoading" class="helper-text" style="margin-top: 8px;">加载中...</div>
      <div v-else-if="createdCasesTrendChartData.length === 0" class="helper-text" style="margin-top: 8px;">暂无数据。</div>
      <div
        v-else
        style="
          margin-top: 12px;
          min-height: 200px;
          display: grid;
          grid-auto-flow: column;
          grid-auto-columns: minmax(72px, 88px);
          gap: 8px;
          align-items: end;
          overflow-x: auto;
          padding-bottom: 4px;
        "
      >
        <div
          v-for="(item, index) in createdCasesTrendChartData"
          :key="`${item.period}-${index}`"
          style="display: grid; gap: 6px; justify-items: center;"
        >
          <div style="font-size: 12px; color: var(--text-sub);">{{ item.count }}</div>
          <div
            :style="{
              width: '100%',
              maxWidth: '26px',
              height: `${Math.max((item.count / maxCreatedCasesTrendValue) * 140, 6)}px`,
              background: 'linear-gradient(180deg, #60a5fa, #2563eb)',
              borderRadius: '8px 8px 4px 4px',
            }"
          />
          <div
            :title="item.period"
            style="font-size: 11px; color: var(--text-sub); max-width: 100%; text-align: center; line-height: 1.2; min-height: 2.4em; white-space: normal; word-break: break-word; overflow-wrap: anywhere;"
          >
            {{ item.period }}
          </div>
        </div>
      </div>
    </div>
    <div v-if="errorMessage" class="card" style="margin-top: 14px;">
      <p class="error-text">{{ errorMessage }}</p>
    </div>
  </section>
</template>
