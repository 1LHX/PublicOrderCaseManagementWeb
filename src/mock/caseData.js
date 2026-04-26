export const caseRecords = [
  {
    id: 1,
    caseNumber: 'GA-2026-0001',
    title: '街面盗窃',
    typeName: '盗窃',
    status: '调查中',
    location: '西市街道',
    officer: '张三',
    acceptanceTime: '2026-03-10T09:20:00',
    deadlineTime: '2026-03-20T23:59:00',
    overdue: false,
  },
  {
    id: 2,
    caseNumber: 'GA-2026-0002',
    title: '公共场所纠纷',
    typeName: '纠纷',
    status: '法制审核',
    location: '北环路',
    officer: '李四',
    acceptanceTime: '2026-03-03T15:40:00',
    deadlineTime: '2026-03-16T23:59:00',
    overdue: false,
  },
  {
    id: 3,
    caseNumber: 'GA-2026-0003',
    title: '斗殴警情',
    typeName: '殴斗',
    status: '已归档',
    location: '河滨公园',
    officer: '王五',
    acceptanceTime: '2026-02-18T10:05:00',
    deadlineTime: '2026-03-02T23:59:00',
    overdue: false,
  },
]

export const caseTimeline = {
  'GA-2026-0001': [
    { node: '警情登记', time: '2026-03-10T09:20:00', operator: '张三' },
    { node: '案件受理', time: '2026-03-10T12:10:00', operator: '张三' },
    { node: '调查启动', time: '2026-03-11T08:30:00', operator: '张三' },
  ],
  'GA-2026-0002': [
    { node: '警情登记', time: '2026-03-03T15:40:00', operator: '李四' },
    { node: '案件受理', time: '2026-03-04T09:00:00', operator: '李四' },
    { node: '法制审核', time: '2026-03-12T14:00:00', operator: '法制员' },
  ],
  'GA-2026-0003': [
    { node: '警情登记', time: '2026-02-18T10:05:00', operator: '王五' },
    { node: '处罚决定', time: '2026-02-25T16:20:00', operator: '值班长' },
    { node: '归档完成', time: '2026-03-01T11:45:00', operator: '管理员' },
  ],
}

export const evidenceSeed = [
  {
    id: 1,
    caseNumber: 'GA-2026-0001',
    fileName: 'camera-clip-001.mp4',
    fileType: 'video/mp4',
    fileSize: 7340032,
    uploader: '张三',
    uploadedAt: '2026-03-11T10:20:00',
    note: '街面监控视频片段',
  },
  {
    id: 2,
    caseNumber: 'GA-2026-0002',
    fileName: 'statement.pdf',
    fileType: 'application/pdf',
    fileSize: 154009,
    uploader: '李四',
    uploadedAt: '2026-03-12T11:45:00',
    note: '证人询问笔录',
  },
]
