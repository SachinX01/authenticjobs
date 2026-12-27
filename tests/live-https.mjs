// Local TLS fixture emulating the documented Tailscale Serve forwarding
// headers. Never connects to the tailnet or uses the developer's certificate.
import { createServer } from "node:https";
import { request } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

export async function httpsFixture(dir) {
  const openssl = "C:/Program Files/Git/usr/bin/openssl.exe";
  const exe = existsSync(openssl) ? openssl : "openssl";
  const host = "demo.fixture.ts.net";
  const key = join(dir, "test.key"),
    cert = join(dir, "test.crt");
  execFileSync(
    exe,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=" + host,
      "-addext",
      "subjectAltName=DNS:" + host,
    ],
    { stdio: "pipe" },
  );
  const user = "presenter@example.test";
  let upstream,
    login = user;
  const connections = new Set();
  const proxy = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (req, res) => {
      const headers = {
        ...req.headers,
        "x-forwarded-host": req.headers.host,
        "x-forwarded-proto": "https",
        "x-forwarded-for": "100.64.0.1",
        "tailscale-user-login": login,
      };
      if (!login) delete headers["tailscale-user-login"];
      const forward = request(
        new URL(req.url, upstream),
        { method: req.method, headers },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      );
      forward.on("error", () => res.destroy());
      res.on("close", () => forward.destroy());
      req.pipe(forward);
    },
  );
  proxy.on("connection", (s) => {
    connections.add(s);
    s.once("close", () => connections.delete(s));
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  return {
    user,
    host,
    origin: "https://" + host + ":" + proxy.address().port,
    setTarget(url) {
      upstream = url;
    },
    setLogin(value) {
      login = value;
    },
    disconnect() {
      for (const c of connections) c.destroy();
    },
    close() {
      this.disconnect();
      proxy.close();
    },
  };
}
