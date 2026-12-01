mod allocate;
mod config;
mod ocr;
mod zip_export;

use allocate::{allocate, AllocateParams, AllocateResult};
use config::{config_load, config_save, UserConfig};
use ocr::OcrResult;
use zip_export::{export_zip, export_foreign_zip, ExportParams, ForeignExportParams, ExportResult};

use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::Manager;
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

#[derive(Debug, Serialize, Deserialize)]
struct CommandResult<T: Serialize> {
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

impl<T: Serialize> CommandResult<T> {
    fn ok(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
        }
    }

    fn err(msg: impl Into<String>) -> Self {
        Self {
            success: false,
            data: None,
            error: Some(msg.into()),
        }
    }
}

#[derive(Debug, Serialize)]
struct FailedFile {
    #[serde(rename = "filePath")]
    file_path: String,
    #[serde(rename = "fileName")]
    file_name: String,
    reason: String,
}

#[derive(Debug, Serialize)]
struct DeleteResult {
    deleted: usize,
    failed: Vec<FailedFile>,
}

#[tauri::command]
async fn cmd_select_files(app: tauri::AppHandle) -> Vec<String> {
    use tauri_plugin_dialog::DialogExt;

    let files = app
        .dialog()
        .file()
        .add_filter("PDF 文件", &["pdf"])
        .blocking_pick_files();

    match files {
        Some(paths) => paths
            .iter()
            .filter_map(|p| p.as_path().and_then(|path| path.to_str().map(|s| s.to_string())))
            .collect(),
        None => vec![],
    }
}

#[tauri::command]
async fn cmd_select_directory(app: tauri::AppHandle) -> Option<String> {
    use tauri_plugin_dialog::DialogExt;

    let dir = app.dialog().file().blocking_pick_folder();
    dir.and_then(|p| p.into_path().ok()).and_then(|path| path.to_str().map(|s| s.to_string()))
}

#[tauri::command]
async fn cmd_open_file(file_path: String) -> CommandResult<()> {
    match open::that(&file_path) {
        Ok(_) => CommandResult::ok(()),
        Err(e) => CommandResult::err(format!("打开文件失败: {}", e)),
    }
}

#[tauri::command]
async fn cmd_allocate(params: AllocateParams) -> CommandResult<AllocateResult> {
    match allocate(params) {
        Ok(result) => CommandResult::ok(result),
        Err(e) => CommandResult::err(e),
    }
}

#[tauri::command]
async fn cmd_export_zip(params: ExportParams) -> CommandResult<ExportResult> {
    match export_zip(params).await {
        Ok(result) => CommandResult::ok(result),
        Err(e) => CommandResult::err(e),
    }
}

#[tauri::command]
async fn cmd_export_foreign_zip(params: ForeignExportParams) -> CommandResult<ExportResult> {
    match export_foreign_zip(params).await {
        Ok(result) => CommandResult::ok(result),
        Err(e) => CommandResult::err(e),
    }
}

#[tauri::command]
async fn cmd_config_load(app: tauri::AppHandle) -> CommandResult<UserConfig> {
    match config_load(&app) {
        Ok(config) => CommandResult::ok(config),
        Err(e) => CommandResult::err(e),
    }
}

#[tauri::command]
async fn cmd_config_save(app: tauri::AppHandle, config: UserConfig) -> CommandResult<()> {
    match config_save(&app, &config) {
        Ok(_) => CommandResult::ok(()),
        Err(e) => CommandResult::err(e),
    }
}

#[derive(Debug, Deserialize)]
struct MoveFilesParams {
    #[serde(rename = "filePaths")]
    file_paths: Vec<String>,
    #[serde(rename = "archiveDir")]
    archive_dir: String,
}

#[derive(Debug, Serialize)]
struct MoveFilesResult {
    moved: usize,
    failed: Vec<FailedFile>,
}

