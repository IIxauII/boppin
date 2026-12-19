import type { Answer } from "../../src/http/http";
import type { Fetcher } from "../../src/lib/types";

export const TARGET = "https://upstream.example/thing";

export const JSON_READ = { label: "X", read: "json" } as const;

export const HEAD_READ = { label: "X", read: { until: "</head>", maxBytes: 1024 } };

export function answering(answer: () => Response | Promise<Response>): {
  fetch: Fetcher;
  requests: Array<{ readonly url: string; readonly init: RequestInit | undefined }>;
} {
  const requests: Array<{ readonly url: string; readonly init: RequestInit | undefined }> = [];
  return {
    requests,
    fetch: (url, init) => {
      requests.push({ url, init });
      return Promise.try(answer);
    },
  };
}

export function errorOf(answer: { readonly kind: Answer<unknown>["kind"]; readonly error?: unknown }): unknown {
  if (answer.kind !== "failed") throw new Error(`answered as ${answer.kind}, not as failed`);
  return answer.error;
}
