; VYRON installer. Build with scripts\build-installer.ps1 (Inno Setup 6.4 or newer).
#ifndef Version
  #define Version "1.0.0"
#endif
#ifndef Binary
  #define Binary "..\target\release\vyron.exe"
#endif

[Setup]
; Never change AppId: it is how Windows recognises an update of the same program.
AppId={{7B0F4C1E-6E0B-4C53-9E55-2B0D3B7A9A17}
AppName=VYRON
AppVersion={#Version}
AppVerName=VYRON {#Version}
AppPublisher=URUK ARC-7
AppPublisherURL=https://github.com/hayder70/VYRON
AppSupportURL=https://github.com/hayder70/VYRON/issues
AppUpdatesURL=https://github.com/hayder70/VYRON/releases
AppCopyright=Copyright (C) 2026 URUK ARC-7. GPL-3.0.
VersionInfoVersion={#Version}.0
VersionInfoCompany=URUK ARC-7
VersionInfoDescription=VYRON
VersionInfoProductName=VYRON
VersionInfoProductVersion={#Version}
; Per user: no administrator rights and no elevation prompt.
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\VYRON
DisableProgramGroupPage=yes
DisableDirPage=auto
LicenseFile=..\LICENSE
SetupIconFile=..\assets\branding\vyron.ico
UninstallDisplayIcon={app}\VYRON.exe
UninstallDisplayName=VYRON
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
AppMutex=VYRON.URUK-ARC-7
CloseApplications=yes
RestartApplications=no
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; English unless the person picks another language.
ShowLanguageDialog=yes
LanguageDetectionMethod=none
UsePreviousLanguage=yes
OutputDir=..\dist
OutputBaseFilename=VYRON-Setup-{#Version}
#ifdef Sign
; The command is given to the compiler with /Svyron=...; it signs setup and uninstaller.
SignTool=vyron
SignedUninstaller=yes
#endif

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
; The others are included when this Inno Setup installation ships them.
#if FileExists(CompilerPath + "Languages\Arabic.isl")
Name: "ar"; MessagesFile: "compiler:Languages\Arabic.isl"
#endif
#if FileExists(CompilerPath + "Languages\ChineseSimplified.isl")
Name: "zh"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"
#endif
#if FileExists(CompilerPath + "Languages\Japanese.isl")
Name: "ja"; MessagesFile: "compiler:Languages\Japanese.isl"
#endif
#if FileExists(CompilerPath + "Languages\Korean.isl")
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"
#endif

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#Binary}"; DestDir: "{app}"; DestName: "VYRON.exe"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\VYRON"; Filename: "{app}\VYRON.exe"
Name: "{autodesktop}\VYRON"; Filename: "{app}\VYRON.exe"; Tasks: desktopicon

[Registry]
; Created by VYRON itself when "start with Windows" is on; only removed here.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "VYRON"; Flags: dontcreatekey uninsdeletevalue

[Run]
Filename: "{app}\VYRON.exe"; Description: "{cm:LaunchProgram,VYRON}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Never leave an empty desktop behind.
Filename: "{app}\VYRON.exe"; Parameters: "--restore-desktop"; Flags: runhidden waituntilterminated; RunOnceId: "RestoreDesktop"

[CustomMessages]
en.DeleteData=Also delete your VYRON settings and library? Your own files are not touched.
#if FileExists(CompilerPath + "Languages\Arabic.isl")
ar.DeleteData=هل تريد أيضاً حذف إعدادات VYRON ومكتبته؟ ملفاتك لن تُمس.
#endif
#if FileExists(CompilerPath + "Languages\ChineseSimplified.isl")
zh.DeleteData=是否同时删除 VYRON 的设置和资料库？您的文件不会受到影响。
#endif
#if FileExists(CompilerPath + "Languages\Japanese.isl")
ja.DeleteData=VYRON の設定とライブラリも削除しますか？ご自分のファイルは変更されません。
#endif
#if FileExists(CompilerPath + "Languages\Korean.isl")
ko.DeleteData=VYRON 설정과 라이브러리도 삭제할까요? 사용자의 파일은 그대로 유지됩니다.
#endif

[Code]
procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Code: Integer;
begin
  // A silent uninstall keeps the settings.
  if (Step = usUninstall) and not UninstallSilent then
    if MsgBox(CustomMessage('DeleteData'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      Exec(ExpandConstant('{app}\VYRON.exe'), '--remove-data', '', SW_HIDE, ewWaitUntilTerminated, Code);
end;
