use serde::Serialize;
use std::collections::{BTreeMap, HashSet};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use sysinfo::{Pid, ProcessesToUpdate, System};
use walkdir::WalkDir;

const MIN_ACCELERATION_BYTES: u64 = 32 * 1024 * 1024;

#[derive(Clone, Copy)]
enum TargetFilter {
    All,
    Prefix(&'static str),
}

#[derive(Clone)]
struct CacheTarget {
    path: PathBuf,
    filter: TargetFilter,
}

struct CacheDefinition {
    id: &'static str,
    selected_by_default: bool,
    targets: Vec<CacheTarget>,
}

#[derive(Default)]
struct FileStats {
    bytes: u64,
    files: u64,
    failed: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheCategory {
    id: String,
    paths: Vec<String>,
    bytes: u64,
    files: u64,
    failed_items: u64,
    selected_by_default: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheScanResult {
    categories: Vec<CacheCategory>,
    total_bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheCleanResult {
    removed_bytes: u64,
    removed_files: u64,
    failed_items: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningSoftware {
    id: String,
    name: String,
    executable_path: String,
    process_count: usize,
    memory_bytes: u64,
    has_visible_window: bool,
    recommended: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessCloseResult {
    closed_software: usize,
    closed_processes: usize,
    released_memory_bytes: u64,
    failed_processes: usize,
}

#[derive(Default)]
struct SoftwareGroup {
    name: String,
    executable_path: String,
    pids: Vec<u32>,
    memory_bytes: u64,
    has_visible_window: bool,
}

fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

fn directory_target(path: PathBuf) -> CacheTarget {
    CacheTarget {
        path,
        filter: TargetFilter::All,
    }
}

fn prefix_target(path: PathBuf, prefix: &'static str) -> CacheTarget {
    CacheTarget {
        path,
        filter: TargetFilter::Prefix(prefix),
    }
}

fn profile_cache_targets(root: &Path, cache_names: &[&str]) -> Vec<CacheTarget> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };

    entries
        .filter_map(Result::ok)
        .filter(|entry| {
            entry
                .file_type()
                .is_ok_and(|kind| kind.is_dir() && !kind.is_symlink())
        })
        .flat_map(|entry| {
            let profile = entry.path();
            cache_names
                .iter()
                .map(move |name| directory_target(profile.join(name)))
        })
        .collect()
}

fn cache_definitions() -> Vec<CacheDefinition> {
    let local = env_path("LOCALAPPDATA");
    let roaming = env_path("APPDATA");
    let windows = env_path("WINDIR").or_else(|| env_path("SystemRoot"));
    let program_data = env_path("PROGRAMDATA");

    let mut browser_targets = Vec::new();
    if let Some(local) = &local {
        for root in [
            local.join("Google/Chrome/User Data"),
            local.join("Microsoft/Edge/User Data"),
        ] {
            browser_targets.extend(profile_cache_targets(
                &root,
                &["Cache", "Code Cache", "GPUCache", "GrShaderCache"],
            ));
        }
    }
    if let Some(roaming) = &roaming {
        browser_targets.extend(profile_cache_targets(
            &roaming.join("Mozilla/Firefox/Profiles"),
            &["cache2", "startupCache"],
        ));
    }

    let mut user_temp_targets = vec![directory_target(env::temp_dir())];
    if let Some(local) = &local {
        let local_temp = local.join("Temp");
        if !user_temp_targets
            .iter()
            .any(|target| target.path == local_temp)
        {
            user_temp_targets.push(directory_target(local_temp));
        }
    }

    let mut error_targets = Vec::new();
    if let Some(local) = &local {
        error_targets.push(directory_target(
            local.join("Microsoft/Windows/WER/ReportArchive"),
        ));
        error_targets.push(directory_target(
            local.join("Microsoft/Windows/WER/ReportQueue"),
        ));
    }
    if let Some(program_data) = &program_data {
        error_targets.push(directory_target(
            program_data.join("Microsoft/Windows/WER/ReportArchive"),
        ));
        error_targets.push(directory_target(
            program_data.join("Microsoft/Windows/WER/ReportQueue"),
        ));
    }

    let mut developer_targets = Vec::new();
    if let Some(local) = &local {
        for path in ["npm-cache", "Yarn/Cache", "pip/Cache", "pnpm/store"] {
            developer_targets.push(directory_target(local.join(path)));
        }
    }

    vec![
        CacheDefinition {
            id: "user-temp",
            selected_by_default: true,
            targets: user_temp_targets,
        },
        CacheDefinition {
            id: "windows-temp",
            selected_by_default: false,
            targets: windows
                .map(|path| vec![directory_target(path.join("Temp"))])
                .unwrap_or_default(),
        },
        CacheDefinition {
            id: "browser-cache",
            selected_by_default: true,
            targets: browser_targets,
        },
        CacheDefinition {
            id: "directx-cache",
            selected_by_default: true,
            targets: local
                .as_ref()
                .map(|path| vec![directory_target(path.join("D3DSCache"))])
                .unwrap_or_default(),
        },
        CacheDefinition {
            id: "thumbnail-cache",
            selected_by_default: true,
            targets: local
                .as_ref()
                .map(|path| {
                    vec![prefix_target(
                        path.join("Microsoft/Windows/Explorer"),
                        "thumbcache_",
                    )]
                })
                .unwrap_or_default(),
        },
        CacheDefinition {
            id: "crash-reports",
            selected_by_default: false,
            targets: local
                .as_ref()
                .map(|path| vec![directory_target(path.join("CrashDumps"))])
                .unwrap_or_default(),
        },
        CacheDefinition {
            id: "error-reports",
            selected_by_default: true,
            targets: error_targets,
        },
        CacheDefinition {
            id: "developer-cache",
            selected_by_default: false,
            targets: developer_targets,
        },
    ]
}

fn validate_category_ids(ids: &[String]) -> Result<Vec<CacheDefinition>, String> {
    let requested: HashSet<&str> = ids.iter().map(String::as_str).collect();
    let definitions = cache_definitions();
    let known: HashSet<&str> = definitions.iter().map(|item| item.id).collect();

    if let Some(id) = requested.iter().find(|id| !known.contains(**id)) {
        return Err(format!("Unknown cache category: {id}"));
    }

    Ok(definitions
        .into_iter()
        .filter(|item| requested.contains(item.id))
        .collect())
}

fn matching_entries(target: &CacheTarget) -> (Vec<PathBuf>, u64) {
    if !target.path.exists() {
        return (Vec::new(), 0);
    }

    match target.filter {
        TargetFilter::All => {
            let mut entries = Vec::new();
            let mut failed = 0;
            for entry in WalkDir::new(&target.path).min_depth(1).follow_links(false) {
                match entry {
                    Ok(entry) if !entry.file_type().is_symlink() => entries.push(entry.into_path()),
                    Ok(_) => {}
                    Err(_) => failed += 1,
                }
            }
            (entries, failed)
        }
        TargetFilter::Prefix(prefix) => {
            let Ok(directory) = fs::read_dir(&target.path) else {
                return (Vec::new(), 1);
            };
            let mut entries = Vec::new();
            let mut failed = 0;
            for entry in directory {
                match entry {
                    Ok(entry)
                        if entry
                            .file_type()
                            .is_ok_and(|kind| kind.is_file() && !kind.is_symlink())
                            && entry.file_name().to_string_lossy().starts_with(prefix) =>
                    {
                        entries.push(entry.path());
                    }
                    Ok(_) => {}
                    Err(_) => failed += 1,
                }
            }
            (entries, failed)
        }
    }
}

fn scan_target(target: &CacheTarget) -> FileStats {
    let (entries, failed) = matching_entries(target);
    let mut stats = FileStats {
        failed,
        ..FileStats::default()
    };

    for path in entries {
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.is_file() && !metadata.file_type().is_symlink() => {
                stats.files += 1;
                stats.bytes = stats.bytes.saturating_add(metadata.len());
            }
            Ok(_) => {}
            Err(_) => stats.failed += 1,
        }
    }

    stats
}

fn clean_target(target: &CacheTarget) -> FileStats {
    let (entries, failed) = matching_entries(target);
    let mut stats = FileStats {
        failed,
        ..FileStats::default()
    };

    for path in entries.iter().filter(|path| path.is_file()) {
        let bytes = fs::symlink_metadata(path)
            .map(|metadata| metadata.len())
            .unwrap_or(0);
        match fs::remove_file(path) {
            Ok(()) => {
                stats.files += 1;
                stats.bytes = stats.bytes.saturating_add(bytes);
            }
            Err(_) => stats.failed += 1,
        }
    }

    if matches!(target.filter, TargetFilter::All) {
        let mut directories: Vec<&PathBuf> = entries.iter().filter(|path| path.is_dir()).collect();
        directories.sort_by_key(|path| std::cmp::Reverse(path.components().count()));
        for directory in directories {
            let _ = fs::remove_dir(directory);
        }
    }

    stats
}

fn scan_cache() -> CacheScanResult {
    let categories: Vec<CacheCategory> = cache_definitions()
        .into_iter()
        .map(|definition| {
            let mut total = FileStats::default();
            for target in &definition.targets {
                let stats = scan_target(target);
                total.bytes = total.bytes.saturating_add(stats.bytes);
                total.files += stats.files;
                total.failed += stats.failed;
            }

            CacheCategory {
                id: definition.id.to_string(),
                paths: definition
                    .targets
                    .iter()
                    .map(|target| target.path.to_string_lossy().into_owned())
                    .collect(),
                bytes: total.bytes,
                files: total.files,
                failed_items: total.failed,
                selected_by_default: definition.selected_by_default,
            }
        })
        .collect();
    let total_bytes = categories.iter().map(|item| item.bytes).sum();

    CacheScanResult {
        categories,
        total_bytes,
    }
}

#[tauri::command]
pub async fn scan_cache_categories() -> Result<CacheScanResult, String> {
    tauri::async_runtime::spawn_blocking(scan_cache)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn clean_cache_categories(category_ids: Vec<String>) -> Result<CacheCleanResult, String> {
    let definitions = validate_category_ids(&category_ids)?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut total = FileStats::default();
        for definition in definitions {
            for target in definition.targets {
                let stats = clean_target(&target);
                total.bytes = total.bytes.saturating_add(stats.bytes);
                total.files += stats.files;
                total.failed += stats.failed;
            }
        }

        CacheCleanResult {
            removed_bytes: total.bytes,
            removed_files: total.files,
            failed_items: total.failed,
        }
    })
    .await
    .map_err(|error| error.to_string())
}

fn normalize_path(path: &Path) -> String {
    path.to_string_lossy().replace('/', "\\").to_lowercase()
}

fn is_under(path: &Path, root: &Path) -> bool {
    let path = normalize_path(path);
    let mut root = normalize_path(root).trim_end_matches('\\').to_string();
    root.push('\\');
    path.starts_with(&root)
}

fn system_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(windows) = env_path("WINDIR").or_else(|| env_path("SystemRoot")) {
        roots.push(windows);
    }
    if let Some(program_files) = env_path("ProgramFiles") {
        roots.push(program_files.join("WindowsApps"));
    }
    if let Some(program_files_x86) = env_path("ProgramFiles(x86)") {
        roots.push(program_files_x86.join("Microsoft/EdgeWebView"));
    }
    if let Some(program_data) = env_path("PROGRAMDATA") {
        roots.push(program_data.join("Microsoft/Windows Defender"));
    }
    roots
}

fn protected_name(name: &str) -> bool {
    let normalized = name.trim_end_matches(".exe").to_lowercase();
    const EXACT: &[&str] = &[
        "csrss",
        "dwm",
        "fontdrvhost",
        "lsass",
        "memory compression",
        "registry",
        "services",
        "sihost",
        "smss",
        "spoolsv",
        "startmenuexperiencehost",
        "svchost",
        "system",
        "taskhostw",
        "wininit",
        "winlogon",
    ];
    const PROTECTED_PARTS: &[&str] = &[
        "360safe",
        "360sd",
        "360tray",
        "antivirus",
        "avast",
        "avg",
        "defender",
        "dingtalk",
        "discord",
        "dropbox",
        "excel",
        "fclient",
        "feishu",
        "huorong",
        "idea64",
        "idman",
        "msmpeng",
        "notepad",
        "outlook",
        "powerpnt",
        "pycharm",
        "qbittorrent",
        "qq",
        "securityhealth",
        "slack",
        "sogou",
        "teams",
        "telegram",
        "thunder",
        "utorrent",
        "wechat",
        "webstorm",
        "weixin",
        "winword",
        "wps",
    ];

    EXACT.contains(&normalized.as_str())
        || PROTECTED_PARTS.iter().any(|part| normalized.contains(part))
}

fn is_pet_process(name: &str) -> bool {
    matches!(
        name.trim_end_matches(".exe").to_lowercase().as_str(),
        "bongo-cat" | "bongocat" | "bongocat desk buddy"
    )
}

fn software_id(path: &Path) -> String {
    let mut hash = 0xcbf29ce484222325_u64;
    for byte in normalize_path(path).bytes() {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

#[cfg(target_os = "windows")]
fn visible_window_pids() -> HashSet<u32> {
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible,
    };
    use windows::core::BOOL;

    unsafe extern "system" fn collect(hwnd: HWND, parameter: LPARAM) -> BOOL {
        if !unsafe { IsWindowVisible(hwnd) }.as_bool() {
            return BOOL(1);
        }

        let pids = unsafe { &mut *(parameter.0 as *mut HashSet<u32>) };
        let mut pid = 0;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
        if pid != 0 {
            pids.insert(pid);
        }
        BOOL(1)
    }

    let mut pids = HashSet::new();
    unsafe {
        let _ = EnumWindows(
            Some(collect),
            windows::Win32::Foundation::LPARAM((&mut pids as *mut HashSet<u32>) as isize),
        );
    }
    pids
}

#[cfg(not(target_os = "windows"))]
fn visible_window_pids() -> HashSet<u32> {
    HashSet::new()
}

fn refresh_system() -> System {
    let mut system = System::new_all();
    system.refresh_processes(ProcessesToUpdate::All, true);
    system
}

fn has_visible_window_in_lineage(system: &System, start_pid: Pid, visible: &HashSet<u32>) -> bool {
    let mut current = Some(start_pid);
    let mut visited = HashSet::new();

    for _ in 0..16 {
        let Some(pid) = current else {
            break;
        };
        if !visited.insert(pid) {
            break;
        }
        if visible.contains(&pid.as_u32()) {
            return true;
        }
        current = system.process(pid).and_then(|process| process.parent());
    }

    false
}

fn software_groups(system: &System) -> BTreeMap<String, SoftwareGroup> {
    let current_pid = std::process::id();
    let current_exe = env::current_exe().ok();
    let roots = system_roots();
    let visible = visible_window_pids();
    let mut groups: BTreeMap<String, SoftwareGroup> = BTreeMap::new();

    for (pid, process) in system.processes() {
        let pid = pid.as_u32();
        if pid <= 4 || pid == current_pid {
            continue;
        }

        let Some(executable) = process.exe() else {
            continue;
        };
        if !executable.is_absolute()
            || executable
                .extension()
                .is_none_or(|extension| !extension.eq_ignore_ascii_case("exe"))
            || roots.iter().any(|root| is_under(executable, root))
            || current_exe
                .as_ref()
                .is_some_and(|current| normalize_path(current) == normalize_path(executable))
        {
            continue;
        }

        let name = process.name().to_string_lossy().into_owned();
        if is_pet_process(&name) {
            continue;
        }
        if protected_name(&name) && roots.iter().any(|root| is_under(executable, root)) {
            continue;
        }

        if let Some(parent) = process.parent().and_then(|parent| system.process(parent)) {
            let parent_name = parent.name().to_string_lossy().to_lowercase();
            if parent_name == "services.exe" || parent_name == "wininit.exe" {
                continue;
            }
        }

        let id = software_id(executable);
        let entry = groups.entry(id).or_insert_with(|| SoftwareGroup {
            name: name.trim_end_matches(".exe").to_string(),
            executable_path: executable.to_string_lossy().into_owned(),
            ..SoftwareGroup::default()
        });
        entry.pids.push(pid);
        entry.memory_bytes = entry.memory_bytes.saturating_add(process.memory());
        entry.has_visible_window |=
            has_visible_window_in_lineage(system, Pid::from_u32(pid), &visible);
    }

    groups
}

fn public_software(id: String, group: &SoftwareGroup) -> RunningSoftware {
    let recommended = !group.has_visible_window
        && !protected_name(&group.name)
        && group.memory_bytes >= MIN_ACCELERATION_BYTES;

    RunningSoftware {
        id,
        name: group.name.clone(),
        executable_path: group.executable_path.clone(),
        process_count: group.pids.len(),
        memory_bytes: group.memory_bytes,
        has_visible_window: group.has_visible_window,
        recommended,
    }
}

#[tauri::command]
pub async fn list_user_processes() -> Result<Vec<RunningSoftware>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let system = refresh_system();
        let mut software: Vec<RunningSoftware> = software_groups(&system)
            .into_iter()
            .map(|(id, group)| public_software(id, &group))
            .collect();
        software.sort_by(|left, right| {
            right
                .recommended
                .cmp(&left.recommended)
                .then_with(|| right.memory_bytes.cmp(&left.memory_bytes))
                .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
        });
        software
    })
    .await
    .map_err(|error| error.to_string())
}

