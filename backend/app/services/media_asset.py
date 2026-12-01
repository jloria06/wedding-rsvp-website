from io import BytesIO

from PIL import Image, ImageOps
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.exceptions import ApplicationError, ResourceNotFoundError
from app.models import MediaAsset
from app.schemas.media_asset import MediaUploadResponse

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


class MediaAssetService:
    def __init__(self, database_session: Session) -> None:
        self.database_session = database_session

    def create_image(
        self,
        *,
        filename: str,
        content_type: str,
        data: bytes,
        administrator_id: int,
        optimize: bool = False,
    ) -> MediaUploadResponse:
        if content_type not in ALLOWED_IMAGE_TYPES:
            raise ApplicationError(
                "Upload a JPEG, PNG, or WebP image.",
                status_code=415,
                error_code="UNSUPPORTED_IMAGE_TYPE",
            )
        if not data:
            raise ApplicationError("The uploaded image is empty.")
        if len(data) > MAX_IMAGE_BYTES:
            raise ApplicationError(
                "The image must be 5 MB or smaller.",
                status_code=413,
                error_code="IMAGE_TOO_LARGE",
            )

        optimized = None
        try:
            with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
                if image.get_format_mimetype() != content_type or image.width * image.height > 64_000_000:
                    raise ValueError("Invalid format or dimensions")
                image.load()
                oriented = ImageOps.exif_transpose(image)
                width, height = oriented.size
                if optimize:
                    oriented.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
                    output = BytesIO()
                    mode = "RGBA" if oriented.has_transparency_data else "RGB"
                    oriented.convert(mode).save(output, "WEBP", quality=84, method=4)
                    optimized = output.getvalue()
                    width, height = oriented.size
        except (OSError, ValueError, Image.DecompressionBombError) as error:
            raise ApplicationError(
                "Upload a valid JPEG, PNG, or WebP image with up to 64 megapixels.",
                status_code=422,
                error_code="INVALID_IMAGE",
            ) from error

        safe_filename = (filename or "image").strip()[:255] or "image"
        asset = MediaAsset(
            original_filename=safe_filename,
            content_type=content_type,
            size_bytes=len(data),
            data=data,
            optimized_data=optimized,
            width=width,
            height=height,
            optimized_size_bytes=len(optimized) if optimized else None,
            uploaded_by_id=administrator_id,
        )
        self.database_session.add(asset)
        self.database_session.flush()
        return MediaUploadResponse(
            id=asset.id,
            url=f"/api/wedding-content/media/{asset.id}",
            filename=asset.original_filename,
            content_type=asset.content_type,
            size_bytes=asset.size_bytes,
            width=asset.width,
            height=asset.height,
            optimized_size_bytes=asset.optimized_size_bytes,
        )

    def get_public_image(self, asset_id: int) -> tuple[bytes, str]:
        row = self.database_session.execute(
            select(
                func.coalesce(MediaAsset.optimized_data, MediaAsset.data),
                case(
                    (MediaAsset.optimized_data.is_not(None), "image/webp"),
                    else_=MediaAsset.content_type,
                ),
            ).where(MediaAsset.id == asset_id)
        ).one_or_none()
        if row is None:
            raise ResourceNotFoundError("The requested image was not found.")
        return row[0], row[1]

    def get(self, asset_id: int) -> MediaAsset:
        asset = self.database_session.get(MediaAsset, asset_id)
        if asset is None:
            raise ResourceNotFoundError("The requested image was not found.")
        return asset
