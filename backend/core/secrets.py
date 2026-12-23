import os

# Só estes nomes podem vir do Parameter Store; qualquer outro parâmetro no caminho é ignorado.
ALLOWED = {"GOOGLE_API_KEY", "REDIS_URL"}


def load_ssm_parameters() -> None:
    """Copia os segredos de SSM_PARAMETER_PATH (ex.: /synapse/prod) para o ambiente. Sem a variável, não faz nada.

    Um valor já definido no ambiente tem precedência.
    """
    path = os.getenv("SSM_PARAMETER_PATH")
    if not path:
        return

    import boto3  # já vem no runtime do Lambda; não é dependência do projeto

    pages = boto3.client("ssm").get_paginator("get_parameters_by_path").paginate(Path=path, WithDecryption=True)
    for page in pages:
        for parameter in page["Parameters"]:
            name = parameter["Name"].rsplit("/", 1)[-1]
            if name in ALLOWED:
                os.environ.setdefault(name, parameter["Value"])
