#ifndef AppVersion
  #define AppVersion "3.1.0"
#endif

[Setup]
AppId={{8D6B2A1E-9E27-4C2C-A684-90F4D932A51F}
AppName=PanelMind 智能电柜设计平台
AppVersion={#AppVersion}
AppPublisher=PanelMind Contributors
AppPublisherURL=https://github.com/ZouQiLin/PanelMind
DefaultDirName={autopf}\PanelMind
DefaultGroupName=PanelMind
AllowNoIcons=yes
LicenseFile=..\LICENSE
OutputDir=..\release
OutputBaseFilename=PanelMind-Setup-x64
SetupIconFile=panelmind.ico
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequiredOverridesAllowed=dialog

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式 (Create a desktop shortcut)"; GroupDescription: "附加选项:"

[Files]
Source: "..\release\PanelMind\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\PanelMind"; Filename: "{app}\PanelMind.exe"
Name: "{group}\卸载 PanelMind"; Filename: "{uninstallexe}"
Name: "{autodesktop}\PanelMind"; Filename: "{app}\PanelMind.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\PanelMind.exe"; Description: "立即启动 PanelMind"; Flags: nowait postinstall skipifsilent
