# Backend na AWS (Lambda + SAM)

```text
Vercel (React) → Lambda Function URL → FastAPI + Mangum → Gemini
                                         ├→ Upstash Redis (cache e rate limit)
                                         └→ CloudWatch (logs, métricas, alarmes)
```

A infraestrutura tem duas partes:

- `infra/bootstrap.yaml`: criada **uma vez, por você**. Permissões, bucket de deploy, e-mail de alerta e orçamento.
- `template.yaml`: a API, os logs, os alarmes e o dashboard. É o que o GitHub Actions atualiza, sem poder mexer em
  permissões.

O histórico em Postgres fica desativado no Lambda.

## Antes do primeiro deploy

1. Crie a conta AWS no plano gratuito e ative MFA. No cadastro novo (por projetos), a região é fixa: este projeto usa
   `us-east-2`. Não faça upgrade para o plano pago se não quiser risco de cobrança.
2. Instale o AWS CLI e o SAM CLI, e entre na conta com `aws login` ou `aws configure sso`.
3. Crie um banco Redis gratuito no Upstash, em `us-east-2`, e copie a URL que começa com `rediss://`.

Sem o Redis a API funciona, mas cache e rate limit passam a valer por instância, o que protege pouco a cota do Gemini.

## Base da conta (uma vez)

```powershell
aws cloudformation deploy --region us-east-2 --stack-name synapse-bootstrap --template-file infra/bootstrap.yaml --capabilities CAPABILITY_NAMED_IAM --parameter-overrides AlarmEmail=SEU_EMAIL
```

Confirme a inscrição no e-mail que a AWS enviar, senão os alarmes não chegam. Depois veja as saídas, que serão usadas
nos próximos passos:

```powershell
aws cloudformation describe-stacks --region us-east-2 --stack-name synapse-bootstrap --query "Stacks[0].Outputs" --output table
```

## Segredos

Ficam no Parameter Store (tipo padrão, gratuito), nunca no template. No PowerShell, o valor é pedido na hora e não
entra no histórico do terminal:

```powershell
aws ssm put-parameter --region us-east-2 --type SecureString --overwrite --name /synapse/prod/GOOGLE_API_KEY --value (Read-Host "Chave do Gemini")
aws ssm put-parameter --region us-east-2 --type SecureString --overwrite --name /synapse/prod/REDIS_URL --value (Read-Host "URL do Redis")
```

São lidos quando uma instância inicia. Depois de trocar um valor, faça um novo deploy com alguma mudança ou espere as
instâncias antigas saírem do ar.

## Primeiro deploy, manual

O pacote precisa ser montado com Python 3.13, a mesma versão do Lambda:

```powershell
python backend/scripts/build_lambda.py
sam deploy --stack-name synapse-prod --region us-east-2 --s3-bucket NOME_DO_BUCKET
```

Não rode `sam build`: ele copiaria a pasta inteira, inclusive o `backend/.env`.

A saída `ApiUrl` é o endereço da API.

| Parâmetro | Padrão | Uso |
|---|---|---|
| `FrontendUrl` | domínio da Vercel | Origens do CORS, separadas por vírgula |
| `ReservedConcurrency` | `-1` (sem reserva) | Use `5` se o limite da conta for 1000; contas novas costumam ter limite 10 e recusam reserva |

## Conferir

- `ApiUrl` + `api/health` deve responder `"cache": true`.
- O dashboard (saída `DashboardUrl`) mostra erros, latência da IA, falhas por modelo, cache e cold starts.
- Só depois troque `VITE_API_URL` na Vercel e refaça o build do front. Para voltar atrás, aponte de novo para o Render.

## Deploy automático

No GitHub, em *Settings → Secrets and variables → Actions → Variables*, crie:

| Variável | Valor |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | saída `DeployRoleArn` |
| `AWS_ARTIFACTS_BUCKET` | saída `ArtifactsBucketName` |

A partir daí, cada push na `main` publica a API se todos os testes passarem, e confere `/api/health` no fim. Sem as
variáveis, o job é ignorado. O GitHub recebe uma credencial temporária (OIDC), e só a `main` consegue usá-la.

## Custo

Com pouco tráfego, tudo deve caber nas cotas gratuitas. O alerta de orçamento **avisa, mas não bloqueia** a cobrança.
Cada deploy guarda um zip no S3; apague os antigos de vez em quando.

Para remover tudo (os segredos do Parameter Store são apagados à parte):

```powershell
sam delete --stack-name synapse-prod --region us-east-2
aws cloudformation delete-stack --region us-east-2 --stack-name synapse-bootstrap
```

O bucket de deploy é mantido de propósito: esvazie e apague pelo console.
