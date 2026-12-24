#!/usr/bin/env python3
"""Convert a *.ktheme file to BeWITH Chat format."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import sys
import time
import zipfile


TOKEN = re.compile(r"""(?s)'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|/\*.*?\*/""")
QUOTED = r"""(?P<quote>['"])(?P<name>[^'"]+)(?P=quote)"""
IMAGE_VALUE = re.compile(rf"{QUOTED}(?:\s+(?P<x>\d+)px\s+(?P<y>\d+)px)?", re.IGNORECASE)
COLOR = re.compile(r"#[0-9a-fA-F]{6}")
SCALES = ((1, ""), (2, "@2x"), (3, "@3x"))
BACKGROUNDS = (
    ("BackgroundStyle-ChatRoom", "chatBackgroundImage", "chatBackground", "chat-background"),
    ("MainViewStyle-Primary", "listBackgroundImage", "listBackground", "list-background"),
)
TABS = (("friends", "friends"), ("chats", "chats"), ("more", "settings"))
USAGE_NOTICE = (
    "저작권 및 이용 안내\n"
    "이 도구는 적법하게 받은 테마를 개인적으로 사용하기 위한 변환 도구입니다.\n"
    "무료로 공개된 테마도 재배포 허락이 별도로 필요할 수 있습니다. "
    "권리자가 허용한 경우에만 원본 테마, 변환본 또는 포함 이미지를 "
    "공유·업로드·재배포하세요.\n"
    "테마의 이용 조건 확인과 준수는 사용자 책임입니다. "
    "개발자는 관련 법령이 허용하는 범위에서 사용자의 무단 이용에 대해 책임을 지지 않습니다."
)
STATES = (
    ("first", "normal", "-tail", "-ios-background-image"),
    ("first", "selected", "-tail-selected", "-ios-selected-background-image"),
    ("continued", "normal", "", "-ios-group-background-image"),
    ("continued", "selected", "-selected", "-ios-group-selected-background-image"),
)


def split_css(text, delimiter):
    start = 0
    for token in re.finditer(f"{TOKEN.pattern}|{re.escape(delimiter)}", text):
        if token.group() == delimiter:
            yield text[start:token.start()]
            start = token.end()
    yield text[start:]


def parse_css(text):
    """Read flat *.ktheme style blocks and preserve quoted punctuation."""
    text = TOKEN.sub(lambda match: " " if match[0].startswith("/*") else match[0], text)
    rules = {}
    for block in split_css(text, "}"):
        if not block.strip():
            continue
        selector, body = block.split("{", 1)
        selector = selector.strip()
        if not re.fullmatch(r"[\w-]+", selector):
            raise ValueError(f"unsupported CSS selector: {selector!r}")
        declarations = rules.setdefault(selector, {})
        for part in split_css(body, ";"):
            if part.strip():
                key, value = part.split(":", 1)
                declarations[key.strip().lower()] = value.strip()
    return rules


