# Installing ORBIS

ORBIS is a normal desktop app. You don't need Node.js or any developer tools to run it.

## Download

Pick the installer for your computer from the project's GitHub Releases page:

| Computer | File |
| --- | --- |
| Mac with Apple Silicon (M1 or later) | `ORBIS-<version>-arm64.dmg` |
| Mac with an Intel processor | `ORBIS-<version>-x64.dmg` |
| Windows 10 or 11 (64-bit) | `ORBIS-<version>-x64.exe` |
| Linux, any distribution | `ORBIS-<version>-x86_64.AppImage` |
| Linux, Debian or Ubuntu | `ORBIS-<version>-amd64.deb` |

On a Mac, to check which kind you have, open the Apple menu → About This Mac and look at "Chip" or "Processor".

## macOS

1. Open the `.dmg` and drag **ORBIS** onto **Applications**.
2. Open ORBIS from Applications.

**The first time, macOS blocks it.** ORBIS isn't yet signed with an Apple Developer certificate, so macOS says it can't check the app. To open it anyway:

1. Try to open ORBIS once, and close the warning.
2. Open **System Settings → Privacy & Security**, scroll down to the message about ORBIS, and click **Open Anyway**.
3. Confirm with your password or Touch ID.

You only do this once per version.

**Keychain question.** On first launch, macOS may ask whether ORBIS can use "ORBIS Safe Storage" in your keychain. Click **Always Allow**. ORBIS keeps the key that encrypts website cookies and your Research Assistant API key there. After installing a new version, macOS may ask again.

## Windows

Run the `.exe` and follow the installer. You can choose the install folder, and it adds a Start menu entry and a desktop shortcut.

**SmartScreen may warn** that the publisher is unknown, because ORBIS isn't yet signed with a Windows code-signing certificate. Click **More info → Run anyway**.

## Linux

- **AppImage:** make the file executable (`chmod +x ORBIS-*.AppImage`) and run it.
- **.deb:** `sudo apt install ./ORBIS-*.deb`. ORBIS then appears in your applications menu under Internet.

## Where your data is kept

ORBIS stores your open tabs, history, bookmarks, site permissions, Time Machine snapshots and (if you set one) your encrypted assistant key in one folder:

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/ORBIS` |
| Windows | `%APPDATA%\ORBIS` |
| Linux | `~/.config/ORBIS` |

The files can be read only by your user account. `PRIVACY.md` lists each file.

## Upgrading

Install the new version over the old one: drag it into Applications and replace, or run the new installer. Your tabs (with their Back and Forward history), history, bookmarks and settings carry over, including from releases before Workspaces existed. You don't need to uninstall first.

## Uninstalling

| System | Remove the app | Also remove your data |
| --- | --- | --- |
| macOS | Quit ORBIS and drag it from Applications to the Bin | Delete `~/Library/Application Support/ORBIS` |
| Windows | Settings → Apps → ORBIS → Uninstall | Delete `%APPDATA%\ORBIS` |
| Linux (AppImage) | Delete the `.AppImage` file | Delete `~/.config/ORBIS` |
| Linux (.deb) | `sudo apt remove orbis` | Delete `~/.config/ORBIS` |

Removing the app keeps your data, so a reinstall picks up where you left off. To remove it inside ORBIS instead, use **Settings → Clear browsing data**.

## Troubleshooting

- **"ORBIS is damaged and can't be opened" (macOS).** The download was marked as coming from the internet and the check failed. Use **Open Anyway** as above. If the message stays, download the file again.
- **ORBIS opens and immediately closes.** Another copy of ORBIS is already running, possibly hidden. ORBIS runs one copy at a time and brings the existing window forward. Check the Dock or Activity Monitor.
- **Websites stop loading after an update (macOS).** A keychain question may be waiting behind other windows. Answer it with **Always Allow**.
- **Something else.** Open an issue on GitHub with your system, your ORBIS version (in the app's About menu) and what happened.
