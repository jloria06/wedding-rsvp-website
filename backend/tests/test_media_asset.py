from io import BytesIO

from PIL import Image
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.admin.content import get_original_image
from app.api.public.wedding_content import get_wedding_content_image
from app.core.exceptions import ApplicationError, ResourceNotFoundError
from app.database.base import Base
from app.services.media_asset import MAX_IMAGE_BYTES, MediaAssetService


def test_media_asset_persists_and_returns_public_url() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        service = MediaAssetService(session)
        original = BytesIO()
        Image.new("RGB", (3000, 1500), "purple").save(original, "JPEG")
        response = service.create_image(
            filename="story.jpg",
            content_type="image/jpeg",
            data=original.getvalue(),
            optimize=True,
            administrator_id=1,
        )
        session.commit()

        asset = service.get(response.id)
        assert response.url == f"/api/wedding-content/media/{response.id}"
        assert asset.data == original.getvalue()
        assert asset.content_type == "image/jpeg"
        assert (response.width, response.height) == (2400, 1200)
        assert response.optimized_size_bytes == len(asset.optimized_data)
        public_image = get_wedding_content_image(asset.id, session)
        assert public_image.media_type == "image/webp"
        with Image.open(BytesIO(public_image.body)) as optimized:
            assert optimized.size == (2400, 1200)
        assert get_original_image(asset.id, None, session).body == original.getvalue()


def test_qr_upload_preserves_exact_bytes() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    original = BytesIO()
    Image.new("1", (73, 73), 1).save(original, "PNG")
    with Session(engine) as session:
        response = MediaAssetService(session).create_image(
            filename="qr.png", content_type="image/png",
            data=original.getvalue(), administrator_id=1,
        )
        assert response.optimized_size_bytes is None
        image = get_wedding_content_image(response.id, session)
        assert image.media_type == "image/png"
        assert image.body == original.getvalue()


@pytest.mark.parametrize(
    ("content_type", "data", "status_code"),
    [
        ("image/gif", b"image", 415),
        ("image/jpeg", b"", 400),
        ("image/png", b"invalid", 422),
        ("image/png", b"x" * (MAX_IMAGE_BYTES + 1), 413),
    ],
    ids=["unsupported-type", "empty-image", "malformed-image", "oversized-image"],
)
def test_media_asset_rejects_invalid_uploads(
    content_type: str, data: bytes, status_code: int
) -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)

    with Session(engine) as session, pytest.raises(ApplicationError) as error:
        MediaAssetService(session).create_image(
            filename="upload",
            content_type=content_type,
            data=data,
            administrator_id=1,
        )
    assert error.value.status_code == status_code


def test_media_asset_get_rejects_unknown_id() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as session, pytest.raises(ResourceNotFoundError):
        MediaAssetService(session).get(999)
