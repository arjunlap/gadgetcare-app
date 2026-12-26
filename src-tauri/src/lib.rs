use serde::Serialize;
use std::time::Duration;

/* ============================================================
   Jembatan HTTP native (v0.1.5) — mode full online.
   Semua permintaan ke server web GadgetCare (mis. gadgetcare.vercel.app)
   dikirim lewat reqwest (HTTP client Rust), bukan fetch webview:

   - Tidak terkena batasan CORS webview (server tidak perlu diubah).
   - Cookie sesi server (Set-Cookie) dibaca dari header respons dan
     dikembalikan ke frontend, yang menyimpannya lalu menempelkannya
     kembali pada setiap permintaan berikutnya (header Cookie).
   - Berjalan sama di Windows, macOS, Linux, dan Android.
   ============================================================ */

#[derive(Serialize)]
pub struct BridgeResponse {
    pub status: u16,
    pub body: String,
    pub set_cookies: Vec<String>,
}

pub struct HttpBridge {
    client: reqwest::Client,
}

#[tauri::command]
async fn api_fetch(
    bridge: tauri::State<'_, HttpBridge>,
    method: String,
    url: String,
    body: Option<String>,
    cookie: Option<String>,
) -> Result<BridgeResponse, String> {
    let verb = reqwest::Method::from_bytes(method.to_uppercase().as_bytes())
        .map_err(|e| format!("invalid method: {e}"))?;

    let mut req = bridge
        .client
        .request(verb, &url)
        .header("Accept", "application/json, text/plain, */*");

    if let Some(b) = body {
        if !b.is_empty() {
            req = req.header("Content-Type", "application/json").body(b);
        }
    }
    if let Some(c) = cookie {
        if !c.is_empty() {
            req = req.header("Cookie", c);
        }
    }

    let resp = req.send().await.map_err(|e| {
        if e.is_timeout() {
            "timeout: server tidak merespons dalam batas waktu".to_string()
        } else {
            format!("network: {e}")
        }
    })?;

    let status = resp.status().as_u16();
    let set_cookies: Vec<String> = resp
        .headers()
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok().map(|s| s.to_string()))
        .collect();
    let body = resp.text().await.map_err(|e| format!("read: {e}"))?;

    Ok(BridgeResponse {
        status,
        body,
        set_cookies,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = reqwest::Client::builder()
        .user_agent("GadgetCareNative/0.1.5 (Tauri v2)")
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(45))
        .build()
        .expect("failed to build HTTP client");

    tauri::Builder::default()
        .manage(HttpBridge { client })
        .invoke_handler(tauri::generate_handler![api_fetch])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
