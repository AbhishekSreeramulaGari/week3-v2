from pathlib import Path
import re

from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def escape_html(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def text_blocks(raw_text: str) -> list[str]:
    lines = raw_text.splitlines()
    if lines and lines[0].startswith("%PDF-"):
        lines = lines[1:]
    cleaned = "\n".join(lines).strip()
    if not cleaned:
        return []
    return [block.strip() for block in re.split(r"\n\s*\n", cleaned) if block.strip()]


def convert_file(path: Path) -> bool:
    try:
        raw_text = path.read_text(encoding="utf-8", errors="ignore")
    except Exception:
        return False

    blocks = text_blocks(raw_text)
    if not blocks:
        return False

    styles = getSampleStyleSheet()
    title_style = styles["Heading1"]
    body_style = styles["BodyText"]
    body_style.leading = 14

    story = []

    first_block = blocks[0]
    title = first_block if len(first_block) < 120 else path.stem.replace("_", " ").title()
    story.append(Paragraph(escape_html(title), title_style))
    story.append(Spacer(1, 12))

    for block in blocks[1:] if title == first_block else blocks:
        paragraph = escape_html(block).replace("\n", "<br/>")
        story.append(Paragraph(paragraph, body_style))
        story.append(Spacer(1, 10))

    doc = SimpleDocTemplate(
        str(path),
        pagesize=LETTER,
        leftMargin=40,
        rightMargin=40,
        topMargin=40,
        bottomMargin=40,
        title=path.stem.replace("_", " ").title(),
    )
    doc.build(story)
    return True


def main() -> None:
    pdf_dir = Path("assets/pdfs")
    files = sorted(pdf_dir.glob("*.pdf"))

    converted = 0
    skipped = 0

    for file_path in files:
        if convert_file(file_path):
            converted += 1
            print(f"Converted: {file_path}")
        else:
            skipped += 1
            print(f"Skipped: {file_path}")

    print(f"\nDone. Converted={converted}, Skipped={skipped}")


if __name__ == "__main__":
    main()
