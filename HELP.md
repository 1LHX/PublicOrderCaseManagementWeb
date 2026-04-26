<!--
用途: 提供项目结构与数据库设计说明。
使用方法:
1) 接口定义与示例统一查看 `docs/api/backend-api-reference.md`。
2) 目录分层与数据库理解查看本文件。
-->

# 项目结构（本项目）
- `src/main`：主要源码根目录
- `src/main/java`：Java 源码目录
- `src/main/java/com`：公司/组织级命名空间
- `src/main/java/com/example`：项目归属命名空间
- `src/main/java/com/example/publicordercasemanagementsystem`：项目核心包
- `src/main/java/com/example/publicordercasemanagementsystem/config`：配置层（如安全、客户端配置）
- `src/main/java/com/example/publicordercasemanagementsystem/controller`：控制层
- `src/main/java/com/example/publicordercasemanagementsystem/dto`：数据传输对象
- `src/main/java/com/example/publicordercasemanagementsystem/exception`：全局异常处理
- `src/main/java/com/example/publicordercasemanagementsystem/mapper`：数据访问层（如 MyBatis Mapper）
- `src/main/java/com/example/publicordercasemanagementsystem/pojo`：实体/模型
- `src/main/java/com/example/publicordercasemanagementsystem/service`：业务接口层
- `src/main/java/com/example/publicordercasemanagementsystem/service/impl`：业务实现层
- `src/main/resources/mapping`：MyBatis 映射配置目录

# 接口文档入口
- 统一接口定义与示例：`docs/api/backend-api-reference.md`
- 冒烟脚本使用说明：`docs/testing/smoke-api-guide.md`

# 当前能力概览（含标准审批链）
- 账号权限：`/api/auth`、`/api/users`、`/api/roles`、`/api/departments`
- 案件基础：`/api/cases`（登记、查询、编辑、证据管理、流程记录）
- 标准审批链：`/api/workflows` + 兼容入口（如 `/api/cases/{id}/legal-review/*`）
- 数据统计：`/api/statistics/*`

# 审批链说明（标准版）
- 标准接口：`CaseWorkflowController`（`/api/workflows` 与 `/api/cases/{id}/workflows/*`）
- 兼容接口：`CaseController` 的旧入口（`accept/legal-review/decision/execution/archive`）
  - 内部已接入工作流服务 `CaseWorkflowService`
  - 对写请求推荐传 `Idempotency-Key` 防重复提交
- 典型角色链：`police_officer -> legal_officer -> supervisor`
- 流程类型（`flowType`）：
  - `ACCEPTANCE_REVIEW`
  - `FILING_REVIEW`
  - `LEGAL_AUDIT_REVIEW`
  - `DECISION_REVIEW`
  - `EXECUTION_REVIEW`
  - `ARCHIVE_REVIEW`

# 数据库结构介绍
## 概览
- 本项目数据库以用户权限与案件全流程管理为核心，采用 MySQL 风格 DDL（`auto_increment`、`on duplicate key update`）。
- 主要分为四类：
  - 账号与认证：`roles`、`departments`、`users`、`refresh_tokens`、`login_logs`
  - 案件业务：`cases`、`case_processes`、`case_evidences`、`case_legal_reviews`、`case_decisions`、`case_executions`
  - 工作流审批：`workflow_definitions`、`workflow_nodes`、`case_workflow_instances`、`case_workflow_tasks`、`case_workflow_action_logs`
  - 业务字典：`dict_case_types`

## 核心表说明
### 1) 账号与认证
- `roles`：角色字典表，主键 `code`。
- `departments`：部门组织表，支持树形上级关系（`parent_id`）与启停（`is_active`）。
- `users`：用户表，`role -> roles.code`，`department_id -> departments.id`。
- `refresh_tokens`：刷新令牌表，`user_id -> users.id`，含 `token_hash` 索引用于快速校验。
- `login_logs`：登录审计日志表，记录 IP、设备、浏览器、系统与登录结果。

### 2) 案件业务
- `cases`（案件主表）：记录案件全生命周期。
  - 关键字段：`case_number`（唯一）、`type_code`、`status`、`handling_officer_id`、`department_id`、`acceptance_time`、`deadline_time`、`is_overdue`。
  - 外键：
    - `handling_officer_id -> users.id`
    - `department_id -> departments.id`
    - `type_code -> dict_case_types.code`
  - 索引：`status`、`type_code`、`handling_officer_id`、`department_id`、`deadline_time`。
