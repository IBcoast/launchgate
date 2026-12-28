FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
ENV PORT=4174
EXPOSE 4174
CMD ["node", "src/server.js"]
