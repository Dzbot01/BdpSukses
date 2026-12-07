#!/usr/bin/env python3
"""Bangun gambar Open Graph default (1200x630) untuk preview tautan WhatsApp/sosial.

Jalankan: PYTHONPATH=/tmp/bdp-py python3 scripts/generate-og-preview.py
Memakai logo resmi SMK Globin (assets/portal/logo-smk-globin.png) + DejaVu Sans agar
seluruh teks Bahasa Indonesia tajam & akurat (tanpa teks hasil generasi AI).
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "portal" / "og-preview.jpg"
LOGO = ROOT / "assets" / "portal" / "logo-smk-globin.png"
FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

W, H = 1200, 630


def lerp(a, b, t):
    return int(round(a + (b - a) * t))


def make_background():
    top_left = (23, 20, 64)
    mid = (58, 28, 115)
    bot_right = (109, 40, 217)
    im = Image.new("RGB", (W, H))
    px = im.load()
    for y in range(H):
        ty = y / (H - 1)
        for x in range(W):
            tx = x / (W - 1)
            t = min(1.0, 0.55 * tx + 0.45 * ty)
            if t < 0.5:
                u = t / 0.5
                c = tuple(lerp(top_left[i], mid[i], u) for i in range(3))
            else:
                u = (t - 0.5) / 0.5
                c = tuple(lerp(mid[i], bot_right[i], u) for i in range(3))
            px[x, y] = c

    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((800, 40, 1240, 560), fill=(163, 230, 53, 46))
    gd.ellipse((-160, 380, 320, 820), fill=(56, 189, 248, 38))
    glow = glow.filter(ImageFilter.GaussianBlur(64))
    im = Image.alpha_composite(im.convert("RGBA"), glow)

    dots = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots)
    for y in range(28, H, 32):
        for x in range(28, W, 32):
            dd.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(255, 255, 255, 22))
    im = Image.alpha_composite(im, dots)
    return im


def wrap_lines(draw, text, font, max_width):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textlength(cand, font=font) <= max_width or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def main():
    im = make_background()
    d = ImageDraw.Draw(im)

    f_badge = ImageFont.truetype(FONT_BOLD, 17)
    f_title = ImageFont.truetype(FONT_BOLD, 78)
    f_sub = ImageFont.truetype(FONT_BOLD, 31)
    f_body = ImageFont.truetype(FONT_REG, 22)
    f_chip = ImageFont.truetype(FONT_BOLD, 18)
    f_url = ImageFont.truetype(FONT_BOLD, 19)

    # Kartu kaca di sisi kanan untuk logo SMK Globin.
    card = (856, 118, 1128, 512)
    d.rounded_rectangle((card[0] + 8, card[1] + 14, card[2] + 8, card[3] + 14), radius=38, fill=(38, 23, 82, 255))
    d.rounded_rectangle(card, radius=38, fill=(255, 255, 255, 242), outline=(190, 242, 100, 220), width=3)
    logo = Image.open(LOGO).convert("RGBA")
    logo.thumbnail((214, 214), Image.Resampling.LANCZOS)
    lx = card[0] + (card[2] - card[0] - logo.width) // 2
    ly = card[1] + 34
    im.alpha_composite(logo, (lx, ly))
    cap = "SMK GLOBIN BOGOR"
    cap_w = d.textlength(cap, font=ImageFont.truetype(FONT_BOLD, 17))
    d.text((card[0] + (card[2] - card[0] - cap_w) / 2, card[3] - 72), cap, font=ImageFont.truetype(FONT_BOLD, 17), fill=(63, 98, 18, 255))
    sub2 = "Bisnis Daring & Pemasaran"
    f_cap2 = ImageFont.truetype(FONT_REG, 14)
    sub2_w = d.textlength(sub2, font=f_cap2)
    d.text((card[0] + (card[2] - card[0] - sub2_w) / 2, card[3] - 46), sub2, font=f_cap2, fill=(82, 82, 91, 255))

    # Pill atas.
    x0 = 72
    badge_txt = "PLATFORM KOMUNITAS ALUMNI"
    bw = d.textlength(badge_txt, font=f_badge)
    d.rounded_rectangle((x0, 86, x0 + bw + 36, 124), radius=19, fill=(190, 242, 100, 255))
    d.text((x0 + 18, 95), badge_txt, font=f_badge, fill=(26, 46, 5, 255))

    # Judul & subjudul.
    d.text((x0, 146), "BDP Sukses", font=f_title, fill=(255, 255, 255, 255))
    d.text((x0, 248), "Alumni Globin Jurusan BDP", font=f_sub, fill=(233, 213, 255, 255))
    d.text((x0, 290), "(Bisnis Daring dan Pemasaran)", font=f_sub, fill=(190, 242, 100, 255))

    # Deskripsi.
    desc = "Ruang berbagi sorotan karya & momen, artikel pembelajaran, room diskusi, profil alumni, dan kontribusi bersama angkatan 2023–2026."
    y = 362
    for line in wrap_lines(d, desc, f_body, 735)[:3]:
        d.text((x0, y), line, font=f_body, fill=(228, 228, 240, 255))
        y += 32

    # Chips fitur.
    cx = x0
    for chip in ["Sorotan", "Artikel", "Room Chat", "Kontribusi"]:
        tw = d.textlength(chip, font=f_chip)
        d.rounded_rectangle((cx, 488, cx + tw + 30, 528), radius=20, fill=(82, 60, 148, 255), outline=(148, 125, 212, 255), width=1)
        d.text((cx + 15, 497), chip, font=f_chip, fill=(255, 255, 255, 255))
        cx += tw + 42

    # Domain di kiri bawah.
    d.text((x0, 562), "bdpsukses.my.id", font=f_url, fill=(216, 180, 254, 255))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").save(OUT, "JPEG", quality=88, optimize=True, progressive=True)
    print(f"OK {OUT.relative_to(ROOT)} {OUT.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
