"""Ponto de entrada do AWS Lambda (ver template.yaml na raiz).

O restante da aplicação não sabe que está no Lambda: aqui os segredos viram variáveis de ambiente, os clientes de IA
são criados na inicialização e o Mangum traduz o evento da Function URL para ASGI.
"""
import asyncio

from core.secrets import load_ssm_parameters

# Precisa vir antes de importar a aplicação: ela lê a configuração do ambiente no import.
load_ssm_parameters()

from mangum import Mangum  # noqa: E402

from core.ai import prewarm_models  # noqa: E402
from main import app  # noqa: E402

# Na inicialização, e não em segundo plano: o Lambda congela o processo assim que a resposta sai.
prewarm_models()

# Um único event loop por instância: os clientes assíncronos (Gemini, Redis) ficam presos ao loop em que nasceram.
asyncio.set_event_loop(asyncio.new_event_loop())

# lifespan="off": o Mangum o executaria a cada requisição, e o pré-aquecimento já foi feito acima.
handler = Mangum(app, lifespan="off")
