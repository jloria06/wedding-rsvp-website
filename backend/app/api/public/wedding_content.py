from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.database.session import get_database_session
from app.schemas.wedding_content import WeddingContentResponse
from app.services.media_asset import MediaAssetService
from app.services.wedding_content import WeddingContentService

router = APIRouter(prefix="/wedding-content", tags=["Wedding Content"])
DatabaseSession = Annotated[Session, Depends(get_database_session)]


@router.get("", response_model=WeddingContentResponse)
def get_wedding_content(database_session: DatabaseSession) -> WeddingContentResponse:
    return WeddingContentService(database_session).get_content()


@router.get("/media/{asset_id}", response_class=Response)
def get_wedding_content_image(
    asset_id: int, database_session: DatabaseSession
) -> Response:
    data, content_type = MediaAssetService(database_session).get_public_image(asset_id)
    return Response(
        content=data,
        media_type=content_type,
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )
