export default {
  async fetch(request, env) {
    const url    = new URL(request.url);
    const path   = url.pathname;
    const REPLIT = env.REPLIT_URL || "https://file-sharing-bot--shubham603015.replit.app";

    const cors = {
      "Access-Control-Allow-Origin":  "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    // Health check
    if (path === "/") {
      return new Response("Worker alive!", { headers: cors });
    }

    // Watch page - HTML player
    if (path === "/watch") {
      const fileUid = url.searchParams.get("file_uid");
      const uid     = url.searchParams.get("uid");

      if (!fileUid || !uid) {
        return new Response(blockedHTML(), {
          headers: { "Content-Type": "text/html" }, status: 403
        });
      }

      const verifyResp = await fetch(REPLIT + "/verify?uid=" + uid);
      const verifyData = await verifyResp.json();

      if (!verifyData.valid) {
        return new Response(blockedHTML(), {
          headers: { "Content-Type": "text/html" }, status: 403
        });
      }

      const fileResp = await fetch(REPLIT + "/file?uid=" + uid + "&file_uid=" + fileUid);
      if (!fileResp.ok) {
        return new Response("File not found.", { status: 404 });
      }

      const fd         = await fileResp.json();
      const streamUrl  = "/stream?file_uid=" + fileUid + "&uid=" + uid;
      const html       = playerHTML(fd.file_name, fd.file_type, streamUrl);

      return new Response(html, {
        headers: { "Content-Type": "text/html", ...cors }
      });
    }

    // Stream - proxy file from Telegram
    if (path === "/stream") {
      const fileUid = url.searchParams.get("file_uid");
      const uid     = url.searchParams.get("uid");

      if (!fileUid || !uid) {
        return new Response("Unauthorized", { status: 403 });
      }

      const verifyResp = await fetch(REPLIT + "/verify?uid=" + uid);
      const verifyData = await verifyResp.json();
      if (!verifyData.valid) {
        return new Response("Token expired.", { status: 403 });
      }

      const fileResp = await fetch(REPLIT + "/file?uid=" + uid + "&file_uid=" + fileUid);
      if (!fileResp.ok) {
        return new Response("File not found.", { status: 404 });
      }

      const fd = await fileResp.json();

      const tgFileResp = await fetch(
        "https://api.telegram.org/bot" + fd.bot_token + "/getFile?file_id=" + fd.file_id
      );
      const tgFileData = await tgFileResp.json();

      if (!tgFileData.ok) {
        return new Response("Could not fetch file.", { status: 500 });
      }

      const filePath = tgFileData.result.file_path;
      const tgUrl    = "https://api.telegram.org/file/bot" + fd.bot_token + "/" + filePath;

      const contentMap = {
        "photo":    "image/jpeg",
        "video":    "video/mp4",
        "audio":    "audio/mpeg",
        "voice":    "audio/ogg",
        "document": "application/octet-stream"
      };
      const ctype = contentMap[fd.file_type] || "application/octet-stream";

      const headers = {};
      if (request.headers.has("Range")) {
        headers["Range"] = request.headers.get("Range");
      }

      const tgStream = await fetch(tgUrl, { headers: headers });

      const respHeaders = {
        "Content-Type":        ctype,
        "Content-Disposition": "inline; filename=\"" + fd.file_name + "\"",
        "Accept-Ranges":       "bytes",
      };

      const contentLength = tgStream.headers.get("Content-Length");
      const contentRange  = tgStream.headers.get("Content-Range");
      if (contentLength) respHeaders["Content-Length"] = contentLength;
      if (contentRange)  respHeaders["Content-Range"]  = contentRange;

      Object.assign(respHeaders, cors);

      return new Response(tgStream.body, {
        status:  tgStream.status,
        headers: respHeaders
      });
    }

    return new Response("Not found.", { status: 404 });
  }
};

function playerHTML(fname, ftype, streamUrl) {
  var media = "";

  if (ftype === "video") {
    media = "<video controls autoplay playsinline style=\"width:100%;max-width:820px;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,0.8)\"><source src=\"" + streamUrl + "\" type=\"video/mp4\"></video>";
  } else if (ftype === "audio" || ftype === "voice") {
    media = "<div class=\"card\"><div style=\"font-size:56px;margin-bottom:12px\">&#127925;</div><p style=\"color:#e2e8f0;margin-bottom:16px\">" + fname + "</p><audio controls autoplay style=\"width:100%\"><source src=\"" + streamUrl + "\"></audio></div>";
  } else if (ftype === "photo") {
    media = "<img src=\"" + streamUrl + "\" style=\"max-width:100%;max-height:88vh;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,0.8)\">";
  } else {
    media = "<div class=\"card\"><div style=\"font-size:64px;margin-bottom:16px\">&#128196;</div><p style=\"color:#e2e8f0;margin-bottom:20px\">" + fname + "</p><a href=\"" + streamUrl + "\" download class=\"btn\">Download</a></div>";
  }

  return "<!DOCTYPE html><html><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + fname + "</title><style>*{margin:0;padding:0;box-sizing:border-box}body{background:#0a0a0f;color:#e2e8f0;font-family:-apple-system,sans-serif;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:18px}.badge{display:flex;align-items:center;gap:8px;background:#13131f;border:1px solid #1e1e30;color:#22c55e;padding:6px 18px;border-radius:999px;font-size:.78rem}.dot{width:7px;height:7px;background:#22c55e;border-radius:50%;animation:p 2s infinite}@keyframes p{0%,100%{opacity:1}50%{opacity:.25}}.card{background:#13131f;border:1px solid #1e1e30;border-radius:20px;padding:36px;text-align:center;width:100%;max-width:460px}.btn{display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:600}.footer{position:fixed;bottom:10px;font-size:.68rem;color:#1f2937}</style></head><body><div class=\"badge\"><span class=\"dot\"></span>Secure Stream</div>" + media + "<p style=\"font-size:.82rem;color:#4b5563\">" + fname + "</p><p class=\"footer\">Protected content</p></body></html>";
}

function blockedHTML() {
  return "<!DOCTYPE html><html><head><meta charset=\"UTF-8\"><style>body{background:#0a0a0f;color:#e2e8f0;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;flex-direction:column;gap:14px}h1{color:#ef4444}p{color:#6b7280;text-align:center;max-width:260px}</style></head><body><div style=\"font-size:60px\">&#128274;</div><h1>Access Denied</h1><p>Token missing or expired. Go back to Telegram and verify first.</p></body></html>";
}
