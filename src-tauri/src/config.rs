use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

const CONFIG_FILENAME: &str = "user.config.json";

const ALL_REIMBURSEMENT_TYPES: &[&str] = &[
    "采购费", "通讯费", "团建费", "交通费", "差旅费",
    "招待费", "快递费", "服务费", "推广费", "其他", "其他A",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserConfig {
    #[serde(default)]
    pub name: String,
    #[serde(default = "default_reimbursement_types", rename = "reimbursementTypes")]
    pub reimbursement_types: Vec<String>,
    #[serde(default, rename = "deleteSourceAfterExport")]
    pub delete_source_after_export: bool,
    #[serde(default, rename = "onlyCatering")]
    pub only_catering: bool,
    #[serde(default, rename = "archiveDir")]
    pub archive_dir: Option<String>,
}

fn default_reimbursement_types() -> Vec<String> {
    ALL_REIMBURSEMENT_TYPES
        .iter()
        .map(|s| s.to_string())
        .collect()
}

impl Default for UserConfig {
    fn default() -> Self {
        Self {
            name: String::new(),
            reimbursement_types: default_reimbursement_types(),
            delete_source_after_export: false,
            only_catering: false,
            archive_dir: None,
        }
    }
}

fn get_config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {}", e))?;
    Ok(data_dir.join(CONFIG_FILENAME))
}

pub fn config_load(app: &tauri::AppHandle) -> Result<UserConfig, String> {
    let config_path = get_config_path(app)?;

    if !config_path.exists() {
        return Ok(UserConfig::default());
    }

    let content =
        fs::read_to_string(&config_path).map_err(|e| format!("读取配置文件失败: {}", e))?;

    let config: UserConfig =
        serde_json::from_str(&content).unwrap_or_default();

    Ok(config)
}

pub fn config_save(app: &tauri::AppHandle, config: &UserConfig) -> Result<(), String> {
    let config_path = get_config_path(app)?;

    if let Some(parent) = config_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败: {}", e))?;
    }

    let content =
        serde_json::to_string_pretty(config).map_err(|e| format!("序列化配置失败: {}", e))?;

    fs::write(&config_path, content).map_err(|e| format!("保存配置失败: {}", e))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_legacy_config_missing_new_flags() {
        // 老版本 config.json 没有 deleteSourceAfterExport / onlyCatering / archiveDir
        let json = r#"{"name":"张三","reimbursementTypes":["餐饮费"]}"#;
        let cfg: UserConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.name, "张三");
        assert_eq!(cfg.delete_source_after_export, false);
        assert_eq!(cfg.only_catering, false);
        assert_eq!(cfg.archive_dir, None);
    }

    #[test]
    fn test_new_config_with_all_flags() {
        let json = r#"{"name":"李四","reimbursementTypes":["餐饮费"],"deleteSourceAfterExport":true,"onlyCatering":true,"archiveDir":"/tmp/archive"}"#;
        let cfg: UserConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.delete_source_after_export, true);
        assert_eq!(cfg.only_catering, true);
        assert_eq!(cfg.archive_dir, Some("/tmp/archive".to_string()));
    }
}
