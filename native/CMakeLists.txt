cmake_minimum_required(VERSION 3.21)
project(VYRONNative VERSION 2.0.1 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets Test)

# Logic with no windows in it, so it can be tested on its own.
add_library(vyron_core STATIC src/core/store.cpp src/core/settings.cpp src/core/geometry.cpp)
target_include_directories(vyron_core PUBLIC src)
target_link_libraries(vyron_core PUBLIC Qt6::Core Qt6::Gui)

add_executable(vyron WIN32 src/app/main.cpp src/app/clockwidget.cpp src/app/shell.cpp src/app/desktoplayer.cpp)
target_link_libraries(vyron PRIVATE vyron_core Qt6::Widgets)
target_compile_definitions(vyron PRIVATE VYRON_VERSION="${PROJECT_VERSION}")
set_target_properties(vyron PROPERTIES OUTPUT_NAME VYRON-Native)
if(WIN32)
  target_sources(vyron PRIVATE src/app/vyron.rc)
endif()

enable_testing()
add_executable(vyron_tests tests/core_test.cpp)
target_link_libraries(vyron_tests PRIVATE vyron_core Qt6::Test)
add_test(NAME core COMMAND vyron_tests)

# The folder that is shipped: the program, the compiler's runtime beside it, and the licences.
set(CMAKE_INSTALL_SYSTEM_RUNTIME_LIBS_SKIP TRUE)
include(InstallRequiredSystemLibraries)
install(TARGETS vyron RUNTIME DESTINATION .)
if(CMAKE_INSTALL_SYSTEM_RUNTIME_LIBS)
  install(FILES ${CMAKE_INSTALL_SYSTEM_RUNTIME_LIBS} DESTINATION .)
endif()
install(DIRECTORY licenses DESTINATION .)
