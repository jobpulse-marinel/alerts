export type SmtpTlsMode = "implicit" | "starttls";

export type SmtpSocket = {
  read(maxBytes?: number): Promise<Uint8Array | null>;
  write(chunk: Uint8Array): Promise<void>;
  startTls(serverName: string): Promise<SmtpSocket>;
  close(): Promise<void>;
};

export type SmtpTransport = {
  connect(options: {
    host: string;
    port: number;
    tlsMode: SmtpTlsMode;
    timeoutMs: number;
  }): Promise<SmtpSocket>;
};

export type SmtpEnv = {
  SMTP_SERVER?: string;
  SMTP_USERNAME?: string;
  SMTP_PASSWORD?: string;
  SMTP_PORT?: string;
  ALERT_FROM_EMAIL?: string;
  EMAIL_FROM?: string;
  ALERT_TO_EMAIL?: string;
  ADMIN_EMAIL?: string;
  ADMIN1_EMAIL?: string;
  __SMTP_TRANSPORT?: SmtpTransport;
};

export type ParsedSmtpServer = {
  host: string;
  port: number;
  tlsMode: SmtpTlsMode;
};

export type SmtpErrorCode =
  | "not_configured"
  | "invalid_config"
  | "invalid_recipient"
  | "connect_failed"
  | "tls_failed"
  | "auth_failed"
  | "rejected"
  | "timeout";

export type SmtpSendResult =
  | { ok: true; messageId: string }
  | { ok: false; code: SmtpErrorCode; error: string; stage?: string; smtpCode?: number; serverMessage?: string };

export type SmtpSendInput = {
  from?: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  timeoutMs?: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: false });
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_LINE_BYTES = 16 * 1024;
const MAX_REPLY_LINES = 64;

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

function stripHeaderControls(value: string): string {
  return value.replace(/[\r\n\0\t]+/g, " ").trim();
}

export function isValidEmailAddress(value: string): boolean {
  if (!value || value.length > 254) return false;
  if (/[\r\n\0\s<>]/.test(value)) return false;
  return EMAIL_RE.test(value);
}

export function parseMailbox(raw: string): { address: string; displayName: string } | null {
  const cleaned = stripHeaderControls(raw);
  if (!cleaned || cleaned.length > 320) return null;

  const angleMatch = cleaned.match(/^(.*?)<([^<>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^"(.*)"$/, "$1").trim();
    const address = angleMatch[2].trim();
    if (!isValidEmailAddress(address)) return null;
    const displayName = rawName.replace(/["<>\\]/g, "").slice(0, 100).trim();
    return { address, displayName };
  }

  if (!isValidEmailAddress(cleaned)) return null;
  return { address: cleaned, displayName: "" };
}

function isBlockedHost(host: string): boolean {
  const lower = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost"
    || lower.endsWith(".localhost")
    || lower.endsWith(".local")
    || lower.endsWith(".internal")
    || lower === "metadata.google.internal"
    || lower === "::1"
    || lower === "::"
    || lower.startsWith("fc")
    || lower.startsWith("fd")
    || lower.startsWith("fe80:")
  ) {
    return true;
  }

  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  return false;
}

export function parseSmtpServer(
  rawServer: string | undefined,
  rawPort?: string | undefined,
): ParsedSmtpServer | null {
  if (!rawServer) return null;
  const trimmed = rawServer.trim();
  if (!trimmed || /[\r\n\0\s]/.test(trimmed)) return null;

  let scheme: "smtp" | "smtps" | null = null;
  let hostPort = trimmed;

  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (schemeMatch) {
    const candidate = schemeMatch[1].toLowerCase();
    if (candidate !== "smtp" && candidate !== "smtps") return null;
    scheme = candidate;
    hostPort = trimmed.slice(schemeMatch[0].length);
  }

  // Strip any accidental trailing slash
  hostPort = hostPort.replace(/\/+$/, "");
  if (!hostPort || hostPort.includes("/") || hostPort.includes("@")) return null;

  let host = "";
  let portFromServer: number | undefined;

  if (hostPort.startsWith("[")) {
    const closeIdx = hostPort.indexOf("]");
    if (closeIdx === -1) return null;
    host = hostPort.slice(1, closeIdx);
    const rest = hostPort.slice(closeIdx + 1);
    if (rest.startsWith(":")) {
      const parsed = Number(rest.slice(1));
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) return null;
      portFromServer = parsed;
    } else if (rest !== "") {
      return null;
    }
  } else {
    const lastColon = hostPort.lastIndexOf(":");
    if (lastColon !== -1 && hostPort.indexOf(":") === lastColon) {
      host = hostPort.slice(0, lastColon);
      const parsed = Number(hostPort.slice(lastColon + 1));
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) return null;
      portFromServer = parsed;
    } else {
      host = hostPort;
    }
  }

  host = host.trim();
  if (!host || host.length > 253 || !/^[A-Za-z0-9.:-]+$/.test(host)) return null;
  if (isBlockedHost(host)) return null;

  let port = portFromServer;
  if (port === undefined && rawPort?.trim()) {
    const parsedOverride = Number(rawPort.trim());
    if (!Number.isInteger(parsedOverride) || parsedOverride < 1 || parsedOverride > 65535) return null;
    port = parsedOverride;
  }
  if (port === undefined) {
    port = scheme === "smtps" ? 465 : 587;
  }

  const tlsMode: SmtpTlsMode = scheme === "smtps" || port === 465 ? "implicit" : "starttls";
  return { host, port, tlsMode };
}

