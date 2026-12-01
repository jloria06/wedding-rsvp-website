from typing import Annotated

from fastapi import APIRouter, Depends, File, Response, UploadFile
from sqlalchemy.orm import Session

from app.database.session import get_database_session
from app.schemas.media_asset import MediaUploadResponse
from app.schemas.wedding_content import WeddingContentPayload, WeddingContentResponse
from app.security import DashboardAdministrator, GuestManager
from app.services.admin_audit import AdminAuditService
from app.services.media_asset import MAX_IMAGE_BYTES, MediaAssetService
from app.services.wedding_content import WeddingContentService

router = APIRouter(prefix="/content", tags=["Admin Content"])
DatabaseSession = Annotated[Session, Depends(get_database_session)]


@router.get("", response_model=WeddingContentResponse)
def get_content(
    current_administrator: DashboardAdministrator,
    database_session: DatabaseSession,
) -> WeddingContentResponse:
    return WeddingContentService(database_session).get_content()


@router.put("", response_model=WeddingContentResponse)
def update_content(
    content: WeddingContentPayload,
    current_administrator: GuestManager,
    database_session: DatabaseSession,
) -> WeddingContentResponse:
    service = WeddingContentService(database_session)
    previous = service.get_content().content
    response = service.update_content(
        content, current_administrator.id
    )
    AdminAuditService(database_session).record(
        current_administrator,
        action="content.updated",
        resource_type="wedding_content",
        resource_id=WeddingContentService.CONTENT_ID,
        summary="Updated the public wedding website content.",
        details={
            "rsvp_mode": content.rsvp_mode,
            "previous_rsvp_mode": previous.rsvp_mode,
            "rsvp_deadline": content.rsvp_deadline,
            "previous_rsvp_deadline": previous.rsvp_deadline,
        },
    )
    database_session.commit()
    return response


@router.get("/media/{asset_id}/original", response_class=Response)
def get_original_image(
    asset_id: int,
    current_administrator: DashboardAdministrator,
    database_session: DatabaseSession,
) -> Response:
    asset = MediaAssetService(database_session).get(asset_id)
    return Response(
        content=asset.data,
        media_type=asset.content_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/media", response_model=MediaUploadResponse, status_code=201)
def upload_content_image(
    current_administrator: GuestManager,
    database_session: DatabaseSession,
    image: Annotated[UploadFile, File()],
    optimize: bool = False,
) -> MediaUploadResponse:
    data = image.file.read(MAX_IMAGE_BYTES + 1)
    response = MediaAssetService(database_session).create_image(
        filename=image.filename or "image",
        content_type=image.content_type or "application/octet-stream",
        data=data,
        administrator_id=current_administrator.id,
        optimize=optimize,
    )
    AdminAuditService(database_session).record(
        current_administrator,
        action="media.uploaded",
        resource_type="media_asset",
        resource_id=response.id,
        summary=f"Uploaded image {response.filename}.",
        details={
            "content_type": response.content_type,
            "size_bytes": response.size_bytes,
        },
    )
    database_session.commit()
    return response
