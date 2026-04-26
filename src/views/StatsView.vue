<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import {
  getClosedCasesApi,
  getCurrentOnlineUsersApi,
  getNearDeadlineCasesApi,
  getOfficerEfficiencyApi,
  getOpenCasesApi,
  getOverdueCasesApi,
  getPoliceOfficersApi,
  getRegionHotspotsApi,
  getReviewPassRateApi,
  getTotalCasesApi,
  getTotalUsersApi,
} from '@/api/statistics'
import { useAuthStore } from '@/store/auth'
import { hasPermission } from '@/utils/permissions'

const authStore = useAuthStore()
const canViewOverviewStats = computed(() => hasPermission(authStore.user, 'menuStats') && hasPermission(authStore.user, 'processDecision'))
const canViewReviewPassRate = computed(() => hasPermission(authStore.user, 'menuStats') && (hasPermission(authStore.user, 'processApproveReview') || hasPermission(authStore.user, 'processRejectReview')))

const loading = ref(false)
const errorMessage = ref('')
const regionHotspots = ref([])
const officerEfficiency = ref([])
const reviewPassRates = ref([])
const overview = reactive({
  onlineUsers: null,
  totalUsers: null,
  policeOfficers: null,
  totalCases: null,
  openCases: null,
  closedCases: null,
  overdueCases: null,
  nearDeadlineCases: null,
})

function normalizeCount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  const normalized = Number(value)
  return Number.isFinite(normalized) ? normalized : null
}

function normalizeSeries(items, labelKeys, valueKeys) {
  if (!Array.isArray(items)) {
    return []
  }

  return items.map((item, index) => {
    const label = labelKeys.map((key) => item?.[key]).find((value) => value !== undefined && value !== null)
    const value = valueKeys.map((key) => Number(item?.[key])).find((num) => Number.isFinite(num))
    return {
      label: label || `项 ${index + 1}`,
      value: value || 0,
    }
  })
}

const maxRegionValue = computed(() => Math.max(...regionHotspots.value.map((item) => item.value), 1))
const maxOfficerValue = computed(() => Math.max(...officerEfficiency.value.map((item) => item.value), 1))
const maxPassRateValue = computed(() => Math.max(...reviewPassRates.value.map((item) => item.value), 1))

async function fetchStats() {
  loading.value = true
  errorMessage.value = ''
  try {
    const countRequests = [
      ['onlineUsers', canViewOverviewStats.value ? getCurrentOnlineUsersApi() : null],
      ['totalUsers', canViewOverviewStats.value ? getTotalUsersApi() : null],
      ['policeOfficers', canViewOverviewStats.value ? getPoliceOfficersApi() : null],
      ['totalCases', canViewOverviewStats.value ? getTotalCasesApi() : null],
      ['openCases', canViewOverviewStats.value ? getOpenCasesApi() : null],
      ['closedCases', canViewOverviewStats.value ? getClosedCasesApi() : null],
      ['overdueCases', canViewOverviewStats.value ? getOverdueCasesApi() : null],
      ['nearDeadlineCases', canViewOverviewStats.value ? getNearDeadlineCasesApi({ withinDays: 3 }) : null],
    ]
    const [countResults, regions, officers, passRates] = await Promise.all([
      Promise.allSettled(countRequests.map(([, promise]) => promise ?? Promise.resolve(null))),
      canViewOverviewStats.value ? getRegionHotspotsApi({ topN: 8 }) : [],
      canViewOverviewStats.value ? getOfficerEfficiencyApi({ topN: 8 }) : [],
      canViewReviewPassRate.value ? getReviewPassRateApi() : [],
    ])

    countResults.forEach((result, index) => {
      if (result.status === 'fulfilled' && countRequests[index][1]) {
        overview[countRequests[index][0]] = normalizeCount(result.value)
      }
    })

    regionHotspots.value = normalizeSeries(regions, ['regionName', 'name'], ['caseCount', 'count', 'value'])
    officerEfficiency.value = normalizeSeries(officers, ['officerName', 'name'], ['handledCount', 'count', 'value'])
    reviewPassRates.value = normalizeSeries(passRates, ['period', 'name'], ['passRate', 'rate', 'value'])

    if (countResults.some((item) => item.status === 'rejected')) {
      errorMessage.value = '部分统计数据加载失败。'
    }
  } catch (error) {
    errorMessage.value = error.message || '统计数据加载失败。'
  } finally {
    loading.value = false
  }
}