export function resolveFromMailbox(env: SmtpEnv): { address: string; displayName: string } | null {
  const explicit = env.EMAIL_FROM?.trim() || env.ALERT_FROM_EMAIL?.trim();
  if (explicit) return parseMailbox(explicit);
  // AWS SES SMTP usernames are generated credentials, not sender addresses.
  // Use the already-configured administrator mailbox as the sender fallback.
  const configuredMailbox = env.ADMIN_EMAIL?.trim() || env.ADMIN1_EMAIL?.trim();
  if (configuredMailbox) {
    const parsed = parseMailbox(configuredMailbox);
    if (parsed) return { address: parsed.address, displayName: "JobPulse" };
  }
  const username = env.SMTP_USERNAME?.trim();
  if (username) {
    const parsed = parseMailbox(username);
    if (parsed) return { address: parsed.address, displayName: parsed.displayName || "JobPulse" };
  }
  return null;
}

export function getSmtpReadiness(env: SmtpEnv) {
  return {
    smtpServer: parseSmtpServer(env.SMTP_SERVER, env.SMTP_PORT) !== null,
    smtpUsername: Boolean(env.SMTP_USERNAME?.trim()),
    smtpPassword: Boolean(env.SMTP_PASSWORD),
    fromAddress: resolveFromMailbox(env) !== null,
  };
}

export function hasSmtpConfig(env: SmtpEnv): boolean {
  const r = getSmtpReadiness(env);
  return r.smtpServer && r.smtpUsername && r.smtpPassword && r.fromAddress;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function utf8ToBase64(value: string): string {
  return bytesToBase64(encoder.encode(value));
}

function wrapBase64(value: string, lineLength = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < value.length; i += lineLength) {
    lines.push(value.slice(i, i + lineLength));
  }
  return lines.join("\r\n");
}

function encodeHeaderValue(raw: string): string {
  const cleaned = stripHeaderControls(raw);
  // Pure printable ASCII needs no RFC 2047 encoding
  if (/^[\x20-\x7E]*$/.test(cleaned)) return cleaned;
  return `=?UTF-8?B?${utf8ToBase64(cleaned)}?=`;
}

