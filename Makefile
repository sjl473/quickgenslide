.PHONY: dev test check assets docker-up docker-down docker-save

assets:
	./scripts/fetch-assets.sh

dev:
	npm run dev

test:
	npm test

check:
	npm run check

docker-up:
	docker compose up --build

docker-down:
	docker compose down

docker-save:
	docker build -t slide-studio:local .
	docker save slide-studio:local | gzip > slide-studio-local.tar.gz
