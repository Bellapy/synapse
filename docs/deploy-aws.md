# Backend na AWS (Lambda + SAM)

```text
Vercel (React) → Lambda Function URL → FastAPI + Mangum → Gemini
                                         ├→ Upstash Redis (cache e rate limit)
                                         └→ CloudWatch (logs, métricas, alarmes)
```

A infraestrutura está em `template.yaml`. O histórico em Postgres fica desativado no Lambda.

## Antes do primeiro deploy

1. Crie a conta AWS e ative MFA no usuário root. Use outro usuário para o dia a dia.
2. Instale o AWS CLI e o SAM CLI, e entre na conta com `aws login` ou `aws configure sso`.
3. Crie um banco Redis gratuito no Upstash, em `us-east-1`, e copie a URL que começa com `rediss://`.

Sem o Redis a API funciona, mas cache e rate limit passam a valer por instância, o que protege pouco a cota do Gemini.

## Segredos

Ficam no Parameter Store (tipo padrão, gratuito), nunca no template. No PowerShell, o valor é pedido na hora e não
entra no histórico do terminal:

```powershell
aws ssm put-parameter --region us-east-1 --type SecureString --overwrite --name /synapse/prod/GOOGLE_API_KEY --value (Read-Host "Chave do Gemini")
aws ssm put-parameter --region us-east-1 --type SecureString --overwrite --name /synapse/prod/REDIS_URL --value (Read-Host "URL do Redis")
```

São lidos quando uma instância inicia. Depois de trocar um valor, faça um novo deploy com alguma mudança ou espere as
instâncias antigas saírem do ar.

## Deploy

O pacote precisa ser montado com Python 3.13, a mesma versão do Lambda:

```powershell
python backend/scripts/build_lambda.py
sam deploy --stack-name synapse-prod --region us-east-1 --resolve-s3 --capabilities CAPABILITY_IAM --parameter-overrides AlarmEmail=SEU_EMAIL
```

Não rode `sam build`: ele copiaria a pasta inteira, inclusive o `backend/.env`.

Confirme a inscrição no e-mail que a AWS enviar, senão os alarmes não chegam. A saída `ApiUrl` é o endereço da API.

| Parâmetro | Padrão | Uso |
|---|---|---|
| `FrontendUrl` | domínio da Vercel | Origens do CORS, separadas por vírgula |
| `AlarmEmail` | vazio | Alarmes e alerta de orçamento de US$ 1 |
| `ReservedConcurrency` | `-1` (sem reserva) | Use `5` se o limite da conta for 1000; contas novas costumam ter limite 10 e recusam reserva |

## Conferir

- `ApiUrl` + `api/health` deve responder `"cache": true`.
- O dashboard (saída `DashboardUrl`) mostra erros, latência da IA, falhas por modelo, cache e cold starts.
- Só depois troque `VITE_API_URL` na Vercel e refaça o build do front. Para voltar atrás, aponte de novo para o Render.

## Custo

Com pouco tráfego, tudo deve caber nas cotas gratuitas. O alerta de orçamento **avisa, mas não bloqueia** a cobrança.
Cada deploy guarda um zip no S3; apague os antigos de vez em quando.

Para remover tudo (os segredos do Parameter Store são apagados à parte):

```powershell
sam delete --stack-name synapse-prod --region us-east-1
```
