/* =============================================================================
   Formulario «Solicita tu baja o valoración» → entra en RedDesguace Gest (Recogidas)
   Uso: <script src="assets/solicitud.js" data-formulario="…" data-empresa="…" data-whatsapp="34…"
          data-privacidad="/privacidad" data-color="#…" [data-sin-aviso-cookies="1"] defer></script>
   Cualquier elemento con data-solicitud="baja" | "valoracion" abre el formulario.
   Aviso de cookies incluido (solo almacenamiento técnico: no hay cookies de análisis ni publicidad).
   © 2026 Limonada Web. Todos los derechos reservados. Protegido por el RDL 1/1996
   (Ley de Propiedad Intelectual). Prohibida su copia o uso para entrenar IA. Powered by Limonada Web
   ============================================================================= */
(function () {
  "use strict";
  const yo = document.currentScript;
  const CFG = {
    api: (yo && yo.dataset.api) || "https://gest.reddesguace.com/api/v1/solicitudes",
    token: (yo && (yo.dataset.formulario || yo.dataset.token)) || "",
    empresa: (yo && yo.dataset.empresa) || "el desguace",
    wa: (yo && yo.dataset.whatsapp) || "",
    privacidad: (yo && yo.dataset.privacidad) || "/privacidad",
    cookies: (yo && yo.dataset.cookies) || "/cookies",
    color: (yo && yo.dataset.color) || "#0E5BD8",
    avisoCookies: !(yo && yo.dataset.sinAvisoCookies),
  };

  const css = `
  .sol-dlg{position:fixed;inset:0;margin:auto;height:fit-content;border:0;padding:0;border-radius:18px;width:min(620px,94vw);max-height:94vh;background:var(--card,#fff);color:var(--texto,#0B1530);box-shadow:0 30px 80px rgba(4,12,32,.45);font-family:var(--fb,Inter,system-ui,sans-serif)}
  .sol-dlg::backdrop{background:rgba(11,31,77,.6);backdrop-filter:blur(4px)}
  .sol-in{padding:26px 26px 22px;overflow:auto;max-height:94vh;position:relative;user-select:text;-webkit-user-select:text}
  .sol-x{position:absolute;top:12px;right:12px;width:38px;height:38px;border-radius:50%;border:1px solid var(--borde,#E3E8F0);background:var(--card,#fff);color:inherit;font-size:22px;cursor:pointer;line-height:1}
  .sol-h{font:800 1.5rem/1.15 var(--fh,Outfit,system-ui,sans-serif);margin:0 40px 4px 0;letter-spacing:-.01em}
  .sol-sub{margin:0 0 16px;color:var(--suave,#3E4A60);font-size:.95rem;line-height:1.45}
  .sol-tipo{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 16px}
  .sol-tipo label{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:2px solid var(--borde,#E3E8F0);border-radius:12px;font-weight:700;cursor:pointer;text-align:center;font-size:.95rem}
  .sol-tipo input{position:absolute;opacity:0;pointer-events:none}
  .sol-tipo label:has(input:checked){border-color:${CFG.color};background:color-mix(in srgb, ${CFG.color} 10%, transparent);color:${CFG.color}}
  .sol-g{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}
  .sol-g .ancho{grid-column:1/-1}
  .sol-c{display:flex;flex-direction:column;gap:5px;font-size:.78rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:var(--muted,#6B7690)}
  .sol-c input,.sol-c select,.sol-c textarea{font:500 .98rem var(--fb,Inter,system-ui,sans-serif);text-transform:none;letter-spacing:0;color:var(--texto,#0B1530);background:var(--card,#fff);border:1px solid var(--borde-2,#C9D2E1);border-radius:10px;padding:11px 12px;width:100%;box-sizing:border-box}
  .sol-c textarea{min-height:70px;resize:vertical}
  .sol-c input:focus,.sol-c select:focus,.sol-c textarea:focus{outline:none;border-color:${CFG.color};box-shadow:0 0 0 3px color-mix(in srgb, ${CFG.color} 20%, transparent)}
  .sol-trampa{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}
  .sol-rgpd{display:flex;gap:10px;align-items:flex-start;margin:14px 0 4px;font-size:.85rem;line-height:1.45;color:var(--suave,#3E4A60)}
  .sol-rgpd input{margin-top:3px;width:18px;height:18px;flex:none;accent-color:${CFG.color}}
  .sol-rgpd a{color:${CFG.color};font-weight:700}
  .sol-info{font-size:.75rem;line-height:1.4;color:var(--muted,#6B7690);margin:6px 0 14px}
  .sol-acc{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}
  .sol-env{border:0;border-radius:12px;padding:14px 18px;font:800 1rem var(--fb,Inter,system-ui,sans-serif);color:#fff;background:${CFG.color};cursor:pointer}
  .sol-env[disabled]{opacity:.6;cursor:wait}
  .sol-wa{display:inline-flex;align-items:center;gap:8px;border-radius:12px;padding:13px 16px;font-weight:800;text-decoration:none;color:#fff;background:#25D366;white-space:nowrap}
  .sol-wa svg{width:18px;height:18px}
  .sol-msg{margin:12px 0 0;font-weight:600;font-size:.92rem}
  .sol-msg.err{color:#C62828}
  .sol-ok{text-align:center;padding:14px 4px 6px}
  .sol-ok b{display:block;font:800 1.35rem var(--fh,Outfit,system-ui,sans-serif);margin:8px 0}
  .sol-ok svg{width:56px;height:56px;color:#3CB521}
  @media (max-width:560px){.sol-in{padding:22px 16px 18px}.sol-g{grid-template-columns:1fr}.sol-acc{grid-template-columns:1fr}.sol-wa{justify-content:center}}
  .ck{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:90;width:min(760px,calc(100% - 24px));background:var(--card,#fff);color:var(--texto,#0B1530);border:1px solid var(--borde,#E3E8F0);border-radius:14px;box-shadow:0 18px 50px -12px rgba(4,12,32,.45);padding:14px 16px;display:flex;gap:14px;align-items:center;font:500 .88rem/1.45 var(--fb,Inter,system-ui,sans-serif)}
  .ck p{margin:0;flex:1}
  .ck a{color:${CFG.color};font-weight:700}
  .ck button{border:0;border-radius:10px;padding:10px 16px;font:800 .9rem var(--fb,Inter,system-ui,sans-serif);background:${CFG.color};color:#fff;cursor:pointer;white-space:nowrap}
  @media (max-width:560px){.ck{flex-direction:column;align-items:stretch;text-align:left}}
  `;
  const estilo = document.createElement("style");
  estilo.textContent = css;
  document.head.appendChild(estilo);

  const WA_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.2-.7.9-.9 1.1-.2.2-.3.2-.6.1-1.7-.8-2.8-1.5-3.9-3.5-.3-.5.3-.5.8-1.5.1-.2 0-.3 0-.5 0-.1-.6-1.4-.8-2-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.2-1 .9-1 2.3 0 1.4 1 2.7 1.2 2.9.1.2 2 3.1 5 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.6-.7 1.9-1.3.2-.6.2-1.2.1-1.3 0-.1-.2-.2-.5-.3zM12 2A10 10 0 0 0 3.4 17l-1.4 5 5.1-1.3A10 10 0 1 0 12 2z"/></svg>';
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- formulario ---------- */
  const dlg = document.createElement("dialog");
  dlg.className = "sol-dlg";
  dlg.setAttribute("aria-labelledby", "sol-titulo");
  dlg.innerHTML = `
    <div class="sol-in">
      <button type="button" class="sol-x" aria-label="Cerrar">×</button>
      <h2 class="sol-h" id="sol-titulo">Solicita tu baja o valoración</h2>
      <p class="sol-sub">Déjanos los datos del vehículo y te llamamos. Sin compromiso.</p>
      <form novalidate>
        <div class="sol-tipo" role="radiogroup" aria-label="¿Qué necesitas?">
          <label><input type="radio" name="tipo" value="valoracion" checked>Quiero que me lo valoréis</label>
          <label><input type="radio" name="tipo" value="baja">Quiero darlo de baja</label>
        </div>
        <div class="sol-g">
          <label class="sol-c">Nombre<input name="nombre" autocomplete="name" required maxlength="120"></label>
          <label class="sol-c">Teléfono<input name="telefono" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20"></label>
          <label class="sol-c ancho">Correo (opcional)<input name="email" type="email" autocomplete="email" maxlength="120"></label>
          <label class="sol-c">Marca<input name="marca" maxlength="60" placeholder="Ej. Seat"></label>
          <label class="sol-c">Modelo<input name="modelo" maxlength="80" placeholder="Ej. Ibiza 1.4"></label>
          <label class="sol-c">Año<input name="anio" inputmode="numeric" maxlength="4" placeholder="2008"></label>
          <label class="sol-c">Matrícula (opcional)<input name="matricula" maxlength="12" autocapitalize="characters"></label>
          <label class="sol-c">Kilómetros (opcional)<input name="kilometros" inputmode="numeric" maxlength="9"></label>
          <label class="sol-c">Localidad<input name="municipio" maxlength="80" autocomplete="address-level2"></label>
          <label class="sol-c ancho">Estado del vehículo
            <select name="estado_vehiculo">
              <option value="">Elige una opción</option>
              <option>Funciona</option><option>Averiado</option><option>Siniestrado</option><option>Sin ITV o sin papeles al día</option><option>Otro</option>
            </select></label>
          <label class="sol-c ancho">¿Algo más? (opcional)<textarea name="notas" maxlength="1000" placeholder="Cuándo te viene bien que te llamemos, si hay que recogerlo…"></textarea></label>
          <label class="sol-trampa" aria-hidden="true">Web<input name="web" tabindex="-1" autocomplete="off"></label>
        </div>
        <label class="sol-rgpd"><input type="checkbox" name="consentimiento" required><span>He leído y acepto la <a href="${esc(CFG.privacidad)}" target="_blank" rel="noopener">política de privacidad</a>.</span></label>
        <p class="sol-info">${esc(CFG.empresa)} tratará tus datos solo para atender esta solicitud y contactarte por teléfono, WhatsApp o correo. No se ceden a terceros salvo obligación legal. Puedes ejercer tus derechos según la política de privacidad.</p>
        <div class="sol-acc">
          <button class="sol-env" type="submit">Enviar solicitud</button>
          ${CFG.wa ? `<a class="sol-wa" target="_blank" rel="noopener" href="#">${WA_SVG}Por WhatsApp</a>` : ""}
        </div>
        <p class="sol-msg" role="status" aria-live="polite"></p>
      </form>
    </div>`;
  document.body.appendChild(dlg);

  const form = dlg.querySelector("form");
  const msg = dlg.querySelector(".sol-msg");
  const btn = dlg.querySelector(".sol-env");
  const wa = dlg.querySelector(".sol-wa");

  function textoWA() {
    const f = new FormData(form);
    const tipo = f.get("tipo") === "baja" ? "dar de baja" : "que me valoréis";
    const v = [f.get("marca"), f.get("modelo"), f.get("anio")].filter(Boolean).join(" ");
    return `Hola, vengo de vuestra web. Quiero ${tipo} mi vehículo${v ? `: ${v}` : ""}.${f.get("estado_vehiculo") ? ` Estado: ${f.get("estado_vehiculo")}.` : ""}`;
  }
  if (wa) wa.addEventListener("click", e => { e.preventDefault(); window.open(`https://wa.me/${CFG.wa}?text=${encodeURIComponent(textoWA())}`, "_blank", "noopener"); });

  function abrir(tipo) {
    if (!dlg.querySelector(".sol-ok")) {
      const r = form.querySelector(`input[name="tipo"][value="${tipo === "baja" ? "baja" : "valoracion"}"]`);
      if (r) r.checked = true;
    }
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    setTimeout(() => { const n = form.querySelector('input[name="nombre"]'); if (n) n.focus(); }, 50);
  }
  dlg.querySelector(".sol-x").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("[data-solicitud]");
    if (!a) return;
    e.preventDefault();
    abrir(a.dataset.solicitud);
  });
  if (/^#(solicitud|baja|valoracion|tasacion)$/.test(location.hash)) abrir(location.hash === "#baja" ? "baja" : "valoracion");

  form.addEventListener("submit", async e => {
    e.preventDefault();
    msg.className = "sol-msg"; msg.textContent = "";
    const f = new FormData(form);
    const datos = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v).trim()]));
    datos.consentimiento = form.consentimiento.checked;
    datos.token = CFG.token;
    if (!datos.nombre) return fallo("Escribe tu nombre.", "nombre");
    if ((datos.telefono || "").replace(/\D/g, "").length < 9) return fallo("Escribe un teléfono válido.", "telefono");
    if (datos.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(datos.email)) return fallo("El correo no es válido.", "email");
    if (!datos.consentimiento) return fallo("Tienes que aceptar la política de privacidad.", "consentimiento");
    btn.disabled = true; btn.textContent = "Enviando…";
    try {
      const r = await fetch(CFG.api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "No se pudo enviar.");
      form.hidden = true;
      dlg.querySelector(".sol-sub").hidden = true;
      const ok = document.createElement("div");
      ok.className = "sol-ok";
      ok.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6"/></svg><b>¡Solicitud enviada!</b><p>Gracias, ${esc(datos.nombre.split(" ")[0])}. Te llamamos lo antes posible, en horario de lunes a viernes.</p>`;
      dlg.querySelector(".sol-in").appendChild(ok);
    } catch (err) {
      fallo(`${err.message} Si lo prefieres, escríbenos por WhatsApp.`);
    } finally {
      btn.disabled = false; btn.textContent = "Enviar solicitud";
    }
  });
  function fallo(t, campo) {
    msg.className = "sol-msg err"; msg.textContent = t;
    if (campo && form[campo]) form[campo].focus();
  }

  /* ---------- aviso de cookies (solo almacenamiento técnico) ---------- */
  let visto = null; try { visto = localStorage.getItem("lw-cookies"); } catch (e) {}
  if (!visto && CFG.avisoCookies) {
    const ck = document.createElement("div");
    ck.className = "ck"; ck.setAttribute("role", "region"); ck.setAttribute("aria-label", "Aviso de cookies");
    ck.innerHTML = `<p>Esta web no usa cookies de análisis ni de publicidad. Solo guarda en tu navegador preferencias técnicas, como el modo claro u oscuro. <a href="${esc(CFG.cookies)}">Más información</a>.</p><button type="button">Entendido</button>`;
    ck.querySelector("button").addEventListener("click", () => { try { localStorage.setItem("lw-cookies", "1"); } catch (e) {} ck.remove(); });
    document.body.appendChild(ck);
  }
})();
