export function getHealth(env) {
  return { ok: true, storage: Boolean(env.BLOB_READ_WRITE_TOKEN) };
}

export default {
  fetch(request) {
    if (request.method !== "GET") {
      return Response.json(
        { error: "Метод не поддерживается. Используйте GET." },
        { status: 405, headers: { Allow: "GET" } }
      );
    }
    return Response.json(getHealth(process.env), { headers: { "Cache-Control": "no-store" } });
  },
};
