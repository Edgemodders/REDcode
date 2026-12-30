// A stand-in for Docker's local API, for the checks of audio2faceServer.ts: a PC without NVIDIA's image, its
// download, and a graphics card Docker cannot use. Nothing is downloaded or started.
//   const fake = await fakeDocker(address); process.env.DOCKER_HOST = `npipe://${fake.address}`; ... fake.close()
import * as http from "node:http";

export async function fakeDocker(address, options = {}) {
  // `ports` ({ http, grpc }) is a card that works: the container starts, and is reached there.
  const state = { ports: options.ports, image: false, container: undefined, running: false, asked: [], stepMs: options.stepMs ?? 5, refuse: undefined };
  const server = http.createServer((q, r) => {
    const url = decodeURIComponent(q.url);
    state.asked.push(`${q.method} ${url}`);
    let body = "";
    q.on("data", (c) => (body += c));
    q.on("end", async () => {
      const send = (status, value) => {
        r.writeHead(status, { "Content-Type": "application/json" });
        r.end(value === undefined ? "" : JSON.stringify(value));
      };
      if (/^\/images\/create/.test(url)) {
        if (state.refuse) return send(500, { message: state.refuse });
        r.writeHead(200, { "Content-Type": "application/json" });
        const line = (o) => r.write(`${JSON.stringify(o)}\r\n`);
        line({ status: "Pulling from nim/nvidia/audio2face-3d", id: "2.0" });
        for (let i = 0; i <= 20 && !r.destroyed; i++) {
          for (const id of ["aaa", "bbb"]) line({ status: "Downloading", id, progressDetail: { current: i * 0.25e9, total: 5e9 } });
          await new Promise((s) => setTimeout(s, state.stepMs));
        }
        if (r.destroyed) return;
        for (const id of ["aaa", "bbb"]) line({ status: "Download complete", id });
        for (const id of ["aaa", "bbb"]) line({ status: "Pull complete", id });
        state.image = true;
        return r.end();
      }
      if (/^\/images\/.*\/json/.test(url)) return state.image ? send(200, {}) : send(404, { message: "No such image" });
      if (/^\/containers\/create/.test(url)) return (state.container = JSON.parse(body)), send(201, { Id: "c1" });
      if (/^\/containers\/[^/]+\/start/.test(url) && state.ports) return (state.running = true), send(204);
      if (/^\/containers\/[^/]+\/kill/.test(url)) return (state.running = false), send(204);
      if (/^\/containers\/[^/]+\/start/.test(url)) return send(500, { message: 'could not select device driver "" with capabilities: [[gpu]]' });
      if (/^\/containers\/[^/]+\/logs/.test(url)) return r.end();
      if (q.method === "DELETE") return (state.container = undefined), (state.running = false), send(204);
      if (/^\/containers\/[^/]+\/json/.test(url)) return state.container ? send(200, { Id: "c1", Config: { Labels: state.container.Labels }, State: { Running: state.running }, NetworkSettings: { Ports: state.running ? { "52000/tcp": [{ HostPort: String(state.ports.grpc) }], "8000/tcp": [{ HostPort: String(state.ports.http) }] } : {} } }) : send(404, { message: "No such container" });
      send(404, { message: "?" });
    });
  });
  await new Promise((r) => server.listen(address, r));
  return { address, state, close: () => server.close() };
}

/** An address of its own for one check. */
export const fakeAddress = () => (process.platform === "win32" ? `//./pipe/redcode-check-${process.pid}` : `/tmp/redcode-check-${process.pid}.sock`);
