# QuotaMob — revisão de segurança complementar

**Data:** 22/12/2026  
**Projecto Supabase:** `vwcuzpvwzzgnyendjboq`  
**Repositório:** `Vladimir333-filho/App-location-`  
**Modo:** análise de código e configuração; sem alterações às políticas SQL ou dados.

## 1. Edge Functions — correspondência entre produção e GitHub

As três funções foram comparadas pelo conteúdo integral de `index.ts`. As fontes no branch `main` correspondem agora exactamente às fontes recuperadas da produção.

| Função | Versão activa | JWT | Fonte GitHub |
| --- | ---: | --- | --- |
| `quotamob-limpar-comprovativos` | v5 | obrigatório | correspondente |
| `quotamob-recuperar-senha` | v13 | desactivado | correspondente |
| `quotamob-push` | v12 | desactivado | correspondente |

O `verify_jwt=false` das funções de recuperação e Push é coerente com endpoints sem sessão de utilizador / webhook. A segurança depende da validação OTP e do segredo de webhook, respectivamente; não deve ser alterado sem adaptar os respectivos chamadores.

## 2. Limpeza de comprovativos

A versão v5 não contém operações de listagem ou remoção de objectos no bucket `comprovativos`. Mantém JWT obrigatório, valida utilizador e perfil administrativo e interrompe a operação se alguma conta de teste tiver recebido um perfil.

**Resultado:** o caminho que podia apagar comprovativos reais foi removido. Não foi executada a função de limpeza durante a auditoria.

## 3. Recuperação de palavra-passe por OTP

A função v13 foi inspeccionada. Foram confirmados os seguintes pontos:

- A API normaliza o número angolano e devolve resposta genérica quando não existe conta activa.
- O código de produção exige `otp_id` e valida o OTP através do fornecedor KambaSMS antes de alterar a palavra-passe.
- O ramo de teste depende de a variável `KAMBASMS_API_KEY` começar por `kamba_test_`; nesse caso, a resposta inclui o código fixo `123456` e a confirmação não altera a palavra-passe real.
- Não foi encontrada limitação local explícita por número de telefone, IP ou janela de tempo na função.
- A validade final do OTP é delegada ao fornecedor; a função não mantém estado próprio de tentativas nem confirma limites do fornecedor.

### Acção recomendada

Antes de abrir a recuperação OTP a utilizadores reais, implementar limitação de pedidos e tentativas no servidor, com armazenamento atómico, janela temporal, bloqueio progressivo e registo sem guardar OTP ou palavra-passe em texto simples. Confirmar no painel KambaSMS os limites de envio/validação e separar credenciais de teste e produção. A alteração exige desenho e teste de um mecanismo de estado seguro; não foi aplicada nesta revisão.

## 4. Avisos SECURITY DEFINER

O Supabase reportou oito funções `SECURITY DEFINER` executáveis por `authenticated`. A leitura dos corpos mostrou verificações de administrador activo ou de identidade própria, conforme a função. O aviso do linter é importante, mas **não prova por si só uma vulnerabilidade**.

As funções administrativas verificam `private.is_admin()` ou o perfil de administrador activo antes de executar a operação. As funções pessoais limitam-se ao utilizador autenticado. Recomenda-se manter os testes de autorização por papel e impedir novos grants amplos por defeito.

## 5. Outros avisos

- **Leaked Password Protection:** desactivada no Supabase. Deve ser activada quando a configuração/plano permitir.
- **Health checks:** sem avisos no resultado consultado.
- **Storage `perfis`:** bucket público sem limite de tamanho nem MIME allowlist; limitar a imagens e definir um tamanho máximo.
- **Storage `comprovativos`:** privado, com limite de 5 MiB e tipos permitidos PDF/JPEG/PNG/WebP.

## 6. Estado de publicação

A sincronização da fonte da recuperação OTP foi integrada no GitHub no commit `887a9cf66e3c89496e5a9b2a159551314fc173c0`. O deployment Vercel de produção associado a esse commit foi confirmado como `READY`. Esta alteração sincronizou documentação/código versionado; não publicou uma nova versão da função OTP nem alterou a sua configuração.

## 7. Alterações não realizadas

- Nenhuma migração SQL aplicada.
- Nenhuma política RLS, grant ou função SQL alterada.
- Nenhuma chave ou segredo lido, rodado ou divulgado.
- Nenhum comprovativo, conta ou registo de negócio apagado.
- Nenhuma alteração ao comportamento OTP em produção.
