.PHONY: demo live install test build verify
PYTHON ?= python3
install:
	$(PYTHON) -m venv .venv
	.venv/bin/pip install -r backend/requirements-week2.txt
	.venv/bin/python -m playwright install chromium
	cd frontend && npm ci

demo:
	bash scripts/run-local.sh demo

live:
	bash scripts/run-local.sh live

test:
	cd backend && ../.venv/bin/python -m pytest -q
	cd frontend && npm test && npm run typecheck

build:
	cd frontend && NEXT_EXPORT=1 NEXT_PUBLIC_API_URL=same-origin npm run build

verify:
	.venv/bin/python scripts/verify_product.py
	.venv/bin/python scripts/verify_extensions.py