onMounted(fetchStats)
</script>

<template>
  <section>
    <h2>统计分析</h2>

    <div v-if="canViewOverviewStats" class="card" style="margin-bottom: 14px;">
      <div class="form-row" style="align-items: end;">
        <div style="grid-column: 1 / -1; text-align: right;">
          <button class="btn btn-primary" type="button" :disabled="loading" @click="fetchStats">
            {{ loading ? '加载中...' : '刷新统计' }}
          </button>
        </div>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-top: 10px;">
        <div>当前在线人数：<strong>{{ loading ? '--' : (overview.onlineUsers ?? '--') }}</strong></div>
        <div>系统总人数：<strong>{{ loading ? '--' : (overview.totalUsers ?? '--') }}</strong></div>
        <div>民警数：<strong>{{ loading ? '--' : (overview.policeOfficers ?? '--') }}</strong></div>
        <div>总案件数：<strong>{{ loading ? '--' : (overview.totalCases ?? '--') }}</strong></div>
        <div>未结案数：<strong>{{ loading ? '--' : (overview.openCases ?? '--') }}</strong></div>
        <div>已结案数：<strong>{{ loading ? '--' : (overview.closedCases ?? '--') }}</strong></div>
        <div>超期案件数：<strong>{{ loading ? '--' : (overview.overdueCases ?? '--') }}</strong></div>
        <div>临期案件数：<strong>{{ loading ? '--' : (overview.nearDeadlineCases ?? '--') }}</strong></div>
      </div>
    </div>

    <div v-if="errorMessage" class="card" style="margin-bottom: 14px;">
      <p class="error-text">{{ errorMessage }}</p>
    </div>

    <div v-if="canViewOverviewStats" class="grid-2">
      <div class="card">
        <h3>高发区域（Top N）</h3>
        <div v-if="loading">加载中...</div>
        <div v-for="item in regionHotspots" :key="item.label" style="margin-top: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </div>
          <div style="height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden;">
            <div
              :style="{
                width: `${(item.value / maxRegionValue) * 100}%`,
                height: '100%',
                background: 'var(--primary)',
              }"
            />
          </div>
        </div>
      </div>

      <div class="card">
        <h3>民警办案效率（Top N）</h3>
        <div v-if="loading">加载中...</div>
        <div v-for="item in officerEfficiency" :key="item.label" style="margin-top: 10px;">
          <div style="display: flex; justify-content: space-between;">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </div>
          <div style="height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden;">
            <div
              :style="{
                width: `${(item.value / maxOfficerValue) * 100}%`,
                height: '100%',
                background: '#16a34a',
              }"
            />
          </div>
        </div>
      </div>
    </div>

    <div v-if="canViewReviewPassRate" class="card" style="margin-top: 14px;">
      <h3>法制审核通过率</h3>
      <div v-if="loading">加载中...</div>
      <div v-else-if="reviewPassRates.length === 0" class="helper-text">暂无通过率数据。</div>
      <div v-for="item in reviewPassRates" :key="item.label" style="margin-top: 10px;">
        <div style="display: flex; justify-content: space-between;">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
        </div>
        <div style="height: 10px; border-radius: 999px; background: #e2e8f0; overflow: hidden;">
          <div
            :style="{
              width: `${(item.value / maxPassRateValue) * 100}%`,
              height: '100%',
              background: '#f59e0b',
            }"
          />
        </div>
      </div>
    </div>

    <div v-if="!canViewOverviewStats && !canViewReviewPassRate" class="card" style="margin-top: 14px;">
      <p class="helper-text">当前角色暂无统计分析权限。</p>
    </div>
  </section>
</template>

