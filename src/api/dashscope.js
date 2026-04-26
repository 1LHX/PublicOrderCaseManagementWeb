import http from './http'

export const promptChatApi = (prompt, model = 'qwen-plus') =>
  http.post('/dashscope/prompt', { prompt, model })

export const chatApi = (messages, model = 'qwen-plus', temperature = 0.4, maxTokens = 1024) =>
  http.post('/dashscope/chat', {
    model,
    messages,
    temperature,
    maxTokens,
  })

export const generateCaseDocumentApi = (caseId, model = 'qwen-plus', documentType = '处理') =>
  http.post('/dashscope/generate-case-document', { caseId, model, documentType })

export const generateCaseDocumentPlainApi = (caseId) =>
  http.post('/dashscope/generate-case-document-plain', { caseId })
