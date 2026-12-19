#!/usr/bin/env python3
"""
Builds Windows (.exe) and iPhone (.mobileconfig, standalone offline .html, Xcode .zip)
installers into install/:
  - install/iron-paw-arena-setup-2.1.0.exe  (Native x86-64 PE32+ GUI SFX installer)
  - install/iron-paw-arena-iphone.mobileconfig  (Apple iOS WebClip Home Screen installer profile)
  - install/iron-paw-arena-iphone-standalone.html  (Single-file 100% offline iPhone app)
  - install/iron-paw-arena-iphone-xcode.zip  (Native SwiftUI WKWebView project bundle for .ipa build)
"""
import base64
import io
import os
import plistlib
import struct
import subprocess
import tempfile
import uuid
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INSTALL_DIR = ROOT / "install"
VERSION = "2.1.0"


def make_windows_ico(png_bytes: bytes) -> bytes:
    """Wrap a 192x192 PNG into a valid Windows Vista+ PNG-compressed .ico file."""
    # ICONDIR (6 bytes): reserved=0, type=1 (icon), count=1
    icondir = struct.pack("<HHH", 0, 1, 1)
    # ICONDIRENTRY (16 bytes): width=192, height=192, colors=0, res=0, planes=1, bpp=32, size, offset=22
    entry = struct.pack("<BBBBHHII", 192, 192, 0, 0, 1, 32, len(png_bytes), 6 + 16)
    return icondir + entry + png_bytes


def build_windows_payload_zip(zip_offset: int) -> bytes:
    """Build the ZIP archive appended to the PE32+ SFX installer."""
    ico_bytes = make_windows_ico((ROOT / "web/icon-192.png").read_bytes())
    bat_launcher = (
        "@echo off\r\n"
        "setlocal\r\n"
        "set \"APPDIR=%~dp0web\"\r\n"
        "set \"INDEX=%APPDIR%\\index.html\"\r\n"
        "if \"%~1\"==\"--v1\" set \"INDEX=%APPDIR%\\v1-cyber\\index.html\"\r\n"
        "if \"%~1\"==\"--sim\" set \"INDEX=%APPDIR%\\simulator.html\"\r\n"
        "for %%B in (\r\n"
        "  \"%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe\"\r\n"
        "  \"%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe\"\r\n"
        "  \"%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\"\r\n"
        ") do (\r\n"
        "  if exist %%B (\r\n"
        "    start \"\" %%B --app=\"file:///%INDEX:\\=/%\" --window-size=1120,680\r\n"
        "    exit /b 0\r\n"
        "  )\r\n"
        ")\r\n"
        "start \"\" \"%INDEX%\"\r\n"
    ).encode("utf-8")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.writestr("Play-IronPawArena.bat", bat_launcher)
        zf.writestr("iron-paw-arena.ico", ico_bytes)
        zf.write(ROOT / "LICENSE", "LICENSE")
        zf.write(ROOT / "README.md", "README.md")
        for p in sorted((ROOT / "web").iterdir()):
            if p.is_file():
                zf.write(p, f"web/{p.name}")
        for p in sorted((ROOT / "web/v1-cyber").iterdir()):
            if p.is_file():
                zf.write(p, f"web/v1-cyber/{p.name}")
    return buf.getvalue()


