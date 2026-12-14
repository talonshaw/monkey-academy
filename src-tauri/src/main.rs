// release 下不弹控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        // 前端「退出游戏」走 plugin:process|exit（见 src/shared/platform/shell.ts）
        .plugin(tauri_plugin_process::init())
        .run(tauri::generate_context!())
        .expect("Tauri 应用启动失败");
}
