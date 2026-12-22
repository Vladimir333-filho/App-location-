# QuotaMob — recuperação do histórico de migrações

**Projecto:** `vwcuzpvwzzgnyendjboq`  
**Verificação:** 22/12/2026  
**Estado:** inventário confirmado; baseline ainda não exportada.

## Estado confirmado

A produção tem **26 migrações aplicadas** na tabela `supabase_migrations.schema_migrations`. A branch `main` contém quatro ficheiros SQL em `supabase/migrations/`. Os nomes dos quatro ficheiros não correspondem às versões exactas registadas no servidor.

| Ficheiro versionado | Versão registada no Supabase |
| --- | --- |
| `20261115210000_quotamob_security_hardening_and_performance.sql` | `20261115212554` |
| `20261115220000_quotamob_allow_cancelled_quotas.sql` | `20261115212949` |
| `20261115230000_quotamob_push_notifications.sql` | `20261115222027` |
| `20261115231000_quotamob_push_events_explicit_deny.sql` | `20261115222057` |

As 22 versões sem ficheiro correspondente no repositório são:

| Versão | Nome |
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

## Inventário estrutural consultado

- PostgreSQL 17.11; projecto Supabase `ACTIVE_HEALTHY`.
- Nove tabelas entre `public` e `private`, todas com RLS activo.
- Uma view de aplicação: `public.quotas_com_estado`, com `security_invoker=true`.
- Políticas RLS nas tabelas de aplicação e em `storage.objects`.
- Buckets: `comprovativos` privado (5 MiB; PDF/JPEG/PNG/WebP) e `perfis` público, actualmente sem limite de tamanho nem lista de MIME configurada.
- Funções, triggers, constraints, índices e grants foram consultados nos catálogos PostgreSQL. Esta consulta é um inventário, não equivale a um dump restaurável completo.

## Porque não renomear simplesmente os quatro ficheiros

O Supabase CLI identifica migrações pelo prefixo temporal. Renomear os quatro ficheiros para os números do servidor não recupera os 22 ficheiros em falta nem prova que o SQL corresponde exactamente ao que foi aplicado. Uma migração antiga reapresentada com outro identificador pode ser tratada como pendente e reaplicada.

**Não executar `supabase db push`, `supabase migration repair` nem editar directamente `supabase_migrations.schema_migrations` em produção nesta fase.**

## Procedimento recomendado para gerar a baseline

A ferramenta disponível nesta sessão permite consultar o catálogo e aplicar SQL, mas não disponibiliza uma exportação `pg_dump`/Supabase CLI completa. Para obter uma baseline oficial e reproduzível, a exportação deve ser executada com a Supabase CLI num computador de desenvolvimento com Docker e acesso ao projecto.

1. Instalar/actualizar a Supabase CLI e Docker Desktop.
2. Autenticar com `supabase login`.
3. Ligar o projecto usando `supabase link --project-ref vwcuzpvwzzgnyendjboq`. A palavra-passe da base de dados deve ser introduzida apenas no terminal seguro; nunca a colocar no GitHub, no chat ou num ficheiro versionado.
4. Fazer uma cópia de segurança de esquema e roles antes de qualquer alinhamento:

   ```bash
   supabase db dump --linked --role-only -f supabase/snapshots/roles-20261222.sql
   supabase db dump --linked -f supabase/snapshots/schema-20261222.sql
   ```

5. Gerar a baseline com `supabase db pull` para um ficheiro de migração novo, incluindo os schemas de aplicação e as customizações Storage. Rever o SQL gerado linha a linha. O comando `db pull` regista a baseline como aplicada no histórico remoto; embora não altere as tabelas de negócio, altera os metadados de migração. Deve ser feito apenas depois de a cópia de segurança estar concluída e confirmada.
6. Mover os quatro ficheiros antigos para uma pasta de arquivo fora de `supabase/migrations/`, preservando os originais e respectivos SHAs Git. Não os apagar.
7. Validar a baseline num ambiente Supabase isolado ou numa instância local Postgres/Supabase compatível. Confirmar tabelas, constraints, índices, funções, triggers, políticas, grants, view e buckets.
8. Comparar `supabase migration list` com as 26 versões remotas. Só depois de a cadeia local ser reproduzível se deve considerar qualquer alinhamento adicional. Não usar `migration repair` como atalho para esconder diferenças.

### Limites do ambiente actual

Não foi criado um novo projecto/branch Supabase porque isso pode gerar custos. Não foram lidos nem guardados passwords, connection strings ou segredos. Não foi executado dump incompleto nem foi aplicada qualquer migração SQL.

## Critérios de aceitação

- Baseline exportada sem dados pessoais nem segredos.
- Restauração limpa em ambiente isolado concluída sem erros.
- RLS e grants verificados em todas as tabelas expostas.
- Funções e triggers comparados com a produção.
- Buckets e políticas Storage comparados.
- Histórico de migrações local/remoto explicado e consistente.
- Nenhuma alteração destrutiva na produção.
