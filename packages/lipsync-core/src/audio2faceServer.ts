// The Audio2Face-3D that makes lips from a voice (docs/design/made-lines.md, W4): NVIDIA's container, run on the
// modder's PC by Docker Desktop, over Docker's own local API (a named pipe), so no command line is needed.
// REDcode keeps one container of its own, by name and label, and touches no other. It listens on this PC only.
// Found by probe (2026-12-30): NVIDIA's registry serves the image without an account; the image holds the models'
// sources, from which the container builds an engine for the card on its first start (about a minute); built for one
// voice at a time that takes about 3.3 GB of graphics memory, where NVIDIA's ready-made engines take 18 on an
// RTX 4090 and exist for a few cards only. No VS Code imports.

import * as fs from "node:fs";
import * as http from "node:http";
import { LipsyncError } from "./lines";

export const FaceImage = "nvcr.io/nim/nvidia/audio2face-3d:2.0";
/** Its download and its place on the disk, in GB. */
export const FaceImageSize = { download: 10, disk: 28 };
export const FaceImagePage = "https://catalog.ngc.nvidia.com/orgs/nim/teams/nvidia/containers/audio2face-3d";
/** The model it runs: the newest, which rounds and closes the lips best (docs/testing.md, Spike A2F). */
export const FaceModel = "multi_v3.2";

/** The container's settings, and their number: a container made with other settings is made again. */
const Settings = "1";
const Label = "ai.edgemodders.redcode.audio2face";
const nameOf = () => process.env.REDCODE_AUDIO2FACE_NAME || "redcode-audio2face";

const pipes = ["//./pipe/dockerDesktopLinuxEngine", "//./pipe/docker_engine"];

/** Where Docker listens on this PC, or undefined when it is not running. */
function dockerSocket(): string | undefined {
  const own = /^(?:npipe|unix):\/\/(.+)$/.exec(process.env.DOCKER_HOST ?? "")?.[1];
  if (own) return own;
  if (process.platform !== "win32") return fs.existsSync("/var/run/docker.sock") ? "/var/run/docker.sock" : undefined;
  // existsSync opens a pipe to look at it; the pipes' folder lists them without.
  try {
    const names = new Set(fs.readdirSync("//./pipe/").map((n) => n.toLowerCase()));
    return pipes.find((p) => names.has(p.slice("//./pipe/".length).toLowerCase()));
  } catch {
    return undefined;
  }
}

/** Why lips cannot be made from a voice right now, for a caller that can do something about it. */
export class FaceServerError extends LipsyncError {
  constructor(
    readonly why: "no-docker" | "no-image" | "failed" | "stopped",
    message: string,
  ) {
    super(message);
  }
}

const noDocker = () => new FaceServerError("no-docker", "Lips from the voice need Docker Desktop, and it is not running. Start it (it is free from docker.com for personal use), then try again.");

interface Answer {
  status: number;
  body: Buffer;
}

/** One call to Docker. `onLine` gets each line of a streamed answer as it comes. */
function docker(method: string, path: string, body?: unknown, options: { onLine?: (line: string) => void; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<Answer> {
  const socketPath = dockerSocket();
  if (!socketPath) return Promise.reject(noDocker());
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const request = http.request({ socketPath, method, path, signal: options.signal, timeout: options.timeoutMs ?? 60000, headers: { Host: "docker", ...(data ? { "Content-Type": "application/json", "Content-Length": data.length } : {}) } }, (r) => {
      const parts: Buffer[] = [];
      let rest = "";
      r.on("data", (c: Buffer) => {
        if (!options.onLine || (r.statusCode ?? 0) >= 300) return void parts.push(c);
        rest += c.toString("utf8");
        const lines = rest.split("\n");
        rest = lines.pop()!;
        for (const l of lines) if (l.trim()) options.onLine(l);
      });
      r.on("end", () => {
        if (rest.trim()) options.onLine?.(rest);
        resolve({ status: r.statusCode ?? 0, body: Buffer.concat(parts) });
      });
      r.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("Docker did not answer in time.")));
    request.on("error", (e: NodeJS.ErrnoException) => {
      if (options.signal?.aborted) reject(new FaceServerError("stopped", "Stopped."));
      else reject(e.code === "ENOENT" || e.code === "ECONNREFUSED" ? noDocker() : new FaceServerError("failed", `Docker: ${e.message}`));
    });
    request.end(data);
  });
}

