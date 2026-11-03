from __future__ import annotations

import io
import zipfile
from pathlib import Path
from xml.etree import ElementTree


MAX_CV_FILE_BYTES = 10 * 1024 * 1024
MAX_CV_TEXT_CHARS = 24_000
MAX_CV_PDF_PAGES = 30
MAX_DOCX_XML_BYTES = 4 * 1024 * 1024


class CVFileError(ValueError):
    pass


def extract_cv_text(filename: str, content: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx", ".txt"}:
        raise CVFileError("Chỉ hỗ trợ CV định dạng PDF, DOCX hoặc TXT.")
    if not content:
        raise CVFileError("Tệp CV đang trống.")
    if len(content) > MAX_CV_FILE_BYTES:
        raise CVFileError("Tệp CV vượt quá dung lượng tối đa 10 MB.")

    try:
        if suffix == ".pdf":
            text = _extract_pdf(content)
        elif suffix == ".docx":
            text = _extract_docx(content)
        else:
            text = _decode_text(content)
    except CVFileError:
        raise
    except Exception as exc:
        raise CVFileError("Không đọc được tệp CV. Hãy kiểm tra tệp hoặc thử xuất lại thành PDF/DOCX.") from exc

    cleaned = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    cleaned = cleaned[:MAX_CV_TEXT_CHARS]
    if len(cleaned) < 80:
        raise CVFileError("Không trích xuất được đủ văn bản. PDF scan/ảnh cần OCR trước khi tải lên.")
    return cleaned


def _extract_pdf(content: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(content), strict=False)
    if reader.is_encrypted:
        raise CVFileError("PDF đang được bảo vệ bằng mật khẩu. Hãy tải lên bản không khóa.")
    if len(reader.pages) > MAX_CV_PDF_PAGES:
        raise CVFileError("CV PDF không được vượt quá 30 trang.")
    pieces: list[str] = []
    for page in reader.pages:
        pieces.append(page.extract_text() or "")
        if sum(map(len, pieces)) > MAX_CV_TEXT_CHARS:
            break
    return "\n".join(pieces)


def _extract_docx(content: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        try:
            document = archive.getinfo("word/document.xml")
        except KeyError as exc:
            raise CVFileError("Tệp DOCX không có nội dung tài liệu hợp lệ.") from exc
        if document.file_size > MAX_DOCX_XML_BYTES:
            raise CVFileError("Nội dung DOCX vượt giới hạn xử lý.")
        root = ElementTree.fromstring(archive.read(document))

    namespace = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    paragraphs = []
    for paragraph in root.iter(f"{namespace}p"):
        line = "".join(node.text or "" for node in paragraph.iter(f"{namespace}t"))
        if line.strip():
            paragraphs.append(line)
    return "\n".join(paragraphs)


def _decode_text(content: bytes) -> str:
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            return content.decode("cp1258")
        except UnicodeDecodeError as exc:
            raise CVFileError("Tệp TXT cần được lưu bằng mã hóa UTF-8.") from exc
