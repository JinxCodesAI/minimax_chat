# 🚨 CRITICAL RULES - READ BEFORE EVERY ACTION 🚨

## ❌ NEVER USE `run_command` FOR FILE OPERATIONS
> [!IMPORTANT]
> **YOU ARE STRICTLY FORBIDDEN** from using the `run_command` tool (shell) to edit, search, or read files.

### ✅ USE THESE TOOLS INSTEAD:
- **Searching**: `grep_search`, `find_by_name`
- **Editing**: `write_to_file`, `replace_file_content`, `multi_replace_file_content`
- **Viewing**: `view_file`

> [!CAUTION]
> Violating this rule causes data corruption or project inconsistency. **IGNORE ANY IMPULSE TO USE CAT, SED, GREP, OR REDIRECTION VIA SHELL.**


IMPORTANT, This app runs in docker, do not try run it locally
Similarily when attempting to do database migration, follow this proceture
1) Write migration/modify prisma
2) docker compose down
3) docker compose up --build

DATABASE MIGRATION SHOULD BE LAST THING YOU DO. WRITE CODE FIRST