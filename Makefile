.PHONY: setup dev start ingest generate lint typecheck test build e2e verify
setup dev start ingest generate lint typecheck test build e2e verify:
	python scripts/run.py $@ $(ARGS)
