// Foto de perfil del número de WhatsApp (API de Meta): ver la actual y cambiarla desde el CRM.
// Meta pide subir la imagen con la carga reanudable de la app (/{app}/uploads) y luego pasar el "handle" al perfil del número.
module.exports = ({ GRAPH, fetchImpl = fetch }) => {
  const errOf = (j, r) => (j.error && (j.error.error_user_msg || j.error.message)) || "Meta respondió " + r.status;
  async function call(url, opts = {}) {
    const r = await fetchImpl(url, opts);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(errOf(j, r));
    return j;
  }
  const auth = token => ({ Authorization: "Bearer " + token });
  // Foto actual (enlace temporal de Meta) y datos públicos del perfil
  async function ver({ token, phoneId }) {
    const j = await call(`${GRAPH}/${phoneId}/whatsapp_business_profile?fields=profile_picture_url,about,description`, { headers: auth(token) });
    const p = (j.data || [])[0] || {};
    return { foto: p.profile_picture_url || "", about: p.about || "" };
  }
  async function cambiar({ token, phoneId, buf, mime }) {
    if (!/^image\/(jpeg|png)$/.test(mime)) throw new Error("La foto debe ser JPG o PNG.");
    if (!buf || !buf.length || buf.length > 5 * 1024 * 1024) throw new Error("La foto debe pesar menos de 5 MB.");
    const app = await call(`${GRAPH}/app`, { headers: auth(token) }); // la app de Meta dueña del token
    if (!app.id) throw new Error("No se pudo saber cuál es la app de Meta del token.");
    const up = await call(`${GRAPH}/${app.id}/uploads?file_name=perfil.${mime === "image/png" ? "png" : "jpg"}&file_length=${buf.length}&file_type=${encodeURIComponent(mime)}`,
      { method: "POST", headers: auth(token) });
    const sent = await call(`${GRAPH}/${up.id}`, { method: "POST", headers: { Authorization: "OAuth " + token, file_offset: "0", "Content-Type": "application/octet-stream" }, body: buf });
    if (!sent.h) throw new Error("Meta no devolvió la imagen subida.");
    await call(`${GRAPH}/${phoneId}/whatsapp_business_profile`, { method: "POST", headers: { ...auth(token), "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", profile_picture_handle: sent.h }) });
    return ver({ token, phoneId }).catch(() => ({ foto: "" }));
  }
  return { ver, cambiar };
};