def assemble_x64_stub(prefix_rva: int, suffix_rva: int, iat_winexec_rva: int, iat_getmod_rva: int, iat_exit_rva: int) -> bytes:
    """
    Assemble genuine x86-64 Win64 ABI machine code using GNU `as` + `objcopy`.
    Entry RVA is 0x1000. Uses RIP-relative addressing to build command line and invoke WinExec.
    """
    text_rva = 0x1000
    asm_src = """
    .intel_syntax noprefix
    .text
    .globl _start
_start:
    # Win64 ABI: align stack to 16 bytes and allocate 0x1028 bytes (shadow space + 4KB cmd buffer)
    sub rsp, 0x1028

    # rdi = destination buffer at [rsp + 0x30]
    lea rdi, [rsp + 0x30]

    # 1. Copy prefix string into buffer
    lea rsi, [rip + sym_prefix]
copy_prefix:
    mov al, byte ptr [rsi]
    test al, al
    jz prefix_done
    mov byte ptr [rdi], al
    inc rsi
    inc rdi
    jmp copy_prefix
prefix_done:

    # 2. Call GetModuleFileNameA(NULL, rdi, 1024)
    xor ecx, ecx
    mov rdx, rdi
    mov r8d, 1024
    call qword ptr [rip + sym_iat_getmod]
    add rdi, rax

    # 3. Append suffix string
    lea rsi, [rip + sym_suffix]
copy_suffix:
    mov al, byte ptr [rsi]
    mov byte ptr [rdi], al
    test al, al
    jz suffix_done
    inc rsi
    inc rdi
    jmp copy_suffix
suffix_done:

    # 4. Call WinExec(buf, SW_HIDE=0)
    lea rcx, [rsp + 0x30]
    xor edx, edx
    call qword ptr [rip + sym_iat_winexec]

    # 5. Call ExitProcess(0)
    xor ecx, ecx
    call qword ptr [rip + sym_iat_exit]
    ret
"""
    base = 0x140000000
    with tempfile.TemporaryDirectory() as td:
        s_file = Path(td) / "stub.s"
        o_file = Path(td) / "stub.o"
        elf_file = Path(td) / "stub.elf"
        bin_file = Path(td) / "stub.bin"
        s_file.write_text(asm_src, encoding="utf-8")
        subprocess.run(["as", "--64", str(s_file), "-o", str(o_file)], check=True)
        subprocess.run(
            [
                "ld",
                "-e", "_start",
                f"-Ttext={hex(base + text_rva)}",
                f"--defsym=sym_prefix={hex(base + prefix_rva)}",
                f"--defsym=sym_suffix={hex(base + suffix_rva)}",
                f"--defsym=sym_iat_winexec={hex(base + iat_winexec_rva)}",
                f"--defsym=sym_iat_getmod={hex(base + iat_getmod_rva)}",
                f"--defsym=sym_iat_exit={hex(base + iat_exit_rva)}",
                str(o_file),
                "-o", str(elf_file),
            ],
            check=True,
        )
        subprocess.run(["objcopy", "-O", "binary", "-j", ".text", str(elf_file), str(bin_file)], check=True)
        return bin_file.read_bytes()


