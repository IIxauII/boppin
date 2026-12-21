export async function postText(to: string, text: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(to, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
    });
    return await response.text();
  } catch {
    return null;
  }
}