fn close_groups(
    system: &System,
    groups: BTreeMap<String, SoftwareGroup>,
    selected: &HashSet<String>,
) -> ProcessCloseResult {
    let mut result = ProcessCloseResult {
        closed_software: 0,
        closed_processes: 0,
        released_memory_bytes: 0,
        failed_processes: 0,
    };

    for (id, group) in groups {
        if !selected.contains(&id) {
            continue;
        }

        let mut group_closed = false;
        for pid in &group.pids {
            let succeeded = system
                .process(Pid::from_u32(*pid))
                .is_some_and(|process| process.kill());
            if succeeded {
                group_closed = true;
                result.closed_processes += 1;
            } else {
                result.failed_processes += 1;
            }
        }
        if group_closed {
            result.closed_software += 1;
            result.released_memory_bytes = result
                .released_memory_bytes
                .saturating_add(group.memory_bytes);
        }
    }

    result
}

#[tauri::command]
pub async fn close_user_processes(software_ids: Vec<String>) -> Result<ProcessCloseResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let system = refresh_system();
        let groups = software_groups(&system);
        let known: HashSet<&String> = groups.keys().collect();
        if software_ids.iter().any(|id| !known.contains(id)) {
            return Err("One or more software entries are no longer available".to_string());
        }
        let selected: HashSet<String> = software_ids.into_iter().collect();
        Ok(close_groups(&system, groups, &selected))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn accelerate_user_processes(
    protected_software_ids: Vec<String>,
) -> Result<ProcessCloseResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let system = refresh_system();
        let groups = software_groups(&system);
        let protected: HashSet<String> = protected_software_ids.into_iter().collect();
        let selected: HashSet<String> = groups
            .iter()
            .filter(|(id, group)| {
                public_software((*id).clone(), group).recommended && !protected.contains(*id)
            })
            .map(|(id, _)| id.clone())
            .collect();
        close_groups(&system, groups, &selected)
    })
    .await
    .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_ID: AtomicU64 = AtomicU64::new(0);

    fn test_directory(name: &str) -> PathBuf {
        env::temp_dir().join(format!(
            "bongo-maintenance-{name}-{}-{}",
            std::process::id(),
            TEST_ID.fetch_add(1, Ordering::Relaxed)
        ))
    }

    #[test]
    fn rejects_unknown_cache_categories() {
        let result = validate_category_ids(&["not-allowed".to_string()]);
        assert!(result.is_err());
    }

    #[test]
    fn scans_and_cleans_only_the_test_directory() {
        let root = test_directory("clean");
        let nested = root.join("nested");
        fs::create_dir_all(&nested).unwrap();
        fs::write(root.join("one.tmp"), vec![1_u8; 12]).unwrap();
        fs::write(nested.join("two.tmp"), vec![2_u8; 20]).unwrap();
        let target = directory_target(root.clone());

        let scanned = scan_target(&target);
        assert_eq!(scanned.files, 2);
        assert_eq!(scanned.bytes, 32);

        let cleaned = clean_target(&target);
        assert_eq!(cleaned.files, 2);
        assert_eq!(cleaned.bytes, 32);
        assert!(root.exists());
        assert!(!nested.exists());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn prefix_target_keeps_unmatched_files() {
        let root = test_directory("prefix");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("thumbcache_1.db"), vec![0_u8; 8]).unwrap();
        fs::write(root.join("important.db"), vec![0_u8; 9]).unwrap();
        let target = prefix_target(root.clone(), "thumbcache_");

        let cleaned = clean_target(&target);
        assert_eq!(cleaned.files, 1);
        assert!(!root.join("thumbcache_1.db").exists());
        assert!(root.join("important.db").exists());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn system_path_check_respects_directory_boundaries() {
        let root = Path::new(r"C:\Windows");
        assert!(is_under(
            Path::new(r"C:\Windows\System32\svchost.exe"),
            root
        ));
        assert!(!is_under(
            Path::new(r"C:\WindowsApps\third-party.exe"),
            root
        ));
    }

    #[test]
    fn software_ids_are_case_insensitive_and_stable() {
        assert_eq!(
            software_id(Path::new(r"C:\Apps\Demo.exe")),
            software_id(Path::new(r"c:\apps\demo.exe"))
        );
    }

    #[test]
    fn current_process_is_not_listed() {
        let system = refresh_system();
        let current = std::process::id();
        assert!(
            software_groups(&system)
                .values()
                .all(|group| !group.pids.contains(&current))
        );
    }

    #[test]
    fn every_pet_binary_name_is_excluded() {
        assert!(is_pet_process("bongo-cat.exe"));
        assert!(is_pet_process("BongoCat.exe"));
        assert!(is_pet_process("BongoCat Desk Buddy.exe"));
        assert!(!is_pet_process("other-cat.exe"));
    }

    #[test]
    fn open_test_file_is_reported_when_deletion_fails() {
        let root = test_directory("locked");
        fs::create_dir_all(&root).unwrap();
        let path = root.join("locked.tmp");
        let mut file = fs::File::create(&path).unwrap();
        file.write_all(b"locked").unwrap();
        drop(file);

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::fs::OpenOptionsExt;
            let _exclusive = fs::OpenOptions::new()
                .read(true)
                .share_mode(0)
                .open(&path)
                .unwrap();
            let cleaned = clean_target(&directory_target(root.clone()));
            assert_eq!(cleaned.failed, 1);
            assert!(path.exists());
        }

        let _ = fs::remove_dir_all(root);
    }
}