const jsonOf = (a: Answer) => {
  try {
    return JSON.parse(a.body.toString("utf8"));
  } catch {
    return undefined;
  }
};
/** The answer, or Docker's own words as an error. */
async function must(answer: Promise<Answer>, what: string): Promise<any> {
  const a = await answer;
  if (a.status >= 300 && a.status !== 304) throw new FaceServerError("failed", `Docker could not ${what}: ${jsonOf(a)?.message ?? `status ${a.status}`}`);
  return jsonOf(a);
}

interface Found {
  id: string;
  running: boolean;
  settings?: string;
  ports: { grpc?: number; http?: number };
}

/** REDcode's container, or undefined. One of that name that REDcode did not make is never used or changed. */
async function find(): Promise<Found | undefined> {
  const a = await docker("GET", `/containers/${encodeURIComponent(nameOf())}/json`);
  if (a.status === 404) return undefined;
  const c = await must(Promise.resolve(a), "look at the Audio2Face container");
  const settings = c?.Config?.Labels?.[Label];
  if (!settings) throw new FaceServerError("failed", `A Docker container named ${nameOf()} is there that REDcode did not make. Rename or remove it, then try again.`);
  const port = (n: number) => Number(c.NetworkSettings?.Ports?.[`${n}/tcp`]?.[0]?.HostPort) || undefined;
  return { id: c.Id, running: !!c.State?.Running, settings, ports: { grpc: port(52000), http: port(8000) } };
}

const remove = (id: string) => docker("DELETE", `/containers/${id}?force=true`).then(() => undefined);

/** What the container said last, without Docker's framing: for the log when it fails. */
async function lastWords(id: string): Promise<string> {
  const b = (await docker("GET", `/containers/${id}/logs?stdout=true&stderr=true&tail=40`)).body;
  const out: string[] = [];
  for (let at = 0; at + 8 <= b.length; ) {
    const size = b.readUInt32BE(at + 4);
    out.push(b.toString("utf8", at + 8, at + 8 + size));
    at += 8 + size;
  }
  return out.join("").trim();
}

/** Whether Docker runs, and whether NVIDIA's image is on this PC. Starts nothing. */
export async function faceServerState(): Promise<"no-docker" | "no-image" | "stopped" | "running"> {
  if (!dockerSocket()) return "no-docker";
  const image = await docker("GET", `/images/${FaceImage}/json`).catch((e) => {
    if (e instanceof FaceServerError && e.why === "no-docker") return undefined;
    throw e;
  });
  if (!image) return "no-docker";
  if (image.status === 404) return "no-image";
  await must(Promise.resolve(image), "look for NVIDIA's image");
  return (await find())?.running ? "running" : "stopped";
}

/** Downloads NVIDIA's image. `onProgress` gets a share from 0 to 1 of what is known so far, and words for it. */
export async function pullFaceImage(options: { onProgress?: (share: number, text: string) => void; signal?: AbortSignal } = {}): Promise<void> {
  const layers = new Map<string, { got: number; total: number; done: boolean; unpacked: boolean }>();
  let failed = "";
  const [image, tag] = FaceImage.split(/:(?=[^/]*$)/);
  // A layer can take long to unpack with no word from Docker.
  const a = await docker("POST", `/images/create?fromImage=${encodeURIComponent(image)}&tag=${tag}`, undefined, {
    signal: options.signal,
    timeoutMs: 30 * 60000,
    onLine: (line) => {
      let m: { id?: string; status?: string; error?: string; progressDetail?: { current?: number; total?: number } };
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      if (m.error) failed = m.error;
      if (!m.id || !m.status || m.id === tag) return;
      const l = layers.get(m.id) ?? { got: 0, total: 0, done: false, unpacked: false };
      layers.set(m.id, l);
      if (m.status === "Downloading") {
        l.got = m.progressDetail?.current ?? l.got;
        l.total = m.progressDetail?.total ?? l.total;
      } else if (/^(Download complete|Extracting|Already exists|Pull complete)$/.test(m.status)) l.done = true;
      if (/^(Already exists|Pull complete)$/.test(m.status)) l.unpacked = true;
      const all = [...layers.values()];
      const got = all.reduce((s, x) => s + (x.done ? x.total : x.got), 0) / 1e9;
      const share = Math.min(1, got / FaceImageSize.download);
      options.onProgress?.(share, all.every((x) => x.done) ? `unpacking, ${all.filter((x) => x.unpacked).length} of ${all.length} parts` : `${got.toFixed(1)} of about ${FaceImageSize.download} GB`);
    },
  });
  const why = failed || (a.status >= 300 ? (jsonOf(a)?.message ?? `status ${a.status}`) : "");
  if (why) throw new FaceServerError("failed", `Docker could not download NVIDIA's Audio2Face: ${why}`);
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new FaceServerError("stopped", "Stopped."));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(new FaceServerError("stopped", "Stopped."))), { once: true });
  });

