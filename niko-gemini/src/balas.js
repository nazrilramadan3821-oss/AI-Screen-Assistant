export const CORS = {
  "Access-Control-Allow-Origin": "https://appassets.androidplatform.net",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
export const reply = (data, status = 200) => Response.json(data, { status, headers: CORS });
export const galat = (status, message, kode) => reply({ error: { message, status: kode } }, status);
