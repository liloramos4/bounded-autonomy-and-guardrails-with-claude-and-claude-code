# 🔍 Code Review Report

**Repository:** udacity/cd14715-simple-todo-app  
**Pull Request:** #2

## Summary

| Metric | Value |
|--------|-------|
| **Overall Score** | 15/100 |
| **Files Reviewed** | 1 |
| **Critical Issues** | 3 |
| **High Priority Tests** | 15 |
| **Refactoring Opportunities** | 5 |

## 🎯 Top Recommendations

1. 🚨 **Security Vulnerabilities**: Three critical SQL injection vulnerabilities detected in searchTodos (line 119), searchTodosByStatus (line 127), and getTodosByUser (line 135). All functions use string interpolation/concatenation instead of parameterized queries. Attackers can inject arbitrary SQL to read, modify, or delete database records. This directly contradicts secure patterns already established in the codebase (createTodo, getTodoById use parameterized queries with $1, $2 syntax).
   - Files: src/todo.ts

2. 🚨 **Test Coverage**: Complete test coverage gap: 0% of new functions tested. 25+ critical test cases needed covering SQL injection vulnerabilities, input validation, edge cases, and data retrieval logic. No test files exist for the todo module. Security testing for injection attempts is essential before merge.
   - Files: src/todo.ts

3. ⚠️ **Input Validation & Type Safety**: Missing input validation and type safety issues: (1) searchTodos accepts any string length without validation, (2) searchTodosByStatus accepts string instead of boolean, creating ambiguity, (3) getTodosByUser accepts any string without validation. No bounds checking or error handling on any function. Should validate inputs and add type safety.
   - Files: src/todo.ts

4. ⚠️ **Performance Issues**: Missing LIMIT clauses in all three functions (lines 119, 127, 135) could return unbounded result sets. LIKE queries with leading wildcards can cause full table scans. No pagination or result constraints implemented. For large tables, this causes excessive memory usage and bandwidth.
   - Files: src/todo.ts

5. ⚠️ **Error Handling**: No error handling in any of the three new functions. Database errors (connection failures, timeouts, constraint violations) will propagate uncaught with no context. Should add try-catch blocks with descriptive error messages.
   - Files: src/todo.ts

## 📁 File Details

### 📄 `src/todo.ts`

**Quality Score:** 15/100 | **Coverage:** ~0%

#### Issues (14)
  - Line 119: `critical` SQL Injection vulnerability via string interpolation. The searchTodos function uses template literal string interpolation to embed the keyword parameter directly into the SQL query without escaping or parameterization: `SELECT * FROM todos WHERE title LIKE '%${keyword}%' OR description LIKE '%${keyword}%'`. An attacker can inject arbitrary SQL by providing input like: keyword = "'; DROP TABLE todos; --". This completely bypasses database security.
  - Line 127: `critical` SQL Injection vulnerability via string concatenation. The searchTodosByStatus function uses string concatenation to embed the completed parameter directly: `const sql = "SELECT * FROM todos WHERE completed = " + completed;`. This is particularly dangerous because completed appears to be user-provided and could be crafted as: completed = "1; DELETE FROM todos; --" to execute destructive SQL commands.
  - Line 135: `critical` SQL Injection vulnerability via template literal with single quotes. The getTodosByUser function uses template literal interpolation with userId parameter: `SELECT t.* FROM todos t JOIN user_todos ut ON t.id = ut.todo_id WHERE ut.user_id = '${userId}'`. An attacker can inject SQL by providing userId = "' OR '1'='1", making the query return all todos regardless of user ownership, or use more destructive payloads.

  *...and 11 more*

#### Test Gaps (26)
  - `searchTodos (lines 119-124)` (critical priority)
  - `searchTodos SQL LIKE query (lines 120-121)` (critical priority)

  *...and 24 more*

#### Refactoring Opportunities (5)
  - **pattern-improvement**: SQL Injection Vulnerabilities - All three new functions violate the existing secure pattern established elsewhere in the codebase by using string concatenation/interpolation instead of parameterized queries. The file already demonstrates proper parameterized query usage in createTodo(), getTodoById(), and updateTodoStatus().
  - **rename**: Parameter Type Issue - The parameter 'completed' is typed as string but logically represents a boolean completion status. This creates type confusion and requires implicit conversion in the query.

  *...and 3 more*

---

*Generated at 2026-12-03T00:00:00Z • Duration: 15000ms*
