/* eslint-disable @typescript-eslint/no-require-imports */
const http = require("node:http");
const next = require("next");

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "8080", 10);
const hostname = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      handle(req, res);
    });

    server.listen(port, hostname, () => {
      console.log(`Velum ready at http://localhost:${port}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start Velum server:", err);
    process.exit(1);
  });
