export type FetchJsonWithTimeoutOptions = RequestInit & {
  fetchImplementation?: typeof fetch;
  timeoutMs?: number;
  timeoutMessage?: string;
};

export class FetchJsonTimeoutError extends Error {}

export class FetchJsonParseError extends Error {
  constructor(readonly response: Response) {
    super("服务器没有返回可读取的 JSON。");
  }
}

export async function fetchJsonWithTimeout<TPayload = unknown>(
  input: RequestInfo | URL,
  options: FetchJsonWithTimeoutOptions = {},
) {
  const {
    fetchImplementation = fetch,
    timeoutMs = 45_000,
    timeoutMessage = "请求等待超时，请稍后重试。",
    signal,
    ...requestInit
  } = options;
  const controller = new AbortController();
  let didTimeout = false;

  const timeoutId = globalThis.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);
  const abortFromParent = () => controller.abort(signal?.reason);

  if (signal?.aborted) {
    abortFromParent();
  } else {
    signal?.addEventListener("abort", abortFromParent, { once: true });
  }

  try {
    const response = await fetchImplementation(input, {
      ...requestInit,
      signal: controller.signal,
    });
    const payload = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) throw new FetchJsonParseError(response);
      throw error;
    }) as TPayload;

    return { response, payload };
  } catch (error) {
    if (didTimeout) {
      throw new FetchJsonTimeoutError(timeoutMessage);
    }

    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abortFromParent);
  }
}