def build_windows_exe() -> Path:
    """Link a valid x86-64 PE32+ GUI SFX executable with appended game ZIP."""
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    out_exe = INSTALL_DIR / f"iron-paw-arena-setup-{VERSION}.exe"

    # Layout:
    # File 0x000..0x200: DOS + PE32+ Headers (SizeOfHeaders = 0x200)
    # File 0x200..0x400: .text  (RVA 0x1000, VirtualSize <= 0x200, RawSize = 0x200)
    # File 0x400..0xC00: .rdata (RVA 0x2000, VirtualSize <= 0x800, RawSize = 0x800)
    # File 0xC00..EOF  : Appended ZIP payload (at exact offset 3072 = 0xC00)
    zip_file_offset = 0xC00

    rdata = bytearray(0x800)
    # Offsets within .rdata (RVA base = 0x2000)
    # 0x000..0x028: Import Directory Table (2 entries x 20 bytes)
    # 0x030..0x050: ILT (4 x uint64)
    # 0x050..0x070: IAT (4 x uint64)
    # 0x070..0x080: "KERNEL32.dll\0"
    # 0x080..0x090: Hint/Name WinExec
    # 0x098..0x0B0: Hint/Name GetModuleFileNameA
    # 0x0B8..0x0D0: Hint/Name ExitProcess
    # 0x0E0..     : Prefix & Suffix strings

    ilt_rva = 0x2030
    iat_rva = 0x2050
    dll_name_rva = 0x2070
    hn_winexec_rva = 0x2080
    hn_getmod_rva = 0x2098
    hn_exit_rva = 0x20B8

    # Import Descriptor for KERNEL32.dll
    struct.pack_into("<IIIII", rdata, 0x00, ilt_rva, 0, 0, dll_name_rva, iat_rva)
    # ILT & IAT
    for base_off in (0x30, 0x50):
        struct.pack_into("<QQQQ", rdata, base_off, hn_winexec_rva, hn_getmod_rva, hn_exit_rva, 0)

    def put_bytes(off: int, b: bytes) -> None:
        rdata[off : off + len(b)] = b

    put_bytes(0x70, b"KERNEL32.dll\x00")
    put_bytes(0x80, b"\x00\x00WinExec\x00")
    put_bytes(0x98, b"\x00\x00GetModuleFileNameA\x00")
    put_bytes(0xB8, b"\x00\x00ExitProcess\x00")

    ps_prefix = b'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$p=\''
    ps_suffix = (
        f"';$d=Join-Path $env:LOCALAPPDATA 'IronPawArena';"
        f"New-Item -ItemType Directory -Force $d|Out-Null;"
        f"$b=[IO.File]::ReadAllBytes($p);"
        f"$z=Join-Path $env:TEMP 'iron_paw_sfx.zip';"
        f"[IO.File]::WriteAllBytes($z,$b[{zip_file_offset}..($b.Length-1)]);"
        f"Expand-Archive -Force $z $d;"
        f"Remove-Item $z -EA 0;"
        f"$w=New-Object -ComObject WScript.Shell;"
        f"foreach($f in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){{"
        f"$s=$w.CreateShortcut((Join-Path $f 'Golden Capybara Arena.lnk'));"
        f"$s.TargetPath=(Join-Path $d 'Play-IronPawArena.bat');"
        f"$s.WorkingDirectory=$d;"
        f"$s.IconLocation=(Join-Path $d 'iron-paw-arena.ico');"
        f"$s.Save()}};"
        f"Start-Process (Join-Path $d 'Play-IronPawArena.bat')\"\x00"
    ).encode("ascii")

    prefix_off = 0xE0
    suffix_off = prefix_off + len(ps_prefix) + 8
    assert suffix_off + len(ps_suffix) < len(rdata), "rdata overflow"

    put_bytes(prefix_off, ps_prefix)
    put_bytes(suffix_off, ps_suffix)

    code_raw = assemble_x64_stub(
        prefix_rva=0x2000 + prefix_off,
        suffix_rva=0x2000 + suffix_off,
        iat_winexec_rva=0x2050,
        iat_getmod_rva=0x2058,
        iat_exit_rva=0x2060,
    )
    assert len(code_raw) <= 0x200
    text_sec = code_raw + b"\x00" * (0x200 - len(code_raw))

    # Build DOS + PE32+ Headers (padded to 0x200)
    hdr = bytearray(0x200)
    # DOS Header
    put_hdr = lambda off, b: hdr.__setitem__(slice(off, off + len(b)), b)
    put_hdr(0x00, b"MZ")
    struct.pack_into("<I", hdr, 0x3C, 0x80)  # e_lfanew = 0x80
    put_hdr(0x40, b"This program requires Microsoft Windows x64.\r\n$")

    # PE Signature at 0x80
    put_hdr(0x80, b"PE\x00\x00")
    # COFF Header (20 bytes at 0x84)
    struct.pack_into(
        "<HHIIIHH",
        hdr,
        0x84,
        0x8664,  # Machine: AMD64
        2,       # NumberOfSections
        0,       # TimeDateStamp
        0,       # PointerToSymbolTable
        0,       # NumberOfSymbols
        0xF0,    # SizeOfOptionalHeader (240)
        0x0022,  # Characteristics: EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE
    )

    # Optional Header PE32+ (240 bytes at 0x98)
    opt_off = 0x98
    struct.pack_into(
        "<HBBIIIIIQIIHHHHHHIIIIHHQQQQII",
        hdr,
        opt_off,
        0x020B,          # Magic: PE32+
        14, 0,           # Linker version
        0x200,           # SizeOfCode
        0x800,           # SizeOfInitializedData
        0,               # SizeOfUninitializedData
        0x1000,          # AddressOfEntryPoint
        0x1000,          # BaseOfCode
        0x140000000,     # ImageBase
        0x1000,          # SectionAlignment
        0x200,           # FileAlignment
        6, 0,            # OS Version (6.0)
        2, 1,            # Image Version
        6, 0,            # Subsystem Version (6.0)
        0,               # Win32VersionValue
        0x3000,          # SizeOfImage
        0x200,           # SizeOfHeaders
        0,               # CheckSum
        2,               # Subsystem: WINDOWS_GUI
        0x0100,          # DllCharacteristics: NX_COMPAT
        0x100000,        # SizeOfStackReserve
        0x10000,         # SizeOfStackCommit
        0x100000,        # SizeOfHeapReserve
        0x1000,          # SizeOfHeapCommit
        0,               # LoaderFlags
        16,              # NumberOfRvaAndSizes
    )

    # Data Directories start at opt_off + 112 (16 entries x 8 bytes = 128 bytes)
    dd_off = opt_off + 112
    struct.pack_into("<II", hdr, dd_off + 1 * 8, 0x2000, 40)   # [1] Import Table
    struct.pack_into("<II", hdr, dd_off + 12 * 8, 0x2050, 32)  # [12] IAT

    # Section Headers start at 0x98 + 0xF0 = 0x188 (2 x 40 bytes = 80 bytes -> ends at 0x1D8 <= 0x200)
    sec_off = 0x188
    # Section 1: .text
    struct.pack_into(
        "<8sIIIIIIHHI",
        hdr,
        sec_off,
        b".text\x00\x00\x00",
        len(code_raw),   # VirtualSize
        0x1000,          # VirtualAddress
        0x200,           # SizeOfRawData
        0x200,           # PointerToRawData
        0, 0, 0, 0,
        0x60000020,      # CODE | EXECUTE | READ
    )
    # Section 2: .rdata
    struct.pack_into(
        "<8sIIIIIIHHI",
        hdr,
        sec_off + 40,
        b".rdata\x00\x00",
        suffix_off + len(ps_suffix),
        0x2000,
        0x800,
        0x400,
        0, 0, 0, 0,
        0x40000040,      # INITIALIZED_DATA | READ
    )

    pe_prefix = bytes(hdr) + text_sec + bytes(rdata)
    assert len(pe_prefix) == zip_file_offset

    payload_zip = build_windows_payload_zip(zip_file_offset)
    out_exe.write_bytes(pe_prefix + payload_zip)
    return out_exe