#[tauri::command]
async fn cmd_move_files(params: MoveFilesParams) -> CommandResult<MoveFilesResult> {
    let archive_dir = std::path::Path::new(&params.archive_dir);
    if !archive_dir.exists() {
        if let Err(e) = std::fs::create_dir_all(archive_dir) {
            return CommandResult::err(format!("创建归档目录失败: {}", e));
        }
    }

    let mut moved = 0usize;
    let mut failed = Vec::new();
    for path in &params.file_paths {
        let src = std::path::Path::new(path);
        let file_name = src
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| path.clone());

        let dest = archive_dir.join(&file_name);
        // 如果目标已存在，添加数字后缀
        let dest = if dest.exists() {
            let stem = src.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| file_name.clone());
            let ext = src.extension().map(|e| e.to_string_lossy().to_string()).unwrap_or_default();
            let ext_dot = if ext.is_empty() { String::new() } else { format!(".{}", ext) };
            let mut counter = 1u32;
            loop {
                let candidate = archive_dir.join(format!("{}({}){}", stem, counter, ext_dot));
                if !candidate.exists() {
                    break candidate;
                }
                counter += 1;
            }
        } else {
            dest
        };

        match std::fs::rename(src, &dest) {
            Ok(_) => moved += 1,
            Err(e) => {
                failed.push(FailedFile {
                    file_path: path.clone(),
                    file_name,
                    reason: e.to_string(),
                });
            }
        }
    }
    CommandResult::ok(MoveFilesResult { moved, failed })
}

#[tauri::command]
async fn cmd_delete_files(file_paths: Vec<String>) -> CommandResult<DeleteResult> {
    let mut deleted = 0usize;
    let mut failed = Vec::new();
    for path in file_paths {
        match std::fs::remove_file(&path) {
            Ok(_) => deleted += 1,
            Err(e) => {
                let file_name = std::path::Path::new(&path)
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| path.clone());
                failed.push(FailedFile {
                    file_path: path.clone(),
                    file_name,
                    reason: e.to_string(),
                });
            }
        }
    }
    CommandResult::ok(DeleteResult { deleted, failed })
}

#[tauri::command]
async fn cmd_ocr_recognize(
    state: tauri::State<'_, ocr::OcrState>,
    file_path: String,
) -> Result<CommandResult<OcrResult>, String> {
    match state.recognize(&file_path).await {
        Ok(result) => Ok(CommandResult::ok(result)),
        Err(e) => Ok(CommandResult::err(e)),
    }
}

async fn find_update(app: &tauri::AppHandle) -> Result<Option<Update>, String> {
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| match error {
            UpdaterError::EmptyEndpoints => "当前构建未配置在线更新".into(),
            _ => error.to_string(),
        })?;
    updater.check().await.map_err(|error| error.to_string())
}

#[tauri::command]
async fn cmd_check_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    Ok(find_update(&app).await?.map(|update| update.version))
}

#[tauri::command]
async fn cmd_install_update(app: tauri::AppHandle, version: String) -> Result<(), String> {
    let lock = app.state::<tokio::sync::Mutex<()>>();
    let _installing = lock.try_lock().map_err(|_| "更新正在进行")?;
    let mut update = find_update(&app)
        .await?
        .filter(|update| update.version == version)
        .ok_or("可用版本已变更，请重新检查更新")?;
    update.timeout = Some(Duration::from_secs(300));
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|error| error.to_string())?;

    // Windows cannot replace the bundled OCR executable while it is running.
    let ocr = app.state::<ocr::OcrState>();
    ocr.stop_service().await;
    if let Err(error) = update.install(bytes) {
        ocr.start_service(&app).await;
        return Err(error.to_string());
    }
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(ocr::OcrState::new())
        .manage(tokio::sync::Mutex::new(()))
        .setup(|app| {
            let state = app.state::<ocr::OcrState>();
            let app_handle = app.handle().clone();
            let state_inner = state.inner().clone();
            tauri::async_runtime::spawn(async move {
                state_inner.start_service(&app_handle).await;
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cmd_select_files,
            cmd_select_directory,
            cmd_open_file,
            cmd_allocate,
            cmd_export_zip,
            cmd_export_foreign_zip,
            cmd_config_load,
            cmd_config_save,
            cmd_check_update,
            cmd_install_update,
            cmd_delete_files,
            cmd_move_files,
            cmd_ocr_recognize,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                let state = app.state::<ocr::OcrState>();
                let state_inner = state.inner().clone();
                tauri::async_runtime::block_on(async move {
                    state_inner.stop_service().await;
                });
            }
        });
}
