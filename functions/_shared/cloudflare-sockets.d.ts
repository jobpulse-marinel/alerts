declare module "cloudflare:sockets" {
  export interface CloudflareSocketAddress {
    hostname: string;
    port: number;
  }

  export interface CloudflareSocketOptions {
    secureTransport?: "on" | "off" | "starttls";
    allowHalfOpen?: boolean;
  }

  export interface CloudflareSocket {
    readonly readable: ReadableStream<Uint8Array>;
    readonly writable: WritableStream<Uint8Array>;
    readonly closed: Promise<void>;
    readonly opened: Promise<unknown>;
    close(): Promise<void>;
    startTls(options?: { expectedServerHostname?: string }): CloudflareSocket;
  }

  export function connect(
    address: string | CloudflareSocketAddress,
    options?: CloudflareSocketOptions,
  ): CloudflareSocket;
}
