// import { createApp } from "../app/app";
// import { getTunnelUrl } from "../modules/pair/getURL";
// import { env } from "../config/env";
// import { generatePairingToken, isPairingOpen, listDevices, QrPlayload } from "../../../shared/src";
// import QRCode from "qrcode";

// const PORT = 4000;
// const app = createApp();

// let ready = false;                       // true once startup finished
// let startupError: string | null = null;  // set if startup fails
// let pairingOpen: Boolean = false;
// let QRCodeData: string | null = null;
// let devices = "";

// // Device names come from the app, so escape them before putting them in HTML.
// const esc = (s: string) =>
//   s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// const page = (title: string, body: string) =>
//   `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" />
//    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//    <title>Mainframe - ${title}</title></head><body>${body}</body></html>`;

// app.get("/", (_req, res) => {
//   if (startupError) {
//     return res.status(500).send(page("Error", `<h2>Setup failed</h2><pre>${esc(startupError)}</pre>`));
//   }
//   if (!ready) {
//     return res.status(503).send(page("Initializing",
//       `<h2>Initializing MainFrame...</h2><p>Waiting for the Cloudflare Tunnel to become available.</p>`));
//   }
//   if (!pairingOpen) {
//     return res.send(page("Paired",
//       `<h2>Pairing Closed</h2><p>Unpair from the app to pair again.</p>${devices}`));
//   }
//   res.send(page("Pair Device", `
//     <main>
//       <h1>Mainframe</h1>
//       <p>● Tunnel active</p>
//       <img src="${QRCodeData}" alt="MainFrame pairing QR code" />
//       <p>Scan this QR code using your Flutter application.</p>
//     </main>`));
// });

// // Express listens on all interfaces by default, which Docker port-mapping needs.
// app.listen(PORT, async () => {
//   console.log(`Mainframe setup running on port ${PORT}`);

//   try {
//     console.log("Here")
//     pairingOpen = await isPairingOpen(); // await is harmless if it's sync
//     console.log(pairingOpen)
//     const deviceList = await listDevices();
//     devices = `<ul>${deviceList.map((d) => `<li>${esc(d.name)} | ${esc(d.platform ?? "")}</li>`).join("")}</ul>`;

//     // Only mint a token when pairing is actually open, so closed state leaves no stale tokens.
//     if (pairingOpen) {
//       const tunnelURL = `${await getTunnelUrl(env.TUNNEL_METRICS_URL)}/api/v1`;
//       const pairingToken = await generatePairingToken();

//       const payload: QrPlayload = {
//         url: tunnelURL,
//         token: pairingToken.token,
//         serverId: pairingToken.serverId ?? "",
//       };

//       QRCodeData = await QRCode.toDataURL(JSON.stringify(payload), {
//         width: 400, margin: 2, errorCorrectionLevel: "M",
//       });
//     }

//     ready = true;
//     // Skipped in Docker (OPEN_BROWSER=false); `open` is imported lazily so it never loads there.
//     if (process.env.OPEN_BROWSER !== "false") {
//       const { default: open } = await import("open");
//       await open(`http://localhost:${PORT}/`).catch(() => {});
//       console.log("MainFrame pairing page opened in your browser.");
//     } else {
//       console.log(`Pairing page ready: http://localhost:${PORT}/`);
//     }
//   } catch (e) {
//     startupError = e instanceof Error ? e.message : String(e);
//     console.error("Setup startup failed:", e);
//   }
// });

import { createApp } from "../app/app";
import { getTunnelUrl } from "../modules/pair/getURL";
import { env } from "../config/env";
import { generatePairingToken, isPairingOpen, listDevices, QrPlayload } from "../../../shared/src";
import QRCode from "qrcode";
import open from "open";
import { networkInterfaces } from "node:os";

const PORT = 4000;

const app = createApp();
let pairingOpen : Boolean = false;
let error: string | null = null;
let devices = "";
let tunnUrl = "";
let pToken : string = "";
let QRCodeData: string | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const page = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title></head><body>${body}</body></html>`;

app.get("/", (_req, res) => {
  if (error) {
    return res.status(500).send(page("Mainframe - Error", `<h2>Setup failed</h2><pre>${error}</pre>`));
  }

  // Already paired: show devices
  if (!pairingOpen) {
    return res.send(page("Mainframe Paired to Device", `<h2>Paired devices</h2>${devices}`));
  }

  // Pairing open, but QR not ready yet
  if (!QRCodeData) {
    return res.status(503).send(
      page("Mainframe - Initializing",
        `<h2>Initializing MainFrame...</h2><p>Waiting for the Cloudflare Tunnel...</p>
         <script>setTimeout(() => location.reload(), 2000)</script>`)
    );
  }

  res.send(page("Mainframe - Pair Device", `
    <main>
      <h1>Mainframe</h1>
      <p class="status">● Tunnel active</p>
      <img src="${QRCodeData}" alt="MainFrame pairing QR code" />
      <p> ${tunnUrl} </p>
      <p> ${pToken} </p>
      <p>Scan this QR code using your Flutter application.</p>
    </main>`));
});

async function getTunnelUrlWithRetry(retries = 30, delayMs = 1000): Promise<string> {
  let lastErr: unknown;
  for (let i = 1; i <= retries; i++) {
    try {
      const url = await getTunnelUrl(env.TUNNEL_METRICS_URL);
      if (url) return url;
    } catch (e) {
      lastErr = e;
    }
    console.log(`Waiting for tunnel URL (${i}/${retries})...`);
    await sleep(delayMs);
  }
  throw new Error(`Tunnel URL unavailable: ${lastErr instanceof Error ? lastErr.message : lastErr}`);
}

function getLocalIPs(): string[] {
  const nets = networkInterfaces();
  const results: string[] = [];

  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      // Skip loopback (127.0.0.1) and IPv6 addresses
      if (net.family === 'IPv4' && !net.internal) {
        results.push(net.address);
      }
    }
  }

  return results;
}

async function init() {
  try {
    pairingOpen = await isPairingOpen(); // await is harmless if it's sync

    if (!pairingOpen) {
      const deviceList = await listDevices();
      devices = `<ul>${deviceList.map((e) => `<li>${e.name} | ${e.platform}</li>`).join("")}</ul>`;
    } else {
      const tunnelURL = `${await getTunnelUrlWithRetry()}/api`;
      // const tunnelURL = `${getLocalIPs()[0]}:${PORT}`;
      const pairingToken = await generatePairingToken();
      tunnUrl = tunnelURL;
      pToken = pairingToken.token;

      const payload: QrPlayload = {
        url: tunnelURL,
        token: pairingToken.token,
        serverId: pairingToken.serverId ?? "",
      };

      QRCodeData = await QRCode.toDataURL(JSON.stringify(payload), {
        width: 400,
        margin: 2,
        errorCorrectionLevel: "M",
      });
    }

    await open(`http://localhost:${PORT}/`);
    console.log("MainFrame pairing page opened in your browser.");
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error("Setup init failed:", e);
  }
}

app.listen(PORT, () => {
  console.log(`Mainframe setup running on port ${PORT} (DEVELOPMENT)`);
  void init();
});