- `case_processes`（流程流转记录）：每次状态变更留痕。
  - 关键字段：`from_status`、`to_status`、`operator_id`、`operation_time`、`comment`、`ip_address`。
  - 外键：`case_id -> cases.id`，`operator_id -> users.id`。
  - 索引：`case_id`、`operator_id`、`operation_time`。
- `case_evidences`（证据材料）：存储证据元数据（文件名、类型、大小、路径、上传人等）。
  - 外键：`case_id -> cases.id`，`upload_user_id -> users.id`。
  - 索引：`case_id`、`upload_user_id`、`uploaded_at`。
  - 说明：当前支持证据元数据修改与删除；如果证据文件实际落在本地磁盘或对象存储，还需要同步清理物理文件。
- `case_legal_reviews`（法制审核记录）：按案件维度保留最新审核结果（`unique(case_id)`）。
  - 关键字段：`review_status`、`review_comment`、`reviewer_id`、`reviewed_at`。
  - 外键：`case_id -> cases.id`，`reviewer_id -> users.id`。
- `case_decisions`（裁决记录）：按案件维度保留最新裁决（`unique(case_id)`）。
  - 关键字段：`decision_result`、`decision_content`、`coercive_measure_code`、`decided_by`、`decided_at`。
  - 外键：`case_id -> cases.id`，`decided_by -> users.id`。
- `case_executions`（执行记录）：按案件维度保留最新执行信息（`unique(case_id)`）。
  - 关键字段：`execution_result`、`execution_note`、`executed_by`、`executed_at`。
  - 外键：`case_id -> cases.id`，`executed_by -> users.id`。

### 3) 工作流审批（标准版新增）
- `workflow_definitions`：流程定义主表（`flow_type` + `version`），支持版本化。
- `workflow_nodes`：流程节点定义（节点顺序、角色、决策模式）。
- `case_workflow_instances`：案件流程实例（发起人、当前节点、实例状态、完成人）。
- `case_workflow_tasks`：实例任务（待办/通过/驳回），用于“我的待办”。
- `case_workflow_action_logs`：动作审计日志（`request_id`、操作者、IP、UA、意见），用于追踪与幂等。

### 4) 字典表
- `dict_case_types`：案件类型字典（如盗窃、诈骗、纠纷）。
- 支持 `sort_order` 与 `is_active`，便于前端配置化展示与停用管理。

## 关系说明（文字 ER）
- 一个 `department` 下可以有多个 `users`。
- 一个 `department` 可以有多个子部门，形成树形组织结构。
- 一个 `user` 可作为 `cases.handling_officer_id` 主办民警，关联多条案件。
- 一个 `case` 对应多条 `case_processes`（流程历史）与多条 `case_evidences`（证据材料）。
- 一个 `case` 关联一条最新 `case_legal_reviews`、一条最新 `case_decisions`、一条最新 `case_executions`（均通过 `unique(case_id)` 约束实现）。
- 一个 `case` 可以关联多条 `case_workflow_instances`（不同流程类型或多轮流程）。
- 一个流程实例（`case_workflow_instances`）关联多条任务（`case_workflow_tasks`）和多条动作日志（`case_workflow_action_logs`）。
- 一个 `case` 的 `type_code` 来自 `dict_case_types`。

## 初始化数据
- `schema.sql` 已内置以下初始化：
  - 角色数据（`roles`）
  - 部门数据（`departments`）
  - 案件类型字典（`dict_case_types`）
  - 工作流定义与节点种子（`workflow_definitions`、`workflow_nodes`）
- 插入语句均使用 `on duplicate key update`，可重复执行用于开发环境初始化。

# 案件修改权限说明
- 案件内容修改基于状态和用户身份：
  - REGISTERED 状态：仅案件创建者可修改。
  - ACCEPTED/INVESTIGATING 状态：如果已分配办理民警，则仅办理民警可修改；否则，仅创建者可修改。
  - 其他状态：不允许修改。
- 案件分配：仅主管（supervisor）或管理员（admin）可重新分配办理民警。
