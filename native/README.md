# VYRON Native (C++ / Qt) — preview

The light version of VYRON, rebuilt one part at a time. The Electron program keeps shipping and nothing is removed from it.

**2.0.1 preview:** the desktop clock, which now stays visible after “Show desktop” (Win+D). Drag to move, mouse wheel to resize, right-click (or the tray icon) for styles, colours, position, lock, click-through, start with Windows, Arabic and Exit. Windows 10 (1809+) and 11, 64-bit. No network access.

Build (Qt 6.4 or newer, CMake):

    cmake -S native -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build --config Release
    ctest --test-dir build -C Release
