# Installing ORBIS

ORBIS is a normal desktop app. You don't need Node.js or any developer tools to run it.

## Download

Pick the installer for your computer from the [ORBIS releases page](https://github.com/darshith2527-sketch/orbis-releases/releases):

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

**If macOS blocks it the first time.** A release signed and notarized by Apple opens without a warning. Builds without that signature (all builds so far, until the project has an Apple Developer certificate) make macOS say it can't check the app. To open one anyway:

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

## Checking your download

Each release lists a SHA-256 checksum for every file in `SHA256SUMS.txt`, and the download page shows it next to the file. To check that your download is complete and unchanged, compute the checksum and compare it with the published one:

- **macOS:** `shasum -a 256 ~/Downloads/ORBIS-*.dmg`
- **Windows (PowerShell):** `Get-FileHash $env:USERPROFILE\Downloads\ORBIS-*.exe -Algorithm SHA256`
- **Linux:** `sha256sum ORBIS-*.AppImage`, or put `SHA256SUMS.txt` in the same folder and run `sha256sum --check --ignore-missing SHA256SUMS.txt`

If the values differ, delete the file and download it again. ORBIS's own updates are checked automatically, against a SHA-512 checksum, before anything is installed.

## Using ORBIS

**Browsing.** Type an address or a search into the address bar. Back and Forward (⌘[ and ⌘], or Backspace) move through the current tab's own history; each tab keeps its own. The Start page appears in a new tab. On Windows and Linux, use Ctrl where this guide says ⌘.

**The Command Center (⌘K)** finds anything: open tabs, bookmarks, history, ORBIS pages and actions. It is the quickest way to do most things.

**Organising tabs.**

- *Workspaces* (bottom of the sidebar) are separate sets of tabs, such as Work and Personal. Each remembers its own tabs.
- *Tab groups*: right-click a tab → **Add Tab to New Group**, or **Group Tabs by Site**. Click a group's label to fold it, double-click to rename, right-click for colour and more.
- *Split View* shows two tabs side by side: the two-column button in the toolbar. Drag the divider to resize. Back and Forward act on the side you clicked last.

**Finding your way back.**

- *History* lists every page you visited; the *Visual History Map* draws them, joined by the links you followed; *Tab Relationships* shows which tab opened which.
- *Time Machine* keeps snapshots of your open tabs, every 10 minutes while they change and when ORBIS closes. Open one to see it, then **Restore beside current** (nothing is closed) or **Replace current session** (what is open is saved first).

**Concentrating.** *Focus Mode* (⌘⇧F) hides the tabs and sidebar, can run on a timer and can keep chosen sites closed. Choose its settings in **Settings → Focus Mode**. **End focus** brings everything back.

**Research Assistant.** Add your own Anthropic API key in **Settings → Research Assistant** (requests are billed to that account). Then click **Research** in the sidebar to summarise the page or ask about it. Answers cite the pages they used; click a source to go to it. Nothing is sent until you ask.

**Your activity.** *Browsing Insights* counts where you have been, by day and hour, for the range you choose. It is worked out on your computer.

**Bookmarks.** The star in the address bar, or ⌘D. All shortcuts are listed in **Settings → Keyboard shortcuts**.

## Updating

On first launch ORBIS asks whether it may check for new versions. If you say yes, it tells you
when one is out, under the toolbar, with what changed. **Settings → Updates** shows the version
you have, lets you check now, turn automatic checks on or off, and choose **Stable** or **Beta**.

- **Windows and Linux (AppImage):** click **Download update**, then **Restart to update**. The
  download is checked against the release's checksum before it is installed.
- **macOS:** until releases are signed with an Apple Developer ID, macOS doesn't let ORBIS
  replace itself. **Get it from GitHub** opens the download page; install it as below.
- **Linux (.deb):** **Get it from GitHub**, then `sudo apt install ./ORBIS-*.deb`.

If an update fails, your copy stays as it was and ORBIS says what went wrong.

## Upgrading by hand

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
- **Something else.** Use **Help → Report a Problem…** (or Settings → Help and feedback). It opens a GitHub issue in your browser with your ORBIS version and system already filled in; add what happened and submit.

## For maintainers: signing and notarizing the macOS build

The build is already set up to sign and notarize: hardened runtime, entitlements in
`signing/entitlements.mac.plist`, and `npm run dist:mac`. What's missing is Apple's side, which
only the account holder can do.

**One-time setup:**

1. Join the [Apple Developer Program](https://developer.apple.com/programs/) ($99 a year).
2. Create a **Developer ID Application** certificate. The easiest way is Xcode → Settings →
   Accounts → your team → Manage Certificates → + → Developer ID Application. It goes into your
   login keychain.
3. Create an **app-specific password** for notarization at
   [account.apple.com](https://account.apple.com) → Sign-In and Security → App-Specific Passwords.
4. Find your **Team ID** at [developer.apple.com/account](https://developer.apple.com/account) →
   Membership details.

**Build signed and notarized, on your Mac:**

```bash
export APPLE_ID="you@example.com"
export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export APPLE_TEAM_ID="ABCDE12345"
npm run dist:mac
```

The first line of output says what happens: signing with your Developer ID and notarizing, or
which piece is missing. Notarization uploads the app to Apple and usually takes a few minutes.
Don't put these values in a file in the repository; `.gitignore` excludes `.env*`.

**Check the result:**

```bash
spctl --assess --type execute -vv dist/mac-arm64/ORBIS.app
```

```bash
xcrun stapler validate dist/mac-arm64/ORBIS.app
```

`spctl` should report "accepted, source=Notarized Developer ID". `stapler` should report "The
validate action worked!". Then test on another Mac, or a new user account: download the `.dmg`
from the release, open it, and ORBIS should launch with no Open Anyway step.

**Signed builds on GitHub:** add these repository secrets (Settings → Secrets and variables →
Actions). The release workflow then signs and notarizes the macOS installers on every version tag.

| Secret | Value |
| --- | --- |
| `CSC_LINK` | Your Developer ID certificate exported as `.p12` (Keychain Access → right-click → Export), then base64-encoded: `base64 -i cert.p12 \| pbcopy` |
| `CSC_KEY_PASSWORD` | The password you set when exporting the `.p12` |
| `APPLE_ID` | Your Apple ID email |
| `APPLE_APP_SPECIFIC_PASSWORD` | The app-specific password |
| `APPLE_TEAM_ID` | Your Team ID |

Only the macOS job receives these secrets.
