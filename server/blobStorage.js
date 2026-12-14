import { get, put } from "@vercel/blob";

function blobPath(code) {
  return `tasks/${code}.json`;
}

export const blobStorage = {
  async read(code) {
    const result = await get(blobPath(code), { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return null;
    return new Response(result.stream).json();
  },

  async write(code, data) {
    await put(blobPath(code), JSON.stringify(data), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  },
};