def build_iphone_installers() -> tuple[Path, Path, Path]:
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Single-file 100% offline iPhone HTML5 App Bundle
    html = (ROOT / "web/index.html").read_text(encoding="utf-8")
    css = (ROOT / "web/styles.css").read_text(encoding="utf-8")
    js = (ROOT / "web/game.js").read_text(encoding="utf-8")
    icon_b64 = base64.b64encode((ROOT / "web/apple-touch-icon.png").read_bytes()).decode("ascii")

    standalone = html.replace(
        '<link rel="manifest" href="./manifest.webmanifest" />', ""
    ).replace(
        '<link rel="apple-touch-icon" href="./apple-touch-icon.png" />',
        f'<link rel="apple-touch-icon" href="data:image/png;base64,{icon_b64}" />',
    ).replace(
        '<link rel="icon" type="image/png" href="./icon-192.png" />',
        f'<link rel="icon" type="image/png" href="data:image/png;base64,{icon_b64}" />',
    ).replace(
        '<link rel="stylesheet" href="./styles.css" />',
        f"<style>\n{css}\n</style>",
    ).replace(
        '<script src="./game.js"></script>',
        f"<script>\n{js}\n</script>",
    )

    out_standalone = INSTALL_DIR / "iron-paw-arena-iphone-standalone.html"
    out_standalone.write_text(standalone, encoding="utf-8")

    # 2. Apple iOS WebClip Configuration Profile (.mobileconfig)
    # Detect current LAN IP if available so out-of-the-box Wi-Fi Home Screen install works immediately
    lan_ip = "127.0.0.1"
    try:
        res = subprocess.run(["hostname", "-I"], capture_output=True, text=True, check=False)
        first = (res.stdout or "").strip().split()
        if first:
            lan_ip = first[0]
    except Exception:
        pass

    profile_dict = {
        "PayloadContent": [
            {
                "FullScreen": True,
                "Icon": (ROOT / "web/apple-touch-icon.png").read_bytes(),
                "IgnoreManifestScope": True,
                "IsRemovable": True,
                "Label": "Golden Capy",
                "PayloadDescription": "Устанавливает иконку игры «Орден Золотой Капибары» на экран «Домой» iPhone",
                "PayloadDisplayName": "Орден Золотой Капибары (WebClip)",
                "PayloadIdentifier": "org.gpl2.ironpawarena.webclip",
                "PayloadType": "com.apple.webClip.managed",
                "PayloadUUID": str(uuid.uuid5(uuid.NAMESPACE_DNS, "iron-paw-arena-webclip")),
                "PayloadVersion": 1,
                "PreComposed": True,
                "URL": f"http://{lan_ip}:8080/index.html",
            }
        ],
        "PayloadDescription": "Профиль установки полноэкранного приложения «Орден Золотой Капибары / Iron Paw Arena» (GNU GPL v2.0)",
        "PayloadDisplayName": "Орден Золотой Капибары — Установка на iPhone",
        "PayloadIdentifier": "org.gpl2.ironpawarena.profile",
        "PayloadOrganization": "Iron Paw Arena (GPL-2.0)",
        "PayloadRemovalDisallowed": False,
        "PayloadType": "Configuration",
        "PayloadUUID": str(uuid.uuid5(uuid.NAMESPACE_DNS, "iron-paw-arena-profile")),
        "PayloadVersion": 1,
    }
    out_mobileconfig = INSTALL_DIR / "iron-paw-arena-iphone.mobileconfig"
    out_mobileconfig.write_bytes(plistlib.dumps(profile_dict, fmt=plistlib.FMT_XML))

    # 3. Native SwiftUI / XcodeGen Bundle (.zip) for compiling native ARM64 .ipa via Xcode / GitHub Actions
    out_ios_zip = INSTALL_DIR / "iron-paw-arena-iphone-xcode.zip"
    with zipfile.ZipFile(out_ios_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.write(ROOT / "LICENSE", "iron-paw-arena/LICENSE")
        zf.write(ROOT / ".github/workflows/build-ios-ipa.yml", "iron-paw-arena/.github/workflows/build-ios-ipa.yml")
        for p in sorted((ROOT / "ios").rglob("*")):
            if p.is_file():
                zf.write(p, f"iron-paw-arena/{p.relative_to(ROOT)}")
        for p in sorted((ROOT / "web").rglob("*")):
            if p.is_file():
                zf.write(p, f"iron-paw-arena/{p.relative_to(ROOT)}")

    return out_mobileconfig, out_standalone, out_ios_zip


def main() -> None:
    exe = build_windows_exe()
    mc, st, iz = build_iphone_installers()
    print(f"Built Windows EXE: {exe} ({exe.stat().st_size} bytes)")
    print(f"Built iPhone Profile: {mc} ({mc.stat().st_size} bytes)")
    print(f"Built iPhone Standalone: {st} ({st.stat().st_size} bytes)")
    print(f"Built iPhone Xcode Bundle: {iz} ({iz.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
