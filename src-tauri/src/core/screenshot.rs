use serde::Serialize;
use std::{collections::HashMap, sync::Mutex};
use tauri::{State, ipc::Response};

#[cfg(target_os = "windows")]
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[cfg(target_os = "windows")]
use xcap::Monitor;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenCapture {
    id: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale_factor: f32,
    is_primary: bool,
    capture_duration_ms: u64,
    encode_duration_ms: u64,
}

#[derive(Default)]
pub struct ScreenCaptureState {
    frames: Mutex<HashMap<String, Vec<u8>>>,
}

#[cfg(target_os = "windows")]
type CapturedFrames = (Vec<ScreenCapture>, Vec<(String, Vec<u8>)>);

#[cfg(target_os = "windows")]
fn capture_monitors(monitors: &[Monitor]) -> Result<CapturedFrames, String> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let mut captures = Vec::with_capacity(monitors.len());
    let mut frames = Vec::with_capacity(monitors.len());

    for monitor in monitors {
        let monitor_id = monitor.id().map_err(|error| error.to_string())?;
        let capture_started = Instant::now();
        let image = monitor.capture_image().map_err(|error| error.to_string())?;
        let capture_duration_ms = capture_started.elapsed().as_millis() as u64;
        let id = format!("{timestamp}-{monitor_id}");
        let width = image.width();
        let height = image.height();
        let encode_started = Instant::now();
        let encoded =
            qoi::encode_to_vec(image.as_raw(), width, height).map_err(|error| error.to_string())?;
        let encode_duration_ms = encode_started.elapsed().as_millis() as u64;

        captures.push(ScreenCapture {
            id: id.clone(),
            x: monitor.x().map_err(|error| error.to_string())?,
            y: monitor.y().map_err(|error| error.to_string())?,
            width,
            height,
            scale_factor: monitor.scale_factor().map_err(|error| error.to_string())?,
            is_primary: monitor.is_primary().unwrap_or(false),
            capture_duration_ms,
            encode_duration_ms,
        });
        frames.push((id, encoded));
    }

    Ok((captures, frames))
}

#[cfg(target_os = "windows")]
fn capture_screens_blocking() -> Result<CapturedFrames, String> {
    capture_monitors(&Monitor::all().map_err(|error| error.to_string())?)
}

#[tauri::command]
pub async fn capture_screens(
    state: State<'_, ScreenCaptureState>,
) -> Result<Vec<ScreenCapture>, String> {
    #[cfg(target_os = "windows")]
    {
        let (captures, frames) = tauri::async_runtime::spawn_blocking(capture_screens_blocking)
            .await
            .map_err(|error| error.to_string())??;
        let mut stored_frames = state.frames.lock().map_err(|error| error.to_string())?;
        stored_frames.clear();
        stored_frames.extend(frames);
        return Ok(captures);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = state;
        Err("Screen capture is currently supported on Windows only".to_string())
    }
}

#[tauri::command]
pub fn get_screen_capture(
    id: String,
    state: State<'_, ScreenCaptureState>,
) -> Result<Response, String> {
    let frame = state
        .frames
        .lock()
        .map_err(|error| error.to_string())?
        .remove(&id)
        .ok_or_else(|| "Screen capture frame is no longer available".to_string())?;

    Ok(Response::new(frame))
}

#[tauri::command]
pub fn release_screen_captures(state: State<'_, ScreenCaptureState>) -> Result<(), String> {
    state
        .frames
        .lock()
        .map_err(|error| error.to_string())?
        .clear();
    Ok(())
}
