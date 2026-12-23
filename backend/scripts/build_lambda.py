"""Monta o pacote do Lambda em .build/lambda (na raiz do repositório). Uso: python scripts/build_lambda.py

Por que não `sam build`: ele copiaria a pasta inteira, inclusive backend/.env com a chave do Gemini. Aqui só entra o que
está na lista, e as wheels de Linux são baixadas em qualquer sistema, sem Docker.
"""
import compileall
import py_compile
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
TARGET = BACKEND.parent / ".build" / "lambda"

SOURCES = ["lambda_handler.py", "main.py", "database.py", "core", "decorators", "models", "routers", "services"]
# Servidor local, migrações e pacotes que a aplicação não importa.
EXCLUDED = {
    "alembic", "colorama", "httptools", "langchain", "langgraph", "langgraph-checkpoint", "langgraph-prebuilt",
    "langgraph-sdk", "ormsgpack", "uvicorn", "watchfiles",
}
LIMIT_MB = 250  # limite do Lambda para o pacote descompactado


def requirements() -> list[str]:
    lines = []
    for name in ("requirements.txt", "requirements-lambda.txt"):
        for line in (BACKEND / name).read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith(("#", "-r")) and line.split("==")[0].lower() not in EXCLUDED:
                lines.append(line)
    return lines


def main() -> None:
    if sys.version_info[:2] != (3, 13):
        sys.exit("Use o Python 3.13, o mesmo do Lambda: o bytecode do pacote depende da versão.")

    shutil.rmtree(TARGET, ignore_errors=True)
    TARGET.mkdir(parents=True)

    with tempfile.TemporaryDirectory() as tmp:
        pinned = Path(tmp) / "requirements.txt"
        pinned.write_text("\n".join(requirements()), encoding="utf-8")
        subprocess.run(
            [
                sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--no-deps", "--no-compile",
                "--only-binary=:all:", "--implementation", "cp", "--python-version", "3.13",
                "--platform", "manylinux2014_x86_64", "--platform", "manylinux_2_28_x86_64",
                "--target", str(TARGET), "-r", str(pinned),
            ],
            check=True,
        )

    ignore = shutil.ignore_patterns("__pycache__", "*.pyc", ".env*")
    for name in SOURCES:
        source = BACKEND / name
        if source.is_dir():
            shutil.copytree(source, TARGET / name, ignore=ignore)
        else:
            shutil.copy2(source, TARGET / name)

    shutil.rmtree(TARGET / "bin", ignore_errors=True)

    # Bytecode vai pronto: no Lambda a pasta é somente leitura e o Python recompilaria tudo a cada cold start.
    # Hash "unchecked" porque o zip pode mudar as datas dos arquivos.
    compileall.compile_dir(
        TARGET, quiet=2, force=True, workers=0, stripdir=TARGET, prependdir="/var/task",
        invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH,
    )

    size_mb = sum(f.stat().st_size for f in TARGET.rglob("*") if f.is_file()) / 1024**2
    print(f"{TARGET}: {size_mb:.0f} MB descompactado (limite: {LIMIT_MB} MB)")
    if size_mb > LIMIT_MB:
        sys.exit("Pacote acima do limite do Lambda.")


if __name__ == "__main__":
    main()