const isReady = (port: number) =>
  new Promise<boolean>((resolve) => {
    const r = http.get({ host: "127.0.0.1", port, path: "/v1/health/ready", timeout: 3000 }, (a) => {
      a.resume();
      resolve(a.statusCode === 200);
    });
    r.on("timeout", () => r.destroy());
    r.on("error", () => resolve(false));
  });

/** The container, as REDcode makes it: one voice at a time, on the newest model, reachable from this PC only. */
export function faceContainer(): Record<string, unknown> {
  return {
    Image: FaceImage,
    Labels: { [Label]: Settings },
    // The engine it builds is sized for one voice, not for ten people at once.
    Entrypoint: ["sh", "-c", 'sed -i -E "s/^( *(optimal_shape|maximum_shape): ).*/\\11/" /apps/configs/advanced_config.yaml && exec start_server'],
    Env: ["PERF_MAX_STREAM=1", "NIM_DISABLE_MODEL_DOWNLOAD=true", `PERF_A2F_MODEL=${FaceModel}_james`],
    ExposedPorts: { "52000/tcp": {}, "8000/tcp": {} },
    HostConfig: {
      PortBindings: { "52000/tcp": [{ HostIp: "127.0.0.1", HostPort: "" }], "8000/tcp": [{ HostIp: "127.0.0.1", HostPort: "" }] },
      DeviceRequests: [{ Driver: "", Count: -1, Capabilities: [["gpu"]] }],
    },
  };
}

/**
 * Starts REDcode's Audio2Face, or finds it running, and answers the port to send a voice to. Throws a
 * FaceServerError `no-docker` or `no-image` when there is nothing to start. The first start builds the engine for the
 * graphics card, about a minute; later ones take some 15 seconds. `log` gets the container's last words when it fails.
 */
export async function startFaceServer(options: { onProgress?: (text: string) => void; signal?: AbortSignal; log?: (text: string) => void } = {}): Promise<number> {
  const state = await faceServerState();
  if (state === "no-docker") throw noDocker();
  if (state === "no-image") throw new FaceServerError("no-image", "NVIDIA's Audio2Face is not on this PC yet.");
  let c = await find();
  if (c && c.settings !== Settings) {
    await remove(c.id);
    c = undefined;
  }
  const first = !c;
  if (!c) {
    await must(docker("POST", `/containers/create?name=${encodeURIComponent(nameOf())}`, faceContainer()), "make the Audio2Face container");
    c = (await find())!;
  }
  try {
    if (!c.running) {
      options.onProgress?.(first ? "Preparing Audio2Face for your graphics card, about a minute the first time" : "Starting Audio2Face");
      const a = await docker("POST", `/containers/${c.id}/start`);
      if (a.status >= 300 && a.status !== 304) {
        const said = String(jsonOf(a)?.message ?? `status ${a.status}`);
        throw new FaceServerError("failed", /gpu|nvidia|device driver/i.test(said) ? `Audio2Face needs an NVIDIA RTX graphics card that Docker can use. Docker says: ${said}` : `Docker could not start Audio2Face: ${said}`);
      }
    }
    // Docker gives the ports at each start.
    const until = Date.now() + (first ? 10 : 4) * 60000;
    for (;;) {
      const now = await find();
      if (!now?.running) throw new FaceServerError("failed", "Audio2Face stopped before it was ready. It needs an NVIDIA RTX graphics card with about 6 GB of its memory free.");
      if (now.ports.http && now.ports.grpc && (await isReady(now.ports.http))) return now.ports.grpc;
      if (Date.now() > until) throw new FaceServerError("failed", "Audio2Face did not become ready in time.");
      await wait(1000, options.signal);
    }
  } catch (e) {
    if (e instanceof FaceServerError && e.why === "failed") options.log?.(await lastWords(c.id).catch(() => ""));
    // A first start that did not finish may leave half an engine behind: the next one starts afresh.
    if (first) await remove(c.id).catch(() => undefined);
    throw e;
  }
}

/** Stops REDcode's Audio2Face, which gives its graphics memory back. Nothing to do when it is not running. */
export async function stopFaceServer(): Promise<void> {
  if (!dockerSocket()) return;
  const c = await find();
  // Killed, not asked: between voices it holds nothing that could be lost, and asking takes seconds a closing window
  // does not have.
  if (c?.running) await docker("POST", `/containers/${c.id}/kill`);
}
