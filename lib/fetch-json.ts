export type JsonResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** POST to one of our API routes; errors come back as { error } with a message for the user. */
export async function postJson<T>(url: string, body?: unknown): Promise<JsonResult<T>> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return { ok: false, error: data?.error ?? `Ошибка ${response.status}` };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Нет связи с сервером. Проверь интернет и попробуй ещё раз." };
  }
}