function formatMailboxHeader(mailbox: { address: string; displayName: string }): string {
  if (!mailbox.displayName) return `<${mailbox.address}>`;
  const safeName = stripHeaderControls(mailbox.displayName).replace(/["\\]/g, "");
  if (!/^[\x20-\x7E]*$/.test(safeName)) {
    return `=?UTF-8?B?${utf8ToBase64(safeName)}?= <${mailbox.address}>`;
  }
  return `"${safeName}" <${mailbox.address}>`;
}

function randomHex(byteLength: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function dotStuff(data: string): string {
  const normalized = data.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n/g, "\r\n");
  return normalized
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

function buildMimeMessage(params: {
  from: { address: string; displayName: string };
  to: { address: string; displayName: string };
  replyTo?: { address: string; displayName: string } | null;
  subject: string;
  html: string;
  text: string;
  messageId: string;
}): string {
  const boundary = `jp_${randomHex(12)}`;
  const dateHeader = new Date().toUTCString();
  const headers = [
    `From: ${formatMailboxHeader(params.from)}`,
    `To: ${formatMailboxHeader(params.to)}`,
    ...(params.replyTo ? [`Reply-To: ${formatMailboxHeader(params.replyTo)}`] : []),
    `Subject: ${encodeHeaderValue(params.subject)}`,
    `Date: ${dateHeader}`,
    `Message-ID: <${params.messageId}>`,
    "MIME-Version: 1.0",
    "Auto-Submitted: auto-generated",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const textBody = wrapBase64(utf8ToBase64(params.text));
  const htmlBody = wrapBase64(utf8ToBase64(params.html));

  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    textBody,
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    htmlBody,
    `--${boundary}--`,
    "",
  ].join("\r\n");

  return `${headers.join("\r\n")}\r\n\r\n${body}`;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new SmtpProtocolError("timeout", `SMTP ${label} timed out`)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

class SmtpProtocolError extends Error {
  constructor(
    public readonly code: SmtpErrorCode,
    message: string,
    public readonly stage?: string,
    public readonly smtpCode?: number,
    public readonly serverMessage?: string,
  ) {
    super(message);
    this.name = "SmtpProtocolError";
  }
}

function rejectedAt(stage: string, reply: { code: number; lines: string[] }, message: string): SmtpProtocolError {
  const lastLine = reply.lines[reply.lines.length - 1] ?? "";
  const detail = lastLine.slice(4).split(String.fromCharCode(13)).join(" ").split(String.fromCharCode(10)).join(" ").split(String.fromCharCode(0)).join(" ").slice(0, 180);
  return new SmtpProtocolError("rejected", message, stage, reply.code, detail || undefined);
}

class SmtpLineReader {
  private buffer: Uint8Array = new Uint8Array(0);

  constructor(
    private socket: SmtpSocket,
    private timeoutMs: number,
  ) {}

  replaceSocket(next: SmtpSocket) {
    this.socket = next;
    this.buffer = new Uint8Array(0);
  }

  private findLf(): number {
    for (let i = 0; i < this.buffer.length; i++) {
      if (this.buffer[i] === 0x0a) return i;
    }
    return -1;
  }

  private async readLine(): Promise<string> {
    while (true) {
      const lfIndex = this.findLf();
      if (lfIndex !== -1) {
        const lineBytes = this.buffer.slice(0, lfIndex);
        this.buffer = this.buffer.slice(lfIndex + 1);
        const raw = decoder.decode(lineBytes);
        return raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      }

      if (this.buffer.length > MAX_LINE_BYTES) {
        throw new SmtpProtocolError("rejected", "SMTP server response exceeded limit.");
      }

      const chunk = await withTimeout(this.socket.read(4096), this.timeoutMs, "read");
      if (chunk === null || chunk.length === 0) {
        throw new SmtpProtocolError("connect_failed", "SMTP connection closed unexpectedly.");
      }

      const merged = new Uint8Array(this.buffer.length + chunk.length);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.length);
      this.buffer = merged;
    }
  }

  async readReply(): Promise<{ code: number; lines: string[] }> {
    const lines: string[] = [];
    for (let i = 0; i < MAX_REPLY_LINES; i++) {
      const line = await this.readLine();
      lines.push(line);
      const match = line.match(/^(\d{3})([ -])(.*)$/);
      if (!match) {
        throw new SmtpProtocolError("rejected", "Unexpected SMTP server reply.");
      }
      if (match[2] === " ") {
        return { code: Number(match[1]), lines };
      }
    }
    throw new SmtpProtocolError("rejected", "SMTP reply exceeded maximum line count.");
  }
}

function wrapCloudflareSocket(socket: import("cloudflare:sockets").CloudflareSocket): SmtpSocket {
  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();

  return {
    async read() {
      const result = await reader.read();
      if (result.done) return null;
      return result.value ?? null;
    },
    async write(chunk: Uint8Array) {
      await writer.write(chunk);
    },
    async startTls(serverName: string) {
      reader.releaseLock();
      writer.releaseLock();
      const upgraded = socket.startTls({ expectedServerHostname: serverName });
      await upgraded.opened;
      return wrapCloudflareSocket(upgraded);
    },
    async close() {
      try {
        await reader.cancel();
      } catch {
        // Ignore close errors
      }
      try {
        reader.releaseLock();
      } catch {
        // Ignore
      }
      try {
        writer.releaseLock();
      } catch {
        // Ignore
      }
      try {
        await socket.close();
      } catch {
        // Ignore
      }
    },
  };
}

const cloudflareTransport: SmtpTransport = {
  async connect({ host, port, tlsMode, timeoutMs }) {
    const mod = await import("cloudflare:sockets");
    const socket = mod.connect(
      { hostname: host, port },
      { secureTransport: tlsMode === "implicit" ? "on" : "starttls" },
    );
    await withTimeout(socket.opened, timeoutMs, "connect");
    return wrapCloudflareSocket(socket);
  },
};

function sanitizeEhloDomain(address: string): string {
  const domain = address.split("@")[1] ?? "jobpulse.app";
  const safe = domain.replace(/[^A-Za-z0-9.-]/g, "");
  return safe && safe.includes(".") ? safe : "jobpulse.app";
}

function extractAuthMechanisms(ehloLines: string[]): Set<string> {
  const mechanisms = new Set<string>();
  for (const line of ehloLines) {
    const match = line.match(/^\d{3}[ -]AUTH[= ](.+)$/i);
    if (!match) continue;
    for (const mech of match[1].toUpperCase().split(/\s+/)) {
      if (mech) mechanisms.add(mech);
    }
  }
  return mechanisms;
}

export async function sendSmtpEmail(env: SmtpEnv, input: SmtpSendInput): Promise<SmtpSendResult> {
  const server = parseSmtpServer(env.SMTP_SERVER, env.SMTP_PORT);
  const username = env.SMTP_USERNAME?.trim() ?? "";
  const password = env.SMTP_PASSWORD ?? "";
  const from = input.from ? parseMailbox(input.from) : resolveFromMailbox(env);

  if (!server || !username || !password || !from) {
    return {
      ok: false,
      code: "not_configured",
      error: "Email delivery is not configured yet.",
    };
  }

  if (/[\r\n\0]/.test(username) || /[\r\n\0]/.test(password)) {
    return {
      ok: false,
      code: "invalid_config",
      error: "Email server configuration is invalid.",
    };
  }

  const to = parseMailbox(input.to);
  if (!to) {
    return {
      ok: false,
      code: "invalid_recipient",
      error: "Provide a valid recipient email address.",
    };
  }

  const replyTo = input.replyTo ? parseMailbox(input.replyTo) : null;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ehloDomain = sanitizeEhloDomain(from.address);
  const messageId = `${randomHex(16)}@${ehloDomain}`;
  const transport = env.__SMTP_TRANSPORT ?? cloudflareTransport;

  let socket: SmtpSocket | null = null;

  try {
    try {
      socket = await transport.connect({
        host: server.host,
        port: server.port,
        tlsMode: server.tlsMode,
        timeoutMs,
      });
    } catch (err) {
      if (err instanceof SmtpProtocolError) throw err;
      throw new SmtpProtocolError("connect_failed", "Could not connect to the email server.");
    }

    const reader = new SmtpLineReader(socket, timeoutMs);
    const sendCmd = async (command: string) => {
      await withTimeout(socket!.write(encoder.encode(`${command}\r\n`)), timeoutMs, "write");
    };

    const greeting = await reader.readReply();
    if (greeting.code !== 220) {
      throw new SmtpProtocolError("connect_failed", "Email server did not accept the connection.");
    }

    await sendCmd(`EHLO ${ehloDomain}`);
    let ehlo = await reader.readReply();
    if (ehlo.code !== 250) {
      throw rejectedAt("ehlo", ehlo, "Email server rejected session setup.");
    }

    if (server.tlsMode === "starttls") {
      const supportsStartTls = ehlo.lines.some((line) => /^\d{3}[ -]STARTTLS\b/i.test(line));
      if (!supportsStartTls) {
        throw new SmtpProtocolError("tls_failed", "Email server does not support encrypted TLS.");
      }

      await sendCmd("STARTTLS");
      const tlsReply = await reader.readReply();
      if (tlsReply.code !== 220) {
        throw new SmtpProtocolError("tls_failed", "Could not negotiate encrypted email connection.");
      }

      try {
        socket = await withTimeout(socket.startTls(server.host), timeoutMs, "TLS handshake");
      } catch {
        throw new SmtpProtocolError("tls_failed", "Encrypted email handshake failed.");
      }
      reader.replaceSocket(socket);

      await sendCmd(`EHLO ${ehloDomain}`);
      ehlo = await reader.readReply();
      if (ehlo.code !== 250) {
        throw rejectedAt("ehlo_tls", ehlo, "Email server rejected encrypted session setup.");
      }
    }

    const authMechs = extractAuthMechanisms(ehlo.lines);
    if (authMechs.has("PLAIN") || authMechs.size === 0) {
      const plainToken = utf8ToBase64(`\0${username}\0${password}`);
      await sendCmd(`AUTH PLAIN ${plainToken}`);
      const authReply = await reader.readReply();
      if (authReply.code !== 235) {
        throw new SmtpProtocolError("auth_failed", "Email server rejected credentials.");
      }
    } else if (authMechs.has("LOGIN")) {
      await sendCmd("AUTH LOGIN");
      const userPrompt = await reader.readReply();
      if (userPrompt.code !== 334) {
        throw new SmtpProtocolError("auth_failed", "Email authentication could not start.");
      }
      await sendCmd(utf8ToBase64(username));
      const passPrompt = await reader.readReply();
      if (passPrompt.code !== 334) {
        throw new SmtpProtocolError("auth_failed", "Email server rejected username.");
      }
      await sendCmd(utf8ToBase64(password));
      const authReply = await reader.readReply();
      if (authReply.code !== 235) {
        throw new SmtpProtocolError("auth_failed", "Email server rejected credentials.");
      }
    } else {
      throw new SmtpProtocolError("auth_failed", "Email server requires an unsupported sign-in method.");
    }

    await sendCmd(`MAIL FROM:<${from.address}>`);
    const mailReply = await reader.readReply();
    if (mailReply.code !== 250) {
      throw rejectedAt("mail_from", mailReply, "Email sender address was rejected.");
    }

    await sendCmd(`RCPT TO:<${to.address}>`);
    const rcptReply = await reader.readReply();
    if (rcptReply.code !== 250 && rcptReply.code !== 251) {
      throw rejectedAt("rcpt_to", rcptReply, "Recipient email address was rejected.");
    }

    await sendCmd("DATA");
    const dataPrompt = await reader.readReply();
    if (dataPrompt.code !== 354) {
      throw rejectedAt("data", dataPrompt, "Email server declined message payload.");
    }

    const mime = buildMimeMessage({
      from,
      to,
      replyTo,
      subject: input.subject,
      html: input.html,
      text: input.text,
      messageId,
    });
    const payload = `${dotStuff(mime)}\r\n.\r\n`;
    await withTimeout(socket.write(encoder.encode(payload)), timeoutMs, "send");

    const acceptReply = await reader.readReply();
    if (acceptReply.code !== 250) {
      throw rejectedAt("message_data", acceptReply, "Email server did not accept the message.");
    }

    try {
      await sendCmd("QUIT");
    } catch {
      // Best effort
    }

    return { ok: true, messageId };
  } catch (err) {
    if (err instanceof SmtpProtocolError) {
      return { ok: false, code: err.code, error: err.message, stage: err.stage, smtpCode: err.smtpCode, serverMessage: err.serverMessage };
    }
    return { ok: false, code: "connect_failed", error: "Could not deliver email right now." };
  } finally {
    if (socket) {
      try {
        await socket.close();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
