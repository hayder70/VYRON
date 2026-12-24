use std::{env, path::PathBuf, process::Command};

fn main() {
    let config = slint_build::CompilerConfiguration::new().with_style("fluent-dark".into())
        // English strings are the keys; there is no per-component context.
        .with_bundled_translations("lang")
        .with_default_translation_context(slint_build::DefaultTranslationContext::None);
    slint_build::compile_with_config("ui/main.slint", config).expect("UI compilation failed");

    // MSVC builds load every imported system DLL from System32 only, which
    // defeats DLLs planted next to the executable.
    if env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        println!("cargo:rustc-link-arg-bins=/DEPENDENTLOADFLAG:0x800");
    }

    // Embed the program icon and version information into the Windows executable.
    println!("cargo:rerun-if-changed=assets/branding/vyron.rc");
    println!("cargo:rerun-if-changed=assets/branding/vyron.ico");
    println!("cargo:rerun-if-changed=assets/branding/vyron.manifest");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let out = PathBuf::from(env::var("OUT_DIR").unwrap()).join("vyron_res.o");
        let windres = env::var("WINDRES").unwrap_or_else(|_| {
            if env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu") && !cfg!(windows) {
                "x86_64-w64-mingw32-windres".into()
            } else {
                "windres".into()
            }
        });
        let status = Command::new(windres)
            .args(["--include-dir", "assets/branding", "assets/branding/vyron.rc", "-O", "coff", "-o"])
            .arg(&out)
            .status();
        match status {
            Ok(s) if s.success() => println!("cargo:rustc-link-arg-bins={}", out.display()),
            _ => println!("cargo:warning=windres not available; building without icon resource"),
        }
    }
}