def png_dimensions(data, name):
    if len(data) < 33 or data[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR":
        raise ValueError(f"invalid PNG header: {name}")
    size = struct.unpack(">II", data[16:24])
    if not all(size):
        raise ValueError(f"invalid PNG dimensions: {name}")
    return size


def image_variants(source, stem, target_stem, members, assets, warnings):
    kept_sizes = []
    copied = {}
    for scale, suffix in reversed(SCALES):
        original = members.get(f"images/{stem}{suffix}.png".casefold())
        if original is None:
            continue
        destination = f"images/{target_stem}{suffix}.png"
        data = source.read(original)
        width, height = png_dimensions(data, original)
        # Cross-multiply the one-point tolerance to avoid rounding at the boundary.
        conflicts = [
            kept_name
            for kept_scale, kept_width, kept_height, kept_name in kept_sizes
            if max(
                abs(width * kept_scale - kept_width * scale),
                abs(height * kept_scale - kept_height * scale),
            ) > scale * kept_scale
        ]
        if conflicts:
            warnings.append(
                f"{original}: omitted because its logical size differs by more than "
                f"1 point from {', '.join(conflicts)}."
            )
            continue
        kept_sizes.append((scale, width, height, original))
        assets[destination] = data
        copied[original] = destination
    if not copied:
        raise ValueError(f"no PNG variants for {stem!r} in Images/")
    width = min(width // scale for scale, width, _, _ in kept_sizes)
    height = min(height // scale for scale, _, height, _ in kept_sizes)
    return width, height, copied


def bubble_padding(value, context, warnings):
    if value is None:
        warnings.append(f"{context}: no text insets; padding defaults to zero.")
        return [0, 0, 0, 0]
    values = value.split()
    if len(values) != 4 or any(not re.fullmatch(r"\d+px", item, re.I) for item in values):
        raise ValueError(f"{context}: expected four nonnegative px insets")
    top, left, bottom, right = (int(item[:-2]) for item in values)
    return [top, right, bottom, left]


def convert_bubbles(source, members, rules, assets, used, warnings):
    bubbles = {}
    copied = {}
    for direction, selector, target in (
        ("sent", "MessageCellStyle-Send", "bubble-sent"),
        ("received", "MessageCellStyle-Receive", "bubble-recv"),
    ):
        styles = rules.get(selector, {})
        for group, state, suffix, property_name in STATES:
            context = f"{selector}.{property_name}"
            if property_name not in styles:
                if (group, state) == ("first", "normal"):
                    raise ValueError(f"{context}: required bubble image is missing")
                warnings.append(f"{context}: state omitted.")
                continue
            match = IMAGE_VALUE.fullmatch(styles[property_name])
            if not match or not re.fullmatch(r"[^/\\]+\.png", match["name"], re.I):
                raise ValueError(f"{context}: expected a quoted PNG basename and optional x/y px")
            used.add((selector, property_name))
            stem = re.sub(r"@[23]x$", "", Path(match["name"]).stem, flags=re.I)
            target_stem = target + suffix
            width, height, variants = image_variants(
                source, stem, target_stem, members, assets, warnings
            )
            for original, destination in variants.items():
                copied.setdefault(original, []).append(destination)
            if match["x"] is None:
                left, top = (width - 1) // 2, (height - 1) // 2
                warnings.append(f"{context}: no image coordinates; using the center.")
            else:
                left, top = int(match["x"]), int(match["y"])
            right, bottom = width - left - 1, height - top - 1
            if min(left, top, right, bottom) < 0:
                raise ValueError(f"{context}: stretch point is outside a PNG variant")
            inset = "-ios-title-edgeinsets" if group == "first" else "-ios-group-title-edgeinsets"
            if inset in styles:
                used.add((selector, inset))
            padding = bubble_padding(styles.get(inset), context, warnings)
            bubbles.setdefault(direction, {}).setdefault(group, {})[state] = {
                "image": f"{target_stem}.png",
                "stretch": [top, right, bottom, left],
                "padding": padding,
            }
    return bubbles, copied


def manifest_value(rules, key, label, used):
    selector = "ManifestStyle"
    value = rules.get(selector, {}).get(key)
    if value is None:
        return None
    match = re.fullmatch(QUOTED, value)
    if not match:
        raise ValueError(f"Manifest {label}: expected a quoted string")
    used.add((selector, key))
    return match["name"]


def safe_id(value):
    if re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value):
        return value
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "ktheme"
    digest = hashlib.sha256(value.encode("utf-8")).hexdigest()[:12]
    return f"{slug}-{digest}"


def convert_colors(rules, used, warnings):
    palette = {}
    for field, selector, key in (
        ("primary", "InputBarStyle-Chat", "-ios-send-normal-background-color"),
        ("accent", "InputBarStyle-Chat", "-ios-button-normal-foreground-color"),
        ("bubble", "BackgroundStyle-ChatRoom", "background-color"),
        ("primaryText", "MessageCellStyle-Send", "-ios-text-color"),
        ("receivedText", "MessageCellStyle-Receive", "-ios-text-color"),
    ):
        value = rules.get(selector, {}).get(key)
        if value is None or not COLOR.fullmatch(value):
            warnings.append(f"{field}: {selector}.{key} absent or unsupported; field omitted.")
            continue
        palette[field] = value.upper()
        used.add((selector, key))
    return palette


def apply_message_colors(light, rules, used):
    if "primaryText" in light:
        light["sentText"] = light["primaryText"]

    for field, keys in (
        ("linkColor", ("-ios-link-color", "-ios-link-text-color")),
        ("timeColor", ("-ios-time-color",)),
    ):
        for selector in ("MessageCellStyle-Receive", "MessageCellStyle-Send"):
            style = rules.get(selector, {})
            key = next((key for key in keys if COLOR.fullmatch(style.get(key, ""))), None)
            if key is not None:
                light[field] = style[key].upper()
                used.add((selector, key))
                break


def copy_optional_image(source, members, assets, copied, warnings, context, value, target):
    match = re.fullmatch(QUOTED, value)
    if not match or not re.fullmatch(r"[^/\\]+\.png", match["name"], re.I):
        warnings.append(f"{context}: expected a quoted PNG basename, got {value!r}.")
        return None
    stem = re.sub(r"@[23]x$", "", Path(match["name"]).stem, flags=re.I)
    image_assets = {}
    try:
        _, _, variants = image_variants(
            source, stem, target, members, image_assets, warnings
        )
    except ValueError as error:
        warnings.append(f"{context}: {error}.")
        return None
    assets.update(image_assets)
    for original, destination in variants.items():
        copied.setdefault(original, []).append(destination)
    return f"{target}.png"


def convert_appearance(source, members, rules, assets, copied, used, warnings, light):
    fields = {}
    for selector, image_field, color_field, target in BACKGROUNDS:
        style = rules.get(selector, {})
        color = style.get("background-color")
        if color and COLOR.fullmatch(color):
            light[color_field] = color.upper()
            used.add((selector, "background-color"))
        elif color is not None:
            warnings.append(f"{selector}.background-color: expected a six-digit hex color.")
        value = style.get("-ios-background-image")
        if value is None:
            continue
        image = copy_optional_image(
            source, members, assets, copied, warnings,
            f"{selector}.-ios-background-image", value, target,
        )
        if image is not None:
            fields[image_field] = image
            used.add((selector, "-ios-background-image"))

    selector = "MainViewStyle-Primary"
    style = rules.get(selector, {})
    for field, key in (("ink", "-ios-text-color"), ("muted", "-ios-description-text-color")):
        color = style.get(key)
        if color is None:
            continue
        if COLOR.fullmatch(color):
            light[field] = color.upper()
            used.add((selector, key))
        else:
            warnings.append(f"{selector}.{key}: expected a six-digit hex color.")

    avatar_key = ("DefaultProfileStyle", "-ios-profile-images")
    profiles = rules.get(avatar_key[0], {}).get(avatar_key[1])
    if profiles is not None:
        context = ".".join(avatar_key)
        matches = list(re.finditer(QUOTED, profiles))
        if not matches or re.sub(QUOTED, "", profiles).strip(" ,\t\r\n"):
            warnings.append(f"{context}: expected quoted PNG basenames.")
        else:
            avatars = []
            for index, match in enumerate(matches, start=1):
                avatar = copy_optional_image(
                    source, members, assets, copied, warnings,
                    context, match[0], f"default-avatar-{index}",
                )
                if avatar is not None:
                    avatars.append(avatar)
            if avatars:
                fields["defaultAvatars"] = avatars
                used.add(avatar_key)

    selector = "TabBarStyle-Main"
    style = rules.get(selector, {})
    tabs = {}
    for source_tab, target in TABS:
        icons = {}
        for state in ("normal", "selected"):
            key = f"-ios-{source_tab}-{state}-icon-image"
            value = style.get(key)
            if value is None:
                continue
            image = copy_optional_image(
                source, members, assets, copied, warnings,
                f"{selector}.{key}", value, f"tab-{target}-{state}",
            )
            if image is not None:
                icons[state] = image
                used.add((selector, key))
        if icons:
            tabs[target] = icons
    if tabs:
        fields["tabs"] = tabs
    return fields


def convert_lock_screen(source, members, rules, assets, copied, used, warnings, light):
    fields = {}
    background = "BackgroundStyle-Passcode"
    passcode = "PasscodeStyle"

    for selector, key, color_fields in (
        (background, "background-color", ("lockBackground",)),
        (passcode, "-ios-keypad-text-normal-color", ("lockText", "lockKeyText")),
    ):
        value = rules.get(selector, {}).get(key)
        if value is None:
            continue
        if COLOR.fullmatch(value):
            for field in color_fields:
                light[field] = value.upper()
            used.add((selector, key))
        else:
            warnings.append(f"{selector}.{key}: expected a six-digit hex color.")

    for selector, key, field, target in (
        (background, "-ios-background-image", "lockBackgroundImage", "lock-bg"),
        (passcode, "-ios-keypad-number-highlighted-image", "lockKeyHighlightedImage", "key-pressed"),
    ):
        value = rules.get(selector, {}).get(key)
        if value is None:
            continue
        image = copy_optional_image(
            source, members, assets, copied, warnings, f"{selector}.{key}", value, target
        )
        if image is not None:
            fields[field] = image
            used.add((selector, key))

    style = rules.get(passcode, {})
    bullets = {}
    positions = ("first", "second", "third", "fourth", "fifth", "sixth")
    for index, position in enumerate(positions, start=1):
        states = {}
        for state, prefix, suffix in (
            ("normal", "-ios-bullet-", ""),
            ("selected", "-ios-bullet-selected-", "-on"),
        ):
            key = f"{prefix}{position}-image"
            value = style.get(key)
            if value is None:
                continue
            image = copy_optional_image(
                source, members, assets, copied, warnings,
                f"{passcode}.{key}", value, f"place-{index}{suffix}",
            )
            if image is not None:
                states[state] = image
                used.add((passcode, key))
        if states:
            bullets[position] = states

    for position, fallback in (("fifth", "first"), ("sixth", "second")):
        repeated = {**bullets.get(fallback, {}), **bullets.get(position, {})}
        if repeated:
            bullets[position] = repeated
    if bullets:
        fields["lockBullets"] = bullets
    return fields


def convert(input_path):
    warnings = []
    used = set()
    assets = {}
    with zipfile.ZipFile(input_path) as source:
        members = {}
        for entry in source.infolist():
            if entry.is_dir():
                continue
            key = entry.filename.casefold()
            if key in members:
                raise ValueError(f"duplicate ZIP entry: {entry.filename}")
            members[key] = entry.filename
        css = members.get("kakaotalktheme.css")
        if css is None:
            raise ValueError("Required theme CSS is missing from the ZIP root")
        rules = parse_css(source.read(css).decode("utf-8-sig"))
        name = manifest_value(rules, "-kakaotalk-theme-name", "name", used)
        source_id = manifest_value(rules, "-kakaotalk-theme-id", "ID", used)
        palette = convert_colors(rules, used, warnings)
        bubbles, copied = convert_bubbles(source, members, rules, assets, used, warnings)
        light = palette.copy()
        apply_message_colors(light, rules, used)
        optional_fields = convert_appearance(
            source, members, rules, assets, copied, used, warnings, light
        )
        optional_fields.update(convert_lock_screen(
            source, members, rules, assets, copied, used, warnings, light
        ))

    if name is None:
        warnings.append("Manifest name absent; using the input filename stem.")
    if source_id is None:
        warnings.append("Manifest ID absent; deriving ID from the theme name.")
    name = name or input_path.stem
    theme = {
        "format": "v1",
        "id": safe_id(source_id or name),
        "name": name,
        "glass": True,
        "tabText": False,
        "light": light,
        "dark": palette,
        "bubbles": bubbles,
        **optional_fields,
    }
    report = {
        "id": theme["id"],
        "source_id": source_id,
        "copied_images": copied,
        "unmapped_entries": sorted(set(members.values()) - {css} - copied.keys()),
        "unmapped_css": {
            f"{selector}.{key}": value
            for selector, declarations in rules.items()
            for key, value in declarations.items()
            if (selector, key) not in used
        },
        "warnings": warnings,
    }
    package = io.BytesIO()
    manifest = json.dumps(theme, ensure_ascii=False, indent=2) + "\n"
    timestamp = time.localtime()[:6]
    with zipfile.ZipFile(package, "w", zipfile.ZIP_DEFLATED) as output:
        for name, data in [("theme.json", manifest), *sorted(assets.items())]:
            entry = zipfile.ZipInfo(name, timestamp)
            entry.create_system = 3  # Unix, including when the converter runs on Windows.
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
    return package.getbuffer(), report


CONVERSION_ERRORS = (OSError, ValueError, zipfile.BadZipFile, NotImplementedError, RuntimeError)


def save_conversion(source, destination):
    if destination.suffix.lower() != ".bwctheme":
        raise ValueError("output filename must end in .bwctheme")
    package, report = convert(source)
    with destination.open("xb") as output:
        output.write(package)
    return report


def launch_gui():
    try:
        import tkinter as tk
        from tkinter import filedialog, messagebox, ttk
    except ImportError as error:
        print(f"GUI를 열려면 Tkinter를 지원하는 Python이 필요합니다. ({error})", file=sys.stderr)
        if sys.platform == "darwin" and "Cellar" in Path(sys.base_prefix).resolve().parts:
            version = f"{sys.version_info.major}.{sys.version_info.minor}"
            print(f"Homebrew 설치 명령  brew install python-tk@{version}", file=sys.stderr)
        elif sys.platform == "win32":
            print("Python 설치 관리자에서 tcl/tk and IDLE을 설치하세요.", file=sys.stderr)
        return 1

    try:
        window = tk.Tk()
    except tk.TclError as error:
        print(f"GUI를 열 수 없습니다. ({error})", file=sys.stderr)
        return 1

    window.title("ktheme2bwctheme")
    window.minsize(500, 185)
    panel = ttk.Frame(window, padding=18)
    panel.pack(fill="both", expand=True)
    panel.columnconfigure(0, weight=1)

    source_name = tk.StringVar()
    status = tk.StringVar(value=".ktheme 파일을 선택하세요.")

    def choose_source():
        path = filedialog.askopenfilename(
            parent=window,
            title="*.ktheme 파일 선택",
            filetypes=(("*.ktheme 파일", "*.ktheme"),),
        )
        if path:
            source_name.set(path)
            status.set("변환 및 저장을 눌러 저장할 위치를 선택하세요.")
            convert_button.state(["!disabled"])

    def convert_selected():
        source = Path(source_name.get())
        path = filedialog.asksaveasfilename(
            parent=window,
            title="BeWITH Chat 테마 저장",
            initialdir=str(source.parent),
            initialfile=source.with_suffix(".bwctheme").name,
            defaultextension=".bwctheme",
            filetypes=(("BeWITH Chat 테마", "*.bwctheme"),),
            confirmoverwrite=False,
        )
        if not path:
            return
        destination = Path(path)
        try:
            report = save_conversion(source, destination)
        except FileExistsError:
            messagebox.showerror("파일 이름이 이미 사용 중입니다", "새 파일 이름을 선택하세요.", parent=window)
            return
        except CONVERSION_ERRORS as error:
            status.set("변환에 실패했습니다.")
            messagebox.showerror("변환 실패", str(error), parent=window)
            return
        status.set(f"저장 완료 · {destination.name}")
        if report["warnings"]:
            messagebox.showwarning("변환 경고", "\n".join(report["warnings"]), parent=window)

    ttk.Label(panel, text="*.ktheme 파일").grid(row=0, column=0, sticky="w")
    ttk.Entry(panel, textvariable=source_name, state="readonly").grid(
        row=1, column=0, sticky="ew", pady=(6, 0)
    )
    ttk.Button(panel, text="파일 선택", command=choose_source).grid(
        row=1, column=1, padx=(8, 0), pady=(6, 0)
    )
    ttk.Label(panel, textvariable=status, wraplength=440).grid(
        row=2, column=0, columnspan=2, sticky="w", pady=(12, 0)
    )
    ttk.Button(
        panel, text="이용 안내", command=lambda: messagebox.showinfo(
            "저작권 및 이용 안내", USAGE_NOTICE, parent=window
        ),
    ).grid(row=3, column=0, sticky="w", pady=(14, 0))
    convert_button = ttk.Button(panel, text="변환 및 저장", command=convert_selected, state="disabled")
    convert_button.grid(row=3, column=1, sticky="e", pady=(14, 0))
    window.mainloop()
    return 0


def main():
    if len(sys.argv) == 1:
        return launch_gui()

    parser = argparse.ArgumentParser(
        description=__doc__,
        epilog=USAGE_NOTICE,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("input", type=Path, help="input .ktheme ZIP")
    parser.add_argument("output", type=Path, help="new .bwctheme ZIP")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".bwctheme":
        parser.error("output filename must end in .bwctheme")
    print(USAGE_NOTICE, file=sys.stderr)
    try:
        report = save_conversion(args.input, args.output)
    except CONVERSION_ERRORS as error:
        parser.exit(1, f"{parser.prog}: {error}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
