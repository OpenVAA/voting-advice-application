FROM node:24.21.0-alpine@sha256:ebfe2f90462722a7a4de65e91990e97fe0d401c70e0e762c5b53302f905ec1c1 AS base

WORKDIR /opt

# Setup env variable for yarn
ENV YARN_VERSION=4.18.1

# install and use yarn 4.x
RUN corepack enable && corepack prepare yarn@${YARN_VERSION}

# Skip Husky installation in Docker
ENV HUSKY=0

COPY package.json yarn.lock .yarnrc.yml turbo.json ./
COPY .yarn ./.yarn
# To be able to use --immutable, we need to copy all the packages in the workspace
COPY apps apps
COPY packages packages
# Root lifecycle scripts (the preinstall Node engine guard) run from scripts/ during install
COPY scripts scripts
# The deployment's instance overlay: settings, static assets and messages the build reads. Always present, because instance/README.md is tracked
COPY instance instance
RUN yarn install --immutable

FROM base AS shared

WORKDIR /opt

# Build all shared modules
RUN yarn build

FROM base AS production

WORKDIR /opt

# Copy only the packages we need
COPY --from=shared /opt/packages packages
COPY --from=shared /opt/apps/frontend apps/frontend

ARG NODE_ENV=production
ENV NODE_ENV=${NODE_ENV}

# The commit the image is built from. The build takes it as its version name; left empty, the name is time-based.
ARG BUILD_SHA=""
ENV BUILD_SHA=${BUILD_SHA}

RUN yarn workspace @openvaa/frontend build

# The largest request body the server accepts, above adapter-node's 512K default so the Admin App's largest question import and its largest branding form, a light and a dark poster, fit. A candidate's or an organization's image is sent through the server too, so the limit also caps those.
ENV BODY_SIZE_LIMIT=16M

EXPOSE 3000

# The server needs no right the image's unprivileged user lacks, and writes no file.
USER node
# Exec form, so that Node is the container's first process and receives its signals.
CMD ["node", "./apps/frontend/build/index.js"]
