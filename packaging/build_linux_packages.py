#!/usr/bin/env python3
"""
Builds native Linux packages into install/:
  1. Debian/Ubuntu: install/iron-paw-arena_2.1.0_all.deb
  2. Fedora/RHEL/SUSE: install/iron-paw-arena-2.1.0-1.noarch.rpm
(Arch Linux .pkg.tar.zst is built alongside via makepkg using packaging/arch/PKGBUILD)
"""
import gzip
import hashlib
import os
import shutil
import struct
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INSTALL_DIR = ROOT / "install"
PKG_NAME = "iron-paw-arena"
PKG_VER = "2.1.0"
PKG_REL = "1"


def populate_stage(stage: Path) -> list[tuple[str, Path, int]]:
    """Populate FHS filesystem stage and return ordered list of (rel_path, src_path, mode)."""
    (stage / "usr/bin").mkdir(parents=True, exist_ok=True)
    (stage / "usr/share/applications").mkdir(parents=True, exist_ok=True)
    (stage / "usr/share/icons/hicolor/192x192/apps").mkdir(parents=True, exist_ok=True)
    (stage / "usr/share/icons/hicolor/512x512/apps").mkdir(parents=True, exist_ok=True)
    (stage / f"usr/share/doc/{PKG_NAME}").mkdir(parents=True, exist_ok=True)
    (stage / f"usr/share/licenses/{PKG_NAME}").mkdir(parents=True, exist_ok=True)
    (stage / f"usr/share/{PKG_NAME}/web/v1-cyber").mkdir(parents=True, exist_ok=True)

    shutil.copy2(ROOT / "packaging/linux/iron-paw-arena", stage / "usr/bin/iron-paw-arena")
    os.chmod(stage / "usr/bin/iron-paw-arena", 0o755)

    shutil.copy2(
        ROOT / "packaging/linux/iron-paw-arena.desktop",
        stage / "usr/share/applications/iron-paw-arena.desktop",
    )
    shutil.copy2(ROOT / "LICENSE", stage / f"usr/share/doc/{PKG_NAME}/copyright")
    shutil.copy2(ROOT / "LICENSE", stage / f"usr/share/licenses/{PKG_NAME}/LICENSE")
    shutil.copy2(ROOT / "web/icon-192.png", stage / "usr/share/icons/hicolor/192x192/apps/iron-paw-arena.png")
    shutil.copy2(ROOT / "web/icon-512.png", stage / "usr/share/icons/hicolor/512x512/apps/iron-paw-arena.png")

    for p in sorted((ROOT / "web").iterdir()):
        if p.is_file():
            shutil.copy2(p, stage / f"usr/share/{PKG_NAME}/web" / p.name)
    for p in sorted((ROOT / "web/v1-cyber").iterdir()):
        if p.is_file():
            shutil.copy2(p, stage / f"usr/share/{PKG_NAME}/web/v1-cyber" / p.name)

    entries = []
    for dirpath, dirnames, filenames in os.walk(stage):
        dirnames.sort()
        filenames.sort()
        rel_dir = os.path.relpath(dirpath, stage)
        if rel_dir != ".":
            entries.append(("/" + rel_dir.replace("\\", "/"), Path(dirpath), 0o040755))
        for fn in filenames:
            fp = Path(dirpath) / fn
            rel_file = "/" + os.path.relpath(fp, stage).replace("\\", "/")
            mode = 0o100755 if rel_file == "/usr/bin/iron-paw-arena" else 0o100644
            os.chmod(fp, mode & 0o777)
            entries.append((rel_file, fp, mode))
    return entries


