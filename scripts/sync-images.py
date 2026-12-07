"""
Scans images/ for brand, model, and flavour photos, creates missing folders,
updates brandImages/modelImages/productImages in data/products.json, and syncs data/products-data.js.
Run after adding new photos: python scripts/sync-images.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRODUCTS_JSON = ROOT / "data" / "products.json"
PRODUCTS_JS = ROOT / "data" / "products-data.js"
IMAGES_DIR = ROOT / "images"
BRANDS_DIR = IMAGES_DIR / "brands"
MODELS_DIR = IMAGES_DIR / "models"
PRODUCTS_IMG_DIR = IMAGES_DIR / "products"
IMAGE_EXTS = (".webp", ".png", ".jpg", ".jpeg", ".svg")


def slugify(text: str) -> str:
    s = text.lower().replace("'", "").replace("—", "-")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def find_image_for_slug(folder: Path, slug: str) -> str:
    for ext in IMAGE_EXTS:
        candidate = folder / f"{slug}{ext}"
        if candidate.is_file():
            return candidate.relative_to(ROOT).as_posix()
    return ""


def preserve_existing(prev_val: str) -> str:
    if prev_val.startswith(("http://", "https://")):
        return prev_val
    if prev_val and (ROOT / prev_val).is_file():
        return prev_val
    return ""


def remove_empty_dirs(root_dir: Path) -> None:
    if not root_dir.exists():
        return
    for d in sorted([p for p in root_dir.rglob("*") if p.is_dir()], reverse=True):
        try:
            d.rmdir()
        except OSError:
            pass


def main() -> None:
    data = json.loads(PRODUCTS_JSON.read_text(encoding="utf-8"))
    inventory = data.get("inventory", {})

    # Remove previously generated empty folders before creating the brand/model tree
    remove_empty_dirs(PRODUCTS_IMG_DIR)

    BRANDS_DIR.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    PRODUCTS_IMG_DIR.mkdir(parents=True, exist_ok=True)

    existing_brand_images = data.get("brandImages", {})
    existing_model_images = data.get("modelImages", {})
    existing_product_images = data.get("productImages", {})

    brand_images = {}
    model_images = {}
    product_images = dict(existing_product_images)
    brand_rows = []
    model_rows = []
    flavour_rows = []

    for category, brands in inventory.items():
        for brand, models in brands.items():
            b_slug = slugify(brand)
            detected_brand_img = find_image_for_slug(BRANDS_DIR, b_slug)
            brand_images[brand] = detected_brand_img or preserve_existing(existing_brand_images.get(brand, ""))
            cat_brand_key = f"{category}:{brand}"
            detected_cat_brand_img = find_image_for_slug(BRANDS_DIR, f"{category}-{b_slug}")
            if detected_cat_brand_img:
                brand_images[cat_brand_key] = detected_cat_brand_img
            elif preserve_existing(existing_brand_images.get(cat_brand_key, "")):
                brand_images[cat_brand_key] = preserve_existing(existing_brand_images.get(cat_brand_key, ""))
            brand_rows.append((category, brand, b_slug))

            for model_entry in models:
                model_name = model_entry.get("model", brand)
                option_key = str(model_entry.get("puff") or model_entry.get("size") or "")
                m_slug = slugify(model_name)
                opt_slug = slugify(option_key)

                detected_model_img = find_image_for_slug(MODELS_DIR, m_slug)
                model_images[model_name] = detected_model_img or preserve_existing(existing_model_images.get(model_name, ""))
                cat_model_key = f"{category}:{model_name}"
                detected_cat_model_img = find_image_for_slug(MODELS_DIR, f"{category}-{m_slug}")
                if detected_cat_model_img:
                    model_images[cat_model_key] = detected_cat_model_img
                elif preserve_existing(existing_model_images.get(cat_model_key, "")):
                    model_images[cat_model_key] = preserve_existing(existing_model_images.get(cat_model_key, ""))
                model_rows.append((category, brand, model_name, option_key, b_slug, m_slug))

                prod_folder = PRODUCTS_IMG_DIR / category / b_slug / m_slug
                prod_folder.mkdir(parents=True, exist_ok=True)

                for item in model_entry.get("flavours", []):
                    flavour = item.get("flavour", "")
                    nic = item.get("nicotine", "")
                    f_slug = slugify(flavour)
                    nic_slug = slugify(nic) if nic else ""
                    full_slug = "-".join(
                        part for part in (category, b_slug, m_slug, opt_slug, f_slug, nic_slug) if part
                    )
                    opt_token = f"{opt_slug}-puffs" if opt_slug.isdigit() else opt_slug
                    file_base = "-".join(p for p in (f_slug, opt_token, nic_slug) if p)
                    product_images.pop(full_slug, None)
                    matched_path = ""
                    for candidate_name in (file_base, full_slug, f"{f_slug}-{nic_slug}" if nic_slug else f_slug, f_slug):
                        found = find_image_for_slug(prod_folder, candidate_name)
                        if found:
                            product_images[full_slug] = found
                            matched_path = found
                            break
                    flavour_rows.append((category, brand, model_name, option_key, flavour, nic,
                                         matched_path or f"(uses model image) images/products/{category}/{b_slug}/{m_slug}/{file_base}.png"))

    data["brandImages"] = brand_images
    data["modelImages"] = model_images
    data["productImages"] = {k: v for k, v in product_images.items() if v}

    PRODUCTS_JSON.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    js_content = (
        "/**\n"
        " * Offline / file:// fallback mirror of data/products.json.\n"
        " * Regenerated automatically by scripts/sync-images.py\n"
        " */\n"
        f"window.THAMESVAPE_CATALOG = {json.dumps(data, ensure_ascii=False)};\n"
    )
    PRODUCTS_JS.write_text(js_content, encoding="utf-8")

    readme_lines = [
        "# ThamesVape Images Guide",
        "",
        "Add images whenever you are ready. The site falls back cleanly in this order:",
        "1. **Flavour image** (`images/products/<category>/<brand-slug>/<model-slug>/<flavour>-<puffs-or-size>[-<nicotine>].svg`)",
        "2. **Model image** (`images/models/<model-slug>.png`)",
        "3. **Brand image** (`images/brands/<brand-slug>.png`)",
        "4. **Built-in SVG placeholder** (zero 404 errors while empty)",
        "",
        "Supported formats: `.webp`, `.png`, `.jpg`, `.jpeg`, `.svg`.",
        "",
        "## Quick Workflow to Add Images Later",
        "1. Drop 1 photo per brand into `images/brands/` (e.g. `images/brands/breeze.png`).",
        "2. Drop 1 photo per model into `images/models/` (e.g. `images/models/breeze-elite.png`).",
        "3. *(Optional)* Drop flavour-specific photos into `images/products/<category>/<brand-slug>/<model-slug>/`.",
        "4. Run `scripts/sync-images.bat` (or `python scripts/sync-images.py`) to auto-link all new photos.",
        "",
        "## Parent Brands (`images/brands/...`)",
        "",
        "| Category | Brand | Brand Image File |",
        "|---|---|---|",
    ]
    for cat, brand, b_slug in brand_rows:
        readme_lines.append(f"| `{cat}` | {brand} | `images/brands/{b_slug}.png` |")

    readme_lines.extend([
        "",
        "## Models (`images/models/...` & Flavour Folders)",
        "",
        "| Category | Brand | Model | Puff / Size | Model Image (`images/models/...`) | Flavour Folder |",
        "|---|---|---|---|---|---|",
    ])
    for cat, brand, model_name, opt_key, b_slug, m_slug in model_rows:
        readme_lines.append(
            f"| `{cat}` | {brand} | {model_name} | {opt_key} | `images/models/{m_slug}.png` | `images/products/{cat}/{b_slug}/{m_slug}/` |"
        )

    readme_lines.extend([
        "",
        "## Every Flavour Image",
        "",
        "File name pattern: `<flavour>-<puffs-or-size>[-<nicotine>]`. Drop a `.png`/`.jpg`/`.webp` with the",
        "same name next to the `.svg` to replace the artwork with a real photo (real photos take priority).",
        "",
        "| Category | Brand | Model | Puff / Size | Flavour | Nicotine | Image File |",
        "|---|---|---|---|---|---|---|",
    ])
    for cat, brand, model_name, opt_key, flavour, nic, path in flavour_rows:
        readme_lines.append(f"| `{cat}` | {brand} | {model_name} | {opt_key} | {flavour} | {nic or '-'} | `{path}` |")

    (IMAGES_DIR / "README.md").write_text("\n".join(readme_lines) + "\n", encoding="utf-8")

    total_items = sum(
        len(model_entry.get("flavours", []))
        for brands in inventory.values()
        for models in brands.values()
        for model_entry in models
    )
    print(f"Synced {len(brand_images)} brands, {len(model_images)} models, and {total_items} inventory items.")


if __name__ == "__main__":
    main()
