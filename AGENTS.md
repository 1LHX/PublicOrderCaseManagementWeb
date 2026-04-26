# AGENTS.md

## Scope
- Primary application module is `PublicOrderCaseManagementSystem/` (Spring Boot 3.2, Java 17 source level, MyBatis + MySQL).
- Existing AI guidance source discovered: `PublicOrderCaseManagementSystem/README.md`.

## System Map (read this first)
- Entry point: `src/main/java/com/example/publicordercasemanagementsystem/PublicOrderCaseManagementSystemApplication.java` (`@MapperScan` on `mapper` package).
- Layering pattern is strict: `controller` -> `service` -> `mapper` XML SQL -> MySQL.
- Cross-cutting auth lives in `config/JwtAuthenticationFilter.java` + `config/SecurityConfig.java`.
- Global API error envelope is centralized in `exception/ApiExceptionHandler.java`.
- External AI integration is isolated in `service/DashScopeService.java` using a dedicated `WebClient` bean from `config/DashScopeClientConfig.java`.

## Request/Response Conventions (project-specific)
- Controllers return `ResponseEntity<ApiResponse<T>>`; keep this envelope (`dto/ApiResponse.java`) for all new endpoints.
- Validation relies on `@Valid` at controller boundary and field-level constraints in DTOs (e.g., `dto/LoginRequest.java`, `dto/RefreshRequest.java`).
- Validation errors are intentionally flattened to `code=400, message="Validation failed"` (see `ApiExceptionHandler#handleValidation`).
- Auth/business errors throw `AuthException(status, message, data)` and are serialized by `ApiExceptionHandler#handleAuth`.
- `UserController#/api/users/me` reads principal name from `SecurityContextHolder`; JWT filter sets principal to claim `name` (not user id).

## Auth and Token Flow
- Login path: `AuthController#login` -> `AuthServiceImpl#login`.
- Passwords are BCrypt (`PasswordEncoder` bean in `DashScopeClientConfig`).
- Access + refresh JWTs are both signed by `JwtService`; refresh tokens are persisted as SHA-256 hashes (`CryptoUtil.sha256Hex`) in `refresh_tokens`.
- Refresh rotates token state: revoke old hash + update `last_used_at` + insert new hash (`AuthServiceImpl#refresh`).
- Login lockout is DB-driven: max 5 attempts, 30-minute lock (`AuthServiceImpl`, `UserMapper.xml` `lockUser`).

## Data Access Patterns
- Mapper interfaces are declaration-only; SQL lives in `src/main/resources/mapping/*.xml`.
- `UserMapper.xml` joins dictionary tables (`roles`, `departments`) so `User.roleName` and `User.department` are hydrated from joins.
- Pagination is manual offset/limit (`UserServiceImpl` computes offset; `UserMapper.findPage` consumes `offset,size`).
- Underscore-to-camel mapping is enabled globally (`application.properties`: `mybatis.configuration.map-underscore-to-camel-case=true`).

## Integrations and Config
- MySQL schema + seed data live in `src/main/resources/db/schema.sql` (includes auth tables plus case-management domain tables).
- DashScope config keys: `dashscope.base-url`, `dashscope.api-key`; startup fails if API key is missing (`DashScopeClientConfig`).
- Security currently permits `/api/auth/**` and `/api/dashscope/**`; everything else requires JWT (`SecurityConfig`).

## Developer Workflows (verified)
- Run tests from module dir: `PublicOrderCaseManagementSystem/` with `./mvnw.cmd -q test` (verified on Windows PowerShell).
- Start app locally: `./mvnw.cmd spring-boot:run`.
- Build artifact: `./mvnw.cmd clean package` -> `target/PublicOrderCaseManagementSystem-0.0.1-SNAPSHOT.jar`.

## Guardrails for AI edits
- Keep SQL changes synchronized across mapper interface, mapper XML, and related POJO/DTO fields.
- Preserve claim contract in JWT (`name`, `role`, `departmentId`, etc.) because filter and `/api/users/me` depend on it.
- Do not bypass `ApiResponse` envelope or introduce mixed error response shapes.
- Treat credentials in `src/main/resources/application.properties` as local/dev-only and prefer environment overrides when adding new secrets.
- 案件内容修改权限：REGISTERED状态仅creator可修改，ACCEPTED/INVESTIGATING状态如果已分配handling_officer则仅其可修改，否则仅creator可修改；assignCase仅supervisor/admin可调用。
