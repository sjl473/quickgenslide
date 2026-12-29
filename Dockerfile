ARG NODE_IMAGE=public.ecr.aws/docker/library/node@sha256:43ec2f95b8038531965a53e6f0ac513eaf732ca2e94684e3f68f8720884201a7
FROM ${NODE_IMAGE} AS frontend-build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund \
      --fetch-retries=5 \
      --fetch-retry-mintimeout=20000 \
      --fetch-retry-maxtimeout=120000 \
    && npm cache clean --force
COPY index.html vite.config.js ./
COPY frontend ./frontend
COPY scripts ./scripts
RUN npm run build \
    && npm prune --omit=dev --no-audit --no-fund

FROM ${NODE_IMAGE}

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    PORT=3000 \
    TEXMFVAR=/tmp/texmf-var \
    TEXMFCONFIG=/tmp/texmf-config

RUN if [ -f /etc/apt/sources.list.d/debian.sources ]; then \
      sed -i 's/^Components: main$/Components: main contrib/' /etc/apt/sources.list.d/debian.sources; \
    elif [ -f /etc/apt/sources.list ]; then \
      sed -i 's/main$/main contrib/' /etc/apt/sources.list; \
    fi \
    && apt-get update && apt-get install -y --no-install-recommends \
      latexmk \
      texlive-xetex \
      texlive-latex-recommended \
      texlive-latex-extra \
      texlive-fonts-recommended \
      texlive-lang-chinese \
      fonts-ibm-plex \
      fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/*

RUN apt-get update && apt-get install -y --no-install-recommends fontconfig pandoc \
    && fc-cache -f \
    && command -v prlimit \
    && rm -rf /var/lib/apt/lists/*

COPY assets/fonts/sc /usr/local/share/fonts/ibm-plex-sc/
RUN chmod 644 /usr/local/share/fonts/ibm-plex-sc/*.otf && fc-cache -f

WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=frontend-build /app/node_modules ./node_modules

COPY server.js config.json ./
COPY src ./src
COPY assets ./assets
COPY templates ./templates
COPY --from=frontend-build /app/public ./public

RUN chown -R node:node /app
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