def build_deb(stage: Path, entries: list[tuple[str, Path, int]]) -> Path:
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    out_deb = INSTALL_DIR / f"{PKG_NAME}_{PKG_VER}_all.deb"
    if out_deb.exists():
        out_deb.unlink()

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        ctrl_dir = td_path / "control"
        ctrl_dir.mkdir()

        total_kb = max(1, sum(fp.stat().st_size for _, fp, m in entries if (m & 0o170000) == 0o100000) // 1024)
        control_text = (
            f"Package: {PKG_NAME}\n"
            f"Version: {PKG_VER}-{PKG_REL}\n"
            "Section: games\n"
            "Priority: optional\n"
            "Architecture: all\n"
            "Depends: bash, python3\n"
            f"Installed-Size: {total_kb}\n"
            "Maintainer: shishka59 <art33102@outlook.com>\n"
            "Description: Golden Capybara & Iron Paw Arena offline RPG battler\n"
            " Cross-platform offline fantasy knight & Golden Capybara RPG arena\n"
            " with Lv.999 top gear, bot clan leaderboard, and preserved Cyber-Arena v1.\n"
            " Licensed under GNU GPL v2.0.\n"
        )
        (ctrl_dir / "control").write_text(control_text, encoding="utf-8")

        md5_lines = []
        for rel, fp, mode in entries:
            if (mode & 0o170000) == 0o100000:
                h = hashlib.md5(fp.read_bytes()).hexdigest()
                md5_lines.append(f"{h}  {rel.lstrip('/')}\n")
        (ctrl_dir / "md5sums").write_text("".join(md5_lines), encoding="utf-8")

        deb_bin = td_path / "debian-binary"
        deb_bin.write_bytes(b"2.0\n")

        ctrl_tar = td_path / "control.tar.xz"
        data_tar = td_path / "data.tar.xz"

        subprocess.run(
            ["tar", "--owner=0", "--group=0", "--numeric-owner", "-cJf", str(ctrl_tar), "-C", str(ctrl_dir), "."],
            check=True,
        )
        subprocess.run(
            ["tar", "--owner=0", "--group=0", "--numeric-owner", "-cJf", str(data_tar), "-C", str(stage), "."],
            check=True,
        )
        subprocess.run(
            ["ar", "rD", str(out_deb), str(deb_bin), str(ctrl_tar), str(data_tar)],
            check=True,
        )
    return out_deb


def make_cpio_newc(entries: list[tuple[str, Path, int]], mtime: int) -> bytes:
    buf = bytearray()
    ino = 1000
    for rel, fp, mode in entries:
        ino += 1
        is_file = (mode & 0o170000) == 0o100000
        data = fp.read_bytes() if is_file else b""
        nlink = 2 if not is_file else 1
        name_bytes = ("." + rel).encode("utf-8") + b"\x00"
        hdr = (
            "070701"
            f"{ino:08X}{mode:08X}{0:08X}{0:08X}{nlink:08X}{mtime:08X}"
            f"{len(data):08X}{0:08X}{0:08X}{0:08X}{0:08X}"
            f"{len(name_bytes):08X}{0:08X}"
        ).encode("ascii")
        buf.extend(hdr)
        buf.extend(name_bytes)
        while len(buf) % 4 != 0:
            buf.append(0)
        buf.extend(data)
        while len(buf) % 4 != 0:
            buf.append(0)

    # TRAILER!!!
    tr_name = b"TRAILER!!!\x00"
    tr_hdr = (
        "070701"
        + "00000000" * 11
        + f"{len(tr_name):08X}00000000"
    ).encode("ascii")
    buf.extend(tr_hdr)
    buf.extend(tr_name)
    while len(buf) % 4 != 0:
        buf.append(0)
    return bytes(buf)


def build_rpm_header(tags: list[tuple[int, int, int, bytes]], region_tag: int) -> bytes:
    """
    Build an RPM v4 header structure with immutable/signature region tag.
    Each tuple: (tag, dtype, count, raw_bytes).
    RPM dtypes: 3=INT16, 4=INT32, 6=STRING, 7=BIN, 8=STRING_ARRAY.
    """
    tags_sorted = sorted(tags, key=lambda x: x[0])
    store = bytearray()
    index_entries = []

    for tag, dtype, count, raw in tags_sorted:
        if dtype == 4:
            while len(store) % 4 != 0:
                store.append(0)
        elif dtype == 3:
            while len(store) % 2 != 0:
                store.append(0)
        offset = len(store)
        store.extend(raw)
        index_entries.append((tag, dtype, offset, count))

    # Region tag points backward (- (len(index_entries)+1)*16) into trailer
    region_offset = len(store)
    neg_offset = -((len(index_entries) + 1) * 16)
    region_trailer = struct.pack("!iiii", region_tag, 7, neg_offset, 16)
    store.extend(region_trailer)

    all_index = [(region_tag, 7, region_offset, 16)] + index_entries
    hdr = bytearray(b"\x8e\xad\xe8\x01\x00\x00\x00\x00")
    hdr.extend(struct.pack("!II", len(all_index), len(store)))
    for tag, dtype, offset, count in all_index:
        hdr.extend(struct.pack("!IIII", tag, dtype, offset, count))
    hdr.extend(store)
    return bytes(hdr)


def build_rpm(entries: list[tuple[str, Path, int]]) -> Path:
    INSTALL_DIR.mkdir(parents=True, exist_ok=True)
    out_rpm = INSTALL_DIR / f"{PKG_NAME}-{PKG_VER}-{PKG_REL}.noarch.rpm"

    now = int(time.time())
    cpio_raw = make_cpio_newc(entries, now)
    payload_gz = gzip.compress(cpio_raw, compresslevel=9, mtime=now)

    dir_list: list[str] = []
    dir_map: dict[str, int] = {}
    basenames: list[str] = []
    dirindexes: list[int] = []
    filesizes: list[int] = []
    filemodes: list[int] = []
    filerdevs: list[int] = []
    filemtimes: list[int] = []
    filedigests: list[str] = []
    filelinktos: list[str] = []
    fileflags: list[int] = []
    fileusers: list[str] = []
    filegroups: list[str] = []

    total_size = 0
    for rel, fp, mode in entries:
        dname = os.path.dirname(rel)
        if not dname.endswith("/"):
            dname += "/"
        bname = os.path.basename(rel)
        if dname not in dir_map:
            dir_map[dname] = len(dir_list)
            dir_list.append(dname)
        dirindexes.append(dir_map[dname])
        basenames.append(bname)

        is_file = (mode & 0o170000) == 0o100000
        sz = fp.stat().st_size if is_file else 0
        total_size += sz
        filesizes.append(sz)
        filemodes.append(mode)
        filerdevs.append(0)
        filemtimes.append(now)
        filedigests.append(hashlib.sha256(fp.read_bytes()).hexdigest() if is_file else "")
        filelinktos.append("")
        fileflags.append(0)
        fileusers.append("root")
        filegroups.append("root")

    def s_cstr(s: str) -> tuple[int, int, bytes]:
        return (6, 1, s.encode("utf-8") + b"\x00")

    def s_arr(items: list[str]) -> tuple[int, int, bytes]:
        return (8, len(items), b"".join(x.encode("utf-8") + b"\x00" for x in items))

    def i32(vals: list[int]) -> tuple[int, int, bytes]:
        return (4, len(vals), struct.pack(f"!{len(vals)}I", *vals))

    def i16(vals: list[int]) -> tuple[int, int, bytes]:
        return (3, len(vals), struct.pack(f"!{len(vals)}H", *vals))

    n = len(entries)
    main_tags = [
        (1000, *s_cstr(PKG_NAME)),
        (1001, *s_cstr(PKG_VER)),
        (1002, *s_cstr(PKG_REL)),
        (1004, *s_cstr("Golden Capybara & Iron Paw Arena offline RPG battler")),
        (1005, *s_cstr("Cross-platform offline fantasy knight & Golden Capybara RPG arena (GPL-2.0).")),
        (1006, *i32([now])),
        (1007, *s_cstr("archlinux")),
        (1009, *i32([total_size])),
        (1014, *s_cstr("GPL-2.0-only")),
        (1016, *s_cstr("Amusements/Games")),
        (1021, *s_cstr("linux")),
        (1022, *s_cstr("noarch")),
        (1028, *i32(filesizes)),
        (1030, *i16(filemodes)),
        (1033, *i16(filerdevs)),
        (1034, *i32(filemtimes)),
        (1035, *s_arr(filedigests)),
        (1036, *s_arr(filelinktos)),
        (1037, *i32(fileflags)),
        (1039, *s_arr(fileusers)),
        (1040, *s_arr(filegroups)),
        (1044, *s_cstr(f"{PKG_NAME}-{PKG_VER}-{PKG_REL}.src.rpm")),
        (1116, *i32(dirindexes)),
        (1117, *s_arr(basenames)),
        (1118, *s_arr(dir_list)),
        (1124, *s_cstr("cpio")),
        (1125, *s_cstr("gzip")),
        (1126, *s_cstr("9")),
        (5011, *i32([8])),  # SHA256 digest algorithm
    ]
    main_hdr = build_rpm_header(main_tags, region_tag=63)

    hdr_plus_payload = main_hdr + payload_gz
    sha1_hex = hashlib.sha1(main_hdr).hexdigest()
    md5_raw = hashlib.md5(hdr_plus_payload).digest()

    sig_tags = [
        (269, 6, 1, sha1_hex.encode("ascii") + b"\x00"),
        (1000, 4, 1, struct.pack("!I", len(hdr_plus_payload))),
        (1004, 7, 16, md5_raw),
        (1007, 4, 1, struct.pack("!I", len(cpio_raw))),
    ]
    sig_hdr = bytearray(build_rpm_header(sig_tags, region_tag=62))
    while len(sig_hdr) % 8 != 0:
        sig_hdr.append(0)

    lead_name = f"{PKG_NAME}-{PKG_VER}-{PKG_REL}".encode("utf-8")[:65]
    lead_name = lead_name + b"\x00" * (66 - len(lead_name))
    lead = struct.pack("!4sBBhh66shh16s", b"\xed\xab\xee\xdb", 3, 0, 0, 255, lead_name, 1, 5, b"\x00" * 16)

    out_rpm.write_bytes(lead + bytes(sig_hdr) + hdr_plus_payload)
    return out_rpm


def main() -> None:
    with tempfile.TemporaryDirectory() as td:
        stage = Path(td) / "stage"
        entries = populate_stage(stage)
        deb_path = build_deb(stage, entries)
        rpm_path = build_rpm(entries)
        print(f"Built DEB: {deb_path} ({deb_path.stat().st_size} bytes)")
        print(f"Built RPM: {rpm_path} ({rpm_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
