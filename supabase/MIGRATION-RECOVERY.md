# QuotaMob — recuperação do histórico de migrações

**Projecto de referência:** `vwcuzpvwzzgnyendjboq`  
**Data da verificação:** 2026-12-22  
**Estado:** inventário reconciliado; não aplicar automaticamente.

## Resultado da comparação

A tabela `supabase_migrations.schema_migrations` da produção contém **26 migrações aplicadas**. O repositório `main` continha apenas quatro ficheiros SQL em `supabase/migrations/`.

Os quatro ficheiros existentes têm nomes de migração correspondentes, mas os prefixos temporais dos nomes dos ficheiros não coincidem com as versões registadas na produção:

| Ficheiro no repositório | Versão registada na produção |
| --- | --- |
| `20261115210000_quotamob_security_hardening_and_performance.sql` | `20261115212554` |
| `20261115220000_quotamob_allow_cancelled_quotas.sql` | `20261115212949` |
| `20261115230000_quotamob_push_notifications.sql` | `20261115222027` |
| `20261115231000_quotamob_push_events_explicit_deny.sql` | `20261115222057` |

As outras 22 versões aplicadas não têm ficheiros SQL correspondentes no histórico Git actualmente disponível:

| Versão | Nome registado |
| --- | --- |
| `20261101131602` | `quotamob_initial_schema` |
| `20261101131615` | `quotamob_security_and_views` |
| `20261101131640` | `quotamob_private_security_helpers` |
| `20261101162026` | `auto_create_motorista_profile_on_signup` |
| `20261112201440` | `revoke_legacy_public_password_recovery` |
| `20261112224028` | `enforce_optional_totp_mfa` |
| `20261112224417` | `restrict_admin_rpc_and_password_length` |
| `20261112225612` | `secure_current_user_mfa_factor_rpc` |
| `20261112230115` | `reconcile_orphan_motoristas_and_block_public_delete` |
| `20261112230319` | `validate_motorista_profile_on_auth_signup` |
| `20261112230949` | `fix_mfa_rls_without_auth_schema_grants` |
| `20261112232753` | `force_password_change_after_admin_reset` |
| `20261112232843` | `fix_admin_password_reset_uuid_selection` |
| `20261112232921` | `secure_temporary_password_change_validation` |
| `20261112232924` | `remove_unverified_password_completion_rpc` |
| `20261116225559` | `remove_duplicate_quotamob_push_webhook` |
| `20261116233413` | `secure_motorista_account_deletion_archive` |
| `20261116233919` | `preserve_motorista_history_on_account_removal` |
| `20261116235640` | `quotamob_anular_quota_paga` |
| `20261117000712` | `allow_anulado_payment_audit_action` |
| `20261117002428` | `quotamob_limpar_registos_teste` |
| `20261117003335` | `fix_quotamob_limpeza_delete_where` |

## Regra de segurança

**Não executar `supabase db push` nem reaplicar/renomear migrações em produção enquanto esta divergência não estiver resolvida.** A CLI identifica migrações pela versão temporal; alterar apenas os nomes dos quatro ficheiros pode fazê-las parecer pendentes e provocar reaplicação.

Também não se devem inventar os 22 ficheiros históricos com base apenas nos nomes. A reconstrução deve partir de uma exportação completa e verificável do estado actual da base de dados, incluindo tabelas, constraints, índices, funções, triggers, políticas RLS, grants, views e configuração dos buckets.

## Plano seguro de recuperação

1. Preservar esta lista como inventário da produção.
2. Gerar um snapshot SQL do estado actual através de uma exportação suportada pelo Supabase/CLI, sem alterar a base de dados.
3. Recuperar os ficheiros históricos disponíveis no Git e comparar cada definição com o estado actual.
4. Preparar uma baseline de reconstrução em pasta separada, sem a colocar ainda em `supabase/migrations/`.
5. Restaurar essa baseline num projecto de desenvolvimento isolado e validar esquema, RLS, funções, triggers e Storage.
6. Só depois preparar uma estratégia explícita para alinhar o histórico da produção. Não alterar directamente `supabase_migrations.schema_migrations` nem marcar versões como aplicadas sem uma validação independente.

## Estado nesta alteração

Esta documentação não executa SQL, não modifica a tabela de migrações e não altera dados da produção. O objectivo é impedir uma reaplicação acidental enquanto se prepara uma recuperação reproduzível.